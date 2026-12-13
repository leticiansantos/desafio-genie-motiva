import { Router, json, type NextFunction, type Request, type Response } from 'express';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { avaliarPergunta } from '../shared/qualidadePergunta';
import { BADGES, DATAS_PADRAO, diaSP, etapaDoDia, LIMITE_DIA, normalizar, type Datas } from '../shared/regras';
import type { LinhaRanking, Me, MinhaPergunta, PerguntaAdmin, Ranking, RespostaPerguntar, ResumoAdmin, Sugestoes } from '../shared/tipos';
import { nomeDoEmail, resumirParticipantes } from './participantes';
import { bancoPronto, SCHEMA as S, type Banco } from './db';
import { ErroGenieOne, type RespostaGenieOne } from './genieOne';
import { ehEmbaixador, emailDe, embaixadoresApp, ErroHttp, tokenDe } from './identidade';
import { calcular, type Linha, type PerguntaPontos, type Pessoa, type Resultado } from './pontos';

export interface Config { empresa: string; areas: string[]; sugestoes: Sugestoes }

const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : []);

export function lerConfig(dir = path.join(process.cwd(), 'config')): Config {
  const c = JSON.parse(fs.readFileSync(path.join(dir, 'app.json'), 'utf8')) as { empresa?: string; areas?: string[]; sugestoes?: unknown };
  // An old config with a flat list of suggestions keeps working: they are the ones about the public data.
  const sg = c.sugestoes;
  const sugestoes: Sugestoes = Array.isArray(sg) ? { seusDados: [], publicos: textos(sg) }
    : { seusDados: textos((sg as Partial<Sugestoes> | undefined)?.seusDados), publicos: textos((sg as Partial<Sugestoes> | undefined)?.publicos) };
  return { empresa: c.empresa ?? 'Empresa', areas: c.areas?.length ? c.areas : ['Outra'], sugestoes };
}

export function datasDoAmbiente(env = process.env): Datas {
  const dia = (v: string | undefined, padrao: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) ? v : padrao);
  return {
    etapa1Inicio: dia(env.ETAPA1_INICIO, DATAS_PADRAO.etapa1Inicio), etapa1Fim: dia(env.ETAPA1_FIM, DATAS_PADRAO.etapa1Fim),
    etapa2Inicio: dia(env.ETAPA2_INICIO, DATAS_PADRAO.etapa2Inicio), etapa2Fim: dia(env.ETAPA2_FIM, DATAS_PADRAO.etapa2Fim),
  };
}

export interface Deps {
  db: Banco; config: Config; datas: Datas;
  /** Asks Genie One (MCP) with the person's token; `chave` keeps the person's MCP session. */
  perguntar: (token: string, chave: string, pergunta: string, conversaId: string | undefined, aoPassos?: (passos: string[]) => void) => Promise<RespostaGenieOne>;
  agora?: () => Date;
  /** Id of a question when Genie One does not return one. */
  novoId?: () => string;
  /** Follow-up questions for an answer, with the person's token (best effort: [] on failure). */
  sugerir?: (token: string, pergunta: string, resposta: string) => Promise<string[]>;
}

const Pergunta = z.object({ pergunta: z.string().trim().min(3).max(2000), conversaId: z.string().trim().max(200).optional() });
const Feedback = z.object({ messageId: z.string().min(1).max(100), util: z.boolean().optional(), comentario: z.string().trim().max(500).optional() })
  .refine((f) => f.util !== undefined || Boolean(f.comentario), 'Diga se os dados foram úteis ou escreva um comentário.');
const PedidoSugestoes = z.object({ messageId: z.string().min(1).max(100), resposta: z.string().max(20000) });
const Destaque = z.object({ messageId: z.string().min(1).max(100), marcar: z.boolean() });

const csvCel = (v: string | number) => { const s = String(v); const t = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };

export function criarRotas(d: Deps): Router {
  const agora = d.agora ?? (() => new Date());
  const novoId = d.novoId ?? randomUUID;
  // One question at a time per person: a second one while Genie One is still answering is refused (429).
  const emAndamento = new Set<string>();
  // Steps Genie One reports while it works, per person (one question at a time), read by GET /progresso.
  const progresso = new Map<string, string[]>();
  const r = Router();
  r.use(json({ limit: '32kb' }));

  // Scoring is recomputed from the tables (a few thousand questions at most); cached for a few seconds, cleared on writes.
  let cache: { em: number; res: Resultado; nomes: Map<string, Pessoa> } | null = null;
  const limpar = () => { cache = null; };
  async function placar() {
    if (cache && Date.now() - cache.em < 5_000) return cache;
    const [p, q, f, ds] = await Promise.all([
      d.db.query(`SELECT email, nome, area, criado_em FROM ${S}.participante`),
      d.db.query(`SELECT message_id, email, conversation_id, texto_norm, criterios, criada_em FROM ${S}.pergunta`),
      d.db.query(`SELECT message_id, criado_em FROM ${S}.feedback`),
      d.db.query(`SELECT message_id FROM ${S}.destaque`),
    ]);
    const pessoas = p.rows.map((x) => ({ email: String(x.email), nome: String(x.nome), area: typeof x.area === 'string' ? x.area : '', criado_em: new Date(x.criado_em as string) }));
    const perguntas: PerguntaPontos[] = q.rows.map((x) => ({ message_id: String(x.message_id), email: String(x.email), conversation_id: String(x.conversation_id), texto_norm: String(x.texto_norm), criterios: Number(x.criterios) || 0, criada_em: new Date(x.criada_em as string) }));
    const feedbacks = new Map(f.rows.map((x) => [String(x.message_id), new Date(x.criado_em as string)]));
    const res = calcular(pessoas, perguntas, feedbacks, new Set(ds.rows.map((x) => String(x.message_id))), d.datas, diaSP(agora()));
    cache = { em: Date.now(), res, nomes: new Map(pessoas.map((x) => [x.email, x])) };
    return cache;
  }

  const rodar = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };
  r.use((_req, res, next) => { if (!bancoPronto()) { res.status(503).json({ error: 'O app está iniciando. Tente de novo em instantes.' }); return; } next(); });
  // The login is the person: the first access registers her (name from the e-mail); later ones update the last access.
  const registrar = async (email: string): Promise<{ nome: string }> => {
    const r = await d.db.query(`INSERT INTO ${S}.participante (email, nome, ultimo_acesso) VALUES ($1, $2, now())
      ON CONFLICT (email) DO UPDATE SET ultimo_acesso = now() RETURNING nome, (xmax = 0) AS novo`, [email, nomeDoEmail(email)]);
    if (r.rows[0]?.novo) limpar();
    const nome = r.rows[0]?.nome;
    return { nome: typeof nome === 'string' && nome ? nome : nomeDoEmail(email) };
  };
  const soEmbaixador = (req: Request) => { const e = emailDe(req); if (!ehEmbaixador(e)) throw new ErroHttp(403, 'Área dos embaixadores.'); return e; };

  r.get('/me', rodar(async (req, res) => {
    const email = emailDe(req);
    const p = await registrar(email);
    const hoje = diaSP(agora());
    const me: Me = { email, embaixador: ehEmbaixador(email), empresa: d.config.empresa, sugestoes: d.config.sugestoes, datas: d.datas, hoje, etapa: etapaDoDia(hoje, d.datas), participante: p, placar: null };
    {
      const { res: rr } = await placar();
      const l = rr.linhas.find((x) => x.email === email);
      const minhas = (await d.db.query(`SELECT message_id, criada_em FROM ${S}.pergunta WHERE email = $1 AND criada_em > now() - interval '2 days'`, [email])).rows;
      const hojeContam = minhas.filter((x) => diaSP(new Date(x.criada_em as string)) === hoje && rr.porPergunta.get(String(x.message_id))?.conta).length;
      if (l) me.placar = { total: l.total, etapa1: l.etapa1, etapa2: l.etapa2, perguntas1: l.perguntas1, perguntas2: l.perguntas2, posicao: l.posicao, pessoas: rr.linhas.length, detalhes: l.detalhes, hojeContam, badges: l.badges };
    }
    res.json(me);
  }));

  // The server asks Genie One with the person's token and records the question only when Genie One answers.
  // No id comes from the browser: a conversaId only continues a conversation this server returned to the same person.
  r.post('/perguntar', rodar(async (req, res) => {
    const email = emailDe(req);
    const b = Pergunta.safeParse(req.body);
    if (!b.success) throw new ErroHttp(400, 'Escreva uma pergunta de 3 a 2000 caracteres.');
    const token = tokenDe(req);
    await registrar(email);
    const pedida = b.data.conversaId;
    const dona = pedida ? (await d.db.query(`SELECT email FROM ${S}.pergunta WHERE conversation_id = $1 LIMIT 1`, [pedida])).rows[0] : undefined;
    const conversa = dona && String(dona.email) === email ? pedida : undefined;
    if (emAndamento.has(email)) throw new ErroHttp(429, 'Espere a resposta da pergunta anterior terminar.');
    emAndamento.add(email); progresso.set(email, []);
    let g: RespostaGenieOne;
    try { g = await d.perguntar(token, email, b.data.pergunta, conversa, (p) => { if (emAndamento.has(email)) progresso.set(email, p); }); }
    catch (e) { if (e instanceof ErroGenieOne) throw new ErroHttp(e.status, e.message); throw e; }
    finally { emAndamento.delete(email); progresso.delete(email); }
    const texto = b.data.pergunta;
    const conversaId = g.conversaId || conversa || novoId();
    // A conversation id that already belongs to someone else is never shared (scoring groups follow-ups by it).
    const outra = (await d.db.query(`SELECT email FROM ${S}.pergunta WHERE conversation_id = $1 LIMIT 1`, [conversaId])).rows[0];
    if (outra && String(outra.email) !== email) throw new ErroHttp(502, 'O Genie One não respondeu agora. Tente de novo em instantes.');
    const av = avaliarPergunta(texto);
    const criterios = av.aplicavel ? Object.values(av.criterios).filter(Boolean).length : 0;
    let messageId = g.messageId || novoId();
    let ins = await d.db.query(`INSERT INTO ${S}.pergunta (message_id, email, conversation_id, texto, texto_norm, criterios, detalhe_qualidade)
      VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (message_id) DO NOTHING`,
      [messageId, email, conversaId, texto, normalizar(texto), criterios, JSON.stringify(av.criterios)]);
    // An id Genie One repeated (already stored) never overwrites or moves a question: this one gets its own id.
    if (!ins.rowCount) {
      messageId = novoId();
      ins = await d.db.query(`INSERT INTO ${S}.pergunta (message_id, email, conversation_id, texto, texto_norm, criterios, detalhe_qualidade)
        VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (message_id) DO NOTHING`,
        [messageId, email, conversaId, texto, normalizar(texto), criterios, JSON.stringify(av.criterios)]);
    }
    limpar();
    const { res: rr } = await placar();
    const out: RespostaPerguntar = { messageId, conversaId, resposta: g.resposta, consultas: g.consultas, pontos: rr.porPergunta.get(messageId) ?? null, criterios: av.criterios, aplicavel: av.aplicavel };
    res.json(out);
  }));

  r.post('/feedback', rodar(async (req, res) => {
    const email = emailDe(req);
    const b = Feedback.safeParse(req.body);
    if (!b.success) throw new ErroHttp(400, 'Feedback inválido.');
    const p = (await d.db.query(`SELECT email FROM ${S}.pergunta WHERE message_id = $1`, [b.data.messageId])).rows[0];
    if (!p || String(p.email) !== email) throw new ErroHttp(403, 'Essa pergunta não é sua.');
    await d.db.query(`INSERT INTO ${S}.feedback (message_id, email, util, comentario) VALUES ($1, $2, $3, $4)
      ON CONFLICT (message_id) DO UPDATE SET util = COALESCE(EXCLUDED.util, ${S}.feedback.util), comentario = COALESCE(EXCLUDED.comentario, ${S}.feedback.comentario), atualizado_em = now()`,
      [b.data.messageId, email, b.data.util ?? null, b.data.comentario || null]);
    limpar();
    const { res: rr } = await placar();
    res.json({ ok: true, pontos: rr.porPergunta.get(b.data.messageId) ?? null });
  }));

  r.get('/progresso', rodar((req, res) => {
    res.set('Cache-Control', 'no-store');
    const email = emailDe(req);
    res.json({ emAndamento: emAndamento.has(email), passos: progresso.get(email) ?? [] });
    return Promise.resolve();
  }));

  // Follow-up chips under the last answer: only for a question of the person (the model runs with her own token).
  r.post('/sugestoes', rodar(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const email = emailDe(req);
    const b = PedidoSugestoes.safeParse(req.body);
    if (!b.success || !d.sugerir) { res.json({ sugestoes: [] }); return; }
    const p = (await d.db.query(`SELECT email, texto FROM ${S}.pergunta WHERE message_id = $1`, [b.data.messageId])).rows[0];
    if (!p || String(p.email) !== email) throw new ErroHttp(403, 'Essa pergunta não é sua.');
    const resposta = b.data.resposta.replace(/<[^>]+>/g, ' ').slice(0, 3000);
    res.json({ sugestoes: await d.sugerir(tokenDe(req), String(p.texto), resposta) });
  }));

  r.get('/minhas-perguntas', rodar(async (req, res) => {
    const email = emailDe(req);
    const { rows } = await d.db.query(`SELECT q.message_id, q.conversation_id, q.texto, q.criada_em, q.criterios, f.util, f.comentario, (dq.message_id IS NOT NULL OR EXISTS (SELECT 1 FROM ${S}.destaque d2 JOIN ${S}.pergunta q2 ON q2.message_id = d2.message_id WHERE q2.texto_norm = q.texto_norm)) AS destaque
      FROM ${S}.pergunta q LEFT JOIN ${S}.feedback f USING (message_id) LEFT JOIN ${S}.destaque dq USING (message_id) WHERE q.email = $1 ORDER BY q.criada_em DESC LIMIT 200`, [email]);
    const { res: rr } = await placar();
    const vazio = { etapa: 0 as const, conta: false, motivo: 'fora' as const, total: 0, base: 0, qualidade: 0, feedback: 0, aprofundamento: 0, destaque: 0 };
    const lista: MinhaPergunta[] = rows.map((x) => ({ messageId: String(x.message_id), conversationId: String(x.conversation_id), texto: String(x.texto), criadaEm: new Date(x.criada_em as string).toISOString(), criterios: Number(x.criterios), util: x.util == null ? null : Boolean(x.util), comentario: (x.comentario as string | null) ?? null, destaque: Boolean(x.destaque), pontos: rr.porPergunta.get(String(x.message_id)) ?? vazio }));
    res.json({ perguntas: lista, limiteDia: LIMITE_DIA });
  }));

  const linhaPublica = (l: Linha, email: string): LinhaRanking => ({ posicao: l.posicao, nome: l.nome, total: l.total, etapa1: l.etapa1, etapa2: l.etapa2, badges: BADGES.filter((b) => l.badges[b.id].conquistado).map((b) => b.id), eu: l.email === email, alcancadoEm: l.alcancadoEm });
  r.get('/ranking', rodar(async (req, res) => {
    const email = emailDe(req);
    const { res: rr } = await placar();
    const eu = rr.linhas.find((l) => l.email === email);
    const out: Ranking = { linhas: rr.linhas.filter((l) => l.total > 0).slice(0, 250).map((l) => linhaPublica(l, email)), eu: eu ? linhaPublica(eu, email) : null, pessoas: rr.linhas.length };
    res.json(out);
  }));

  // ---------- ambassadors ----------
  // Who opened the app (by login), who asked through it and who did not, the questions of December and January and the feedback.
  r.get('/admin/resumo', rodar(async (req, res) => {
    soEmbaixador(req);
    const [a, q, f, { res: rr }] = await Promise.all([
      d.db.query(`SELECT email, nome, criado_em, ultimo_acesso FROM ${S}.participante`),
      d.db.query(`SELECT email, criada_em FROM ${S}.pergunta`),
      d.db.query(`SELECT count(*) FILTER (WHERE util)::int AS uteis, count(*) FILTER (WHERE util = false)::int AS nao_uteis FROM ${S}.feedback`),
      placar(),
    ]);
    const pontos = new Map(rr.linhas.map((l) => [l.email, { total: l.total, badges: BADGES.filter((b) => l.badges[b.id].conquistado).length }]));
    const base = resumirParticipantes(
      a.rows.map((x) => ({ email: String(x.email), nome: String(x.nome), criado_em: new Date(x.criado_em as string), ultimo_acesso: x.ultimo_acesso ? new Date(x.ultimo_acesso as string) : null })),
      q.rows.map((x) => ({ email: String(x.email), criada_em: new Date(x.criada_em as string) })), pontos);
    const uteis = Number(f.rows[0]?.uteis ?? 0), naoUteis = Number(f.rows[0]?.nao_uteis ?? 0);
    const out: ResumoAdmin = { ...base, comFeedback: uteis + naoUteis, uteis, naoUteis };
    res.json(out);
  }));

  r.get('/admin/perguntas', rodar(async (req, res) => {
    soEmbaixador(req);
    const filtro = typeof req.query.filtro === 'string' ? req.query.filtro : '';
    const onde = filtro === 'uteis' ? 'WHERE f.util' : filtro === 'nao-uteis' ? 'WHERE f.util = false' : filtro === 'sem-feedback' ? 'WHERE f.message_id IS NULL' : filtro === 'destaques' ? `WHERE dq.message_id IS NOT NULL OR EXISTS (SELECT 1 FROM ${S}.destaque d2 JOIN ${S}.pergunta q2 ON q2.message_id = d2.message_id WHERE q2.texto_norm = q.texto_norm)` : filtro === 'comentarios' ? "WHERE coalesce(f.comentario, '') <> ''" : '';
    const { rows } = await d.db.query(`SELECT q.message_id, p.nome, p.email, q.texto, q.criada_em, q.criterios, f.util, f.comentario, (dq.message_id IS NOT NULL) AS destaque,
      (dq.message_id IS NULL AND EXISTS (SELECT 1 FROM ${S}.destaque d2 JOIN ${S}.pergunta q2 ON q2.message_id = d2.message_id WHERE q2.texto_norm = q.texto_norm)) AS destaque_auto
      FROM ${S}.pergunta q JOIN ${S}.participante p ON p.email = q.email LEFT JOIN ${S}.feedback f ON f.message_id = q.message_id LEFT JOIN ${S}.destaque dq ON dq.message_id = q.message_id
      ${onde} ORDER BY q.criada_em DESC LIMIT 300`);
    const lista: PerguntaAdmin[] = rows.map((x) => { const criada = new Date(x.criada_em as string); return { messageId: String(x.message_id), nome: String(x.nome), email: String(x.email), texto: String(x.texto), criadaEm: criada.toISOString(), criterios: Number(x.criterios), util: x.util == null ? null : Boolean(x.util), comentario: (x.comentario as string | null) ?? null, destaque: Boolean(x.destaque), destaqueAuto: Boolean(x.destaque_auto), etapa: etapaDoDia(diaSP(criada), d.datas) }; });
    res.json({ perguntas: lista });
  }));

  r.post('/admin/destaque', rodar(async (req, res) => {
    const quem = soEmbaixador(req);
    const b = Destaque.safeParse(req.body);
    if (!b.success) throw new ErroHttp(400, 'Pedido inválido.');
    if (b.data.marcar) {
      const ok = await d.db.query(`INSERT INTO ${S}.destaque (message_id, marcado_por) SELECT message_id, $2 FROM ${S}.pergunta WHERE message_id = $1 ON CONFLICT DO NOTHING`, [b.data.messageId, quem]);
      if (!ok.rowCount && !(await d.db.query(`SELECT 1 FROM ${S}.destaque WHERE message_id = $1`, [b.data.messageId])).rows.length) throw new ErroHttp(404, 'Pergunta não encontrada.');
    } else await d.db.query(`DELETE FROM ${S}.destaque WHERE message_id = $1`, [b.data.messageId]);
    limpar();
    res.json({ ok: true });
  }));

  // Everyone with points, their badges and level (for the ambassadors to recognize people; there is no prize).
  r.get('/admin/badges.csv', rodar(async (req, res) => {
    soEmbaixador(req);
    const { res: rr } = await placar();
    const nivel = (l: Linha) => (l.badges.ouro.conquistado ? 'Ouro' : l.badges.prata.conquistado ? 'Prata' : l.badges.bronze.conquistado ? 'Bronze' : '');
    const linhas = rr.linhas.filter((l) => l.total > 0).map((l) => {
      const ganhos = BADGES.filter((b) => b.grupo !== 'nivel' && l.badges[b.id].conquistado).map((b) => b.nome);
      return [l.posicao, l.nome, l.email, l.total, l.etapa1, l.etapa2, nivel(l), ganhos.length, ganhos.join(', ')].map(csvCel).join(';');
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="badges.csv"');
    res.send(`${String.fromCharCode(0xfeff)}posicao;nome;email;pontos;etapa1;etapa2;nivel;badges;lista\n${linhas.join('\n')}\n`);
  }));

  r.post('/admin/embaixadores', rodar(async (req, res) => {
    soEmbaixador(req);
    const e = z.object({ email: z.string().trim().toLowerCase().email() }).safeParse(req.body);
    if (!e.success) throw new ErroHttp(400, 'E-mail inválido.');
    await d.db.query(`INSERT INTO ${S}.embaixador (email) VALUES ($1) ON CONFLICT DO NOTHING`, [e.data.email]);
    embaixadoresApp.add(e.data.email);
    res.json({ ok: true });
  }));

  r.use((e: unknown, _req: Request, res: Response, _next: NextFunction) => {
    void _next;
    if (e instanceof ErroHttp) { res.status(e.status).json({ error: e.message }); return; }
    console.error('[api]', e instanceof Error ? e.message : e);
    res.status(500).json({ error: 'Algo deu errado. Tente de novo.' });
  });
  return r;
}

export async function carregarEmbaixadores(db: Banco) {
  const { rows } = await db.query(`SELECT email FROM ${S}.embaixador`);
  embaixadoresApp.clear();
  for (const x of rows) embaixadoresApp.add(String(x.email));
}
