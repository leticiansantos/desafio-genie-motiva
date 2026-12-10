import type { Consulta } from '../shared/tipos';
import { host } from './identidade';

/**
 * Genie One over MCP (JSON-RPC over HTTP), with the person's own token (user_api_scopes). The answer may come as JSON or as
 * server-sent events. The shape of the tool results is read in one place (normalizarResposta and helpers), defensively.
 */

export class ErroGenieOne extends Error {
  constructor(public status: 401 | 403 | 429 | 502 | 503 | 504, msg: string) { super(msg); }
}

export interface RespostaGenieOne { conversaId: string; messageId: string | null; resposta: string; consultas: Consulta[] }

export interface Opcoes {
  fetch?: typeof fetch;
  /** Total time for the whole question, in ms (default 120 s). */
  prazoMs?: number;
  /** Pause between polls, in ms (default 2 s). */
  intervaloMs?: number;
  esperar?: (ms: number) => Promise<void>;
  /** Steps Genie One reports while it works (progress_steps and the reasoning blocks), sent on every poll that has any. */
  aoPassos?: (passos: string[]) => void;
}

const MSG_502 = 'O Genie One não respondeu agora. Tente de novo em instantes.';
const MSG_401 = 'Sua sessão expirou. Abra o app de novo.';
const MSG_403 = 'Você não tem acesso ao Genie One. Peça acesso ao Genie One (EXECUTE em system.ai.genie_one_mcp) ao time de dados.';
const MSG_429 = 'O Genie One está com muitas perguntas agora. Espere alguns segundos e tente de novo.';
const MSG_504 = 'O Genie One demorou demais para responder. Tente de novo.';
const MSG_FALHA = 'O Genie One não conseguiu responder agora. Tente de novo em instantes.';
const LIMITE_LINHAS = 200;
const PERMISSAO = /permission|denied|EXECUTE|forbidden/i;

export function workspaceId(env: NodeJS.ProcessEnv = process.env): string {
  const manual = (env.GENIE_ONE_WORKSPACE_ID ?? '').replace(/\D/g, '');
  if (manual) return manual;
  const h = (env.DATABRICKS_HOST ?? '').trim();
  return /adb-(\d+)\./.exec(h)?.[1] ?? '';
}

export function mcpUrl(env: NodeJS.ProcessEnv = process.env): string {
  const ws = workspaceId(env);
  return `${host()}/ai-gateway/mcp-services/system.ai.genie_one_mcp${ws ? `?o=${ws}` : ''}`;
}

// ---------- parsing of the tool results (the only place that knows the shape) ----------
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const txt = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');

/** Same clean-up of the answer markdown as the other apps: comments, reasoning blocks and the status line go away. */
export function limparResposta(md: string): string {
  return md.replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]*:citation\[[^\]]*\]/g, '').replace(/<details>[\s\S]*?<\/details>/g, '').replace(/^\*\*Status:\*\*.*$/m, '').replace(/\n{3,}/g, '\n\n').trim();
}

/** One Genie One step as a short sentence in Portuguese: no SQL text, no result tables, no internal markers. */
export function passoLegivel(bruto: string): string {
  const x = bruto.replace(/<!?\s*--[\s\S]*?--\s*>/g, ' ').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  const linhas = /^query result:\s*query returned (\d+) rows?/i.exec(x);
  if (linhas) return Number(linhas[1]) === 1 ? 'A consulta trouxe 1 linha' : `A consulta trouxe ${linhas[1]} linhas`;
  if (/^query result:/i.test(x)) return 'A consulta terminou';
  if (/^running sql:/i.test(x)) return 'Rodando uma consulta SQL';
  if (/^(searching|search)\b/i.test(x)) return 'Procurando os dados';
  const f = x.replace(/^(thinking|reasoning|step):\s*/i, '').split(' | ')[0].trim();
  return f.length > 180 ? `${f.slice(0, 177)}…` : f;
}

/** Steps of a poll: the progress_steps field plus the first sentence of each reasoning block (<details>) of the text. */
export function passosDoPoll(dados: Obj, texto: string): string[] {
  const doCampo = Array.isArray(dados.progress_steps) ? dados.progress_steps.map((p) => (isObj(p) ? txt(p.description) || txt(p.title) || txt(p.message) || txt(p.text) : txt(p))) : [];
  const fontes = [txt(dados.final_answer), texto].join('\n');
  const doTexto = [...fontes.matchAll(/<details>\s*<summary>[^<]*<\/summary>([\s\S]*?)<\/details>/g)].map(([, corpo]) => corpo.trim().split(/(?<=[.!?])\s/)[0] ?? '');
  return [...new Set([...doCampo, ...doTexto].map(passoLegivel).filter(Boolean))].slice(-12);
}

/** A cell as text: null/undefined -> null, objects -> JSON, the rest -> String. */
export function celulaTexto(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v as string | number | boolean);
}

const nomeColuna = (c: unknown): string => (isObj(c) ? txt(c.name) || txt(c.column_name) || txt(c.label) : txt(c));

/** Columns and rows of a query result (or of a query item that carries them inline). Rows may be arrays or objects by column name. */
export function colunasELinhas(r: Obj): { colunas: string[]; linhas: (string | null)[][] } | null {
  const bruto = Array.isArray(r.columns) ? r.columns : Array.isArray(r.schema) ? r.schema : null;
  const rows = Array.isArray(r.rows) ? r.rows : Array.isArray(r.data) ? r.data : Array.isArray(r.data_array) ? r.data_array : null;
  if (!bruto && !rows) return null;
  let colunas = (bruto ?? []).map(nomeColuna);
  const linhasBrutas = rows ?? [];
  if (!colunas.length && isObj(linhasBrutas[0])) colunas = Object.keys(linhasBrutas[0]);
  const linhas = linhasBrutas.slice(0, LIMITE_LINHAS).map((l) => (Array.isArray(l) ? l.map(celulaTexto) : isObj(l) ? colunas.map((c) => celulaTexto(l[c])) : [celulaTexto(l)]));
  return { colunas, linhas };
}

export interface ItemConsulta { itemId: string; sql: string; titulo?: string; inline: { colunas: string[]; linhas: (string | null)[][] } | null }

/** The query items of a poll/ask result (only those with an item id or inline data). */
export function itensDeConsulta(dados: Obj): ItemConsulta[] {
  const lista = [dados.query_items, dados.queries, dados.query_results].find(Array.isArray) as unknown[] | undefined;
  return (lista ?? []).filter(isObj).map((i) => ({
    itemId: txt(i.item_id) || txt(i.id),
    sql: (txt(i.sql) || txt(i.query)).trim(),
    titulo: (txt(i.title) || txt(i.name) || txt(i.description)).trim() || undefined,
    inline: colunasELinhas(i),
  })).filter((i) => i.itemId || i.inline);
}

/** Builds the Consulta of one item from its result (null = the result could not be fetched: keeps only the SQL). */
export function consultaDe(item: ItemConsulta, resultado: Obj | null): Consulta {
  const dados = (resultado ? colunasELinhas(resultado) : null) ?? item.inline ?? { colunas: [], linhas: [] };
  return { ...(item.titulo ? { titulo: item.titulo } : {}), ...(item.sql ? { sql: item.sql } : {}), colunas: dados.colunas, linhas: dados.linhas };
}

/** The final text/answer and queries from the tool data. `resultados` is indexed by item id. */
export function normalizarResposta(dados: Obj, texto: string, resultados: Map<string, Obj | null> = new Map()): { messageId: string | null; resposta: string; consultas: Consulta[] } {
  const final = limparResposta(txt(dados.final_answer));
  // Fallback: the text content, unless it is just the JSON of the structured data.
  const textoLivre = /^\s*[{[]/.test(texto) ? '' : limparResposta(texto);
  const resposta = final || textoLivre;
  return {
    messageId: txt(dados.response_id) || txt(dados.message_id) || null,
    resposta,
    consultas: itensDeConsulta(dados).map((i) => consultaDe(i, resultados.get(i.itemId) ?? null)),
  };
}

// ---------- MCP transport ----------
interface Rpc { result?: { structuredContent?: Obj; content?: { type?: string; text?: string }[]; isError?: boolean }; error?: { code?: number; message?: string } }
interface Ctx { token: string; chave: string; f: typeof fetch; fim: number; url: string }

let seq = 0;
const sessoes = new Map<string, string>();
/** For tests. */
export function limparSessoes(): void { sessoes.clear(); }

/** The MCP session id sent is no longer known by the server. */
class SessaoVencida extends Error {}

const restante = (c: Ctx) => c.fim - Date.now();

async function rpc(c: Ctx, method: string, params: unknown): Promise<{ rpc: Rpc; sessao: string | null }> {
  const ms = restante(c);
  if (ms <= 0) throw new ErroGenieOne(504, MSG_504);
  const sessao = sessoes.get(c.chave);
  let r: Response; let texto: string;
  try {
    r = await c.f(c.url, {
      method: 'POST', signal: AbortSignal.timeout(ms),
      headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(sessao ? { 'Mcp-Session-Id': sessao } : {}) },
      // A notification carries no id (JSON-RPC); only requests do.
      body: JSON.stringify({ jsonrpc: '2.0', ...(method.startsWith('notifications/') ? {} : { id: ++seq }), method, params }),
    });
    texto = await r.text();
  } catch (e) {
    const nome = (e as Error | undefined)?.name;
    if (nome === 'AbortError' || nome === 'TimeoutError' || restante(c) <= 0) throw new ErroGenieOne(504, MSG_504);
    console.error('[genie-one] rede:', String((e as Error | undefined)?.message ?? e).slice(0, 300));
    throw new ErroGenieOne(502, MSG_502);
  }
  // MCP (streamable HTTP): an expired or unknown session id is answered with HTTP 404 (some servers 400).
  if (sessao && (r.status === 404 || r.status === 400)) throw new SessaoVencida();
  if (!r.ok) {
    console.error('[genie-one]', r.status, texto.slice(0, 300));
    if (r.status === 401) throw new ErroGenieOne(401, MSG_401);
    if (r.status === 403) throw new ErroGenieOne(403, MSG_403);
    if (r.status === 429) throw new ErroGenieOne(429, MSG_429);
    if (r.status === 503) throw new ErroGenieOne(503, 'O Genie One está indisponível agora. Tente de novo em instantes.');
    throw new ErroGenieOne(502, MSG_502);
  }
  const bruto = (r.headers.get('content-type') ?? '').includes('text/event-stream')
    ? texto.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).filter(Boolean).pop() ?? '{}'
    : texto.trim() || '{}';
  try { return { rpc: JSON.parse(bruto) as Rpc, sessao: r.headers.get('mcp-session-id') }; } catch {
    console.error('[genie-one] resposta inválida:', texto.slice(0, 300));
    throw new ErroGenieOne(502, MSG_502);
  }
}

/** Calls one Genie One tool. Stateless first; if the server asks for a session, initializes once per person and retries. */
async function ferramenta(c: Ctx, name: string, args: Obj): Promise<{ dados: Obj; texto: string }> {
  const iniciar = async () => {
    sessoes.delete(c.chave);
    const ini = await rpc(c, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'desafio-genie-perguntas', version: '1' } });
    if (ini.sessao) sessoes.set(c.chave, ini.sessao);
    await rpc(c, 'notifications/initialized', {}).catch((e: unknown) => { if (e instanceof ErroGenieOne && e.status === 504) throw e; });
  };
  const chamar = async () => (await rpc(c, 'tools/call', { name, arguments: args })).rpc;
  let j: Rpc;
  // The session kept for the person expired on the server: start a new one and try once more.
  try { j = await chamar(); } catch (e) { if (!(e instanceof SessaoVencida)) throw e; await iniciar(); try { j = await chamar(); } catch (e2) { if (e2 instanceof SessaoVencida) throw new ErroGenieOne(502, MSG_502); throw e2; } }
  if (j.error && /session|initializ/i.test(j.error.message ?? '')) { await iniciar(); j = await chamar(); }
  if (j.error) {
    console.error('[genie-one]', name, (j.error.message ?? '').slice(0, 300));
    throw new ErroGenieOne(PERMISSAO.test(j.error.message ?? '') ? 403 : 502, PERMISSAO.test(j.error.message ?? '') ? MSG_403 : MSG_FALHA);
  }
  const texto = (j.result?.content ?? []).map((x) => x.text ?? '').join('\n');
  if (j.result?.isError) {
    console.error('[genie-one]', name, texto.slice(0, 300));
    throw new ErroGenieOne(PERMISSAO.test(texto) ? 403 : 502, PERMISSAO.test(texto) ? MSG_403 : MSG_FALHA);
  }
  let dados = j.result?.structuredContent;
  if (!isObj(dados)) {
    // Some servers send only the text content, as JSON.
    try { const p: unknown = JSON.parse(texto); dados = isObj(p) ? p : {}; } catch { dados = {}; }
  }
  return { dados, texto };
}

// ---------- the question ----------
const EM_ANDAMENTO = new Set(['in_progress', 'pending', 'running', 'queued', 'submitted', 'executing', 'started']);
// Terminal statuses of genie_poll_response other than completed (enum seen live in tools/list).
const FALHOU = new Set(['failed', 'incomplete', 'pending_approval', 'error', 'cancelled', 'canceled']);

export async function perguntarGenieOne(token: string, chave: string, pergunta: string, conversaId: string | undefined, o: Opcoes = {}): Promise<RespostaGenieOne> {
  if (!token) throw new ErroGenieOne(401, MSG_401);
  const c: Ctx = { token, chave, f: o.fetch ?? fetch, fim: Date.now() + (o.prazoMs ?? 120_000), url: mcpUrl() };
  // Genie One already holds each poll for ~3 s while it works (seen live): a short gap is enough.
  const intervalo = o.intervaloMs ?? 1000;
  const esperar = o.esperar ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));

  const ask = await ferramenta(c, 'genie_ask', { question: pergunta, ...(conversaId ? { conversation_id: conversaId } : {}) });
  const conv = txt(ask.dados.conversation_id) || conversaId || '';
  let respId = txt(ask.dados.response_id) || txt(ask.dados.message_id);
  let dados = ask.dados; let texto = ask.texto;
  const pronto = (d: Obj) => txt(d.final_answer).trim() !== '' || (txt(d.status).toLowerCase() === 'completed');
  if (!pronto(dados)) {
    if (!respId) { console.error('[genie-one] genie_ask sem response_id'); throw new ErroGenieOne(502, MSG_502); }
    for (;;) {
      const p = await ferramenta(c, 'genie_poll_response', { conversation_id: conv, response_id: respId });
      dados = p.dados; texto = p.texto;
      respId = txt(dados.response_id) || respId;
      const st = txt(dados.status).toLowerCase();
      const passos = passosDoPoll(dados, texto);
      if (passos.length) o.aoPassos?.(passos);
      if (FALHOU.has(st)) { console.error('[genie-one] status', st); throw new ErroGenieOne(502, MSG_FALHA); }
      if (!EM_ANDAMENTO.has(st) && (st || pronto(dados))) break;
      if (restante(c) <= 0) throw new ErroGenieOne(504, MSG_504);
      await esperar(Math.max(0, Math.min(intervalo, restante(c))));
      if (restante(c) <= 0) throw new ErroGenieOne(504, MSG_504);
    }
  }

  // Results of each query, in parallel; a failure keeps only the SQL.
  const itens = itensDeConsulta(dados).filter((i) => i.itemId);
  const resultados = new Map<string, Obj | null>();
  await Promise.all(itens.map(async (i) => {
    try { resultados.set(i.itemId, (await ferramenta(c, 'genie_get_query_result', { conversation_id: conv, response_id: respId, item_id: i.itemId })).dados); }
    catch (e) { if (e instanceof ErroGenieOne && e.status === 504) throw e; resultados.set(i.itemId, null); }
  }));

  const n = normalizarResposta(dados, texto, resultados);
  return { conversaId: conv, messageId: n.messageId ?? (respId || null), resposta: n.resposta, consultas: n.consultas };
}
