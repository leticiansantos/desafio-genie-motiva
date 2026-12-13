import { BADGES, LIMITE_DIA, META_ETAPA1, PONTOS, diaSP, etapaDoDia, type BadgeId, type Datas } from '../shared/regras';

import type { ProgressoBadge } from '../shared/tipos';

/** A question as stored (only what the scoring needs). */
export interface PerguntaPontos {
  message_id: string; email: string; conversation_id: string; texto_norm: string; criada_em: Date; criterios: number;
}

export interface Pessoa { email: string; nome: string; area: string; criado_em: Date }

/** Points of one question, for the person's history and the badge in the chat. */
export interface PontosPergunta {
  etapa: 0 | 1 | 2; conta: boolean; motivo: '' | 'repetida' | 'limite' | 'fora'; base: number; qualidade: number;
  feedback: number; aprofundamento: number; destaque: number; total: number;
}

export interface Linha {
  email: string; nome: string; area: string; total: number; etapa1: number; etapa2: number;
  perguntas1: number; perguntas2: number; posicao: number;
  detalhes: Record<string, number>;
  badges: Record<BadgeId, ProgressoBadge>;
  /** ISO instant of the question or feedback that gave the last point of the current total; null when total is 0. */
  alcancadoEm: string | null;
}

export interface Resultado { linhas: Linha[]; porPergunta: Map<string, PontosPergunta> }

/**
 * Scores everyone from the stored questions, feedbacks and highlights. Pure: same input, same ranking.
 * - only questions on a stage day score; a repeated question (same normalized text, same person) never scores;
 * - at most LIMITE_DIA scored questions per person per day, in the order they were asked;
 * - stage 2 adds follow-ups (2nd+ question of a conversation), active days and the ambassador highlight;
 * - alcancadoEm = latest instant among the events that gave points (a feedback counts when given, if after the question);
 *   ranking: total desc, who reached it first, e-mail.
 */
export function calcular(pessoas: Pessoa[], perguntas: PerguntaPontos[], feedbacks: Map<string, Date>, destaques: Set<string>, datas: Datas, _hoje?: string): Resultado {
  const porPergunta = new Map<string, PontosPergunta>();
  // A highlight goes to the question text: whoever asked the same question (same normalized text) gets it too, automatically.
  const textosDestacados = new Set(perguntas.filter((p) => destaques.has(p.message_id)).map((p) => p.texto_norm));
  const destacada = (p: PerguntaPontos) => destaques.has(p.message_id) || textosDestacados.has(p.texto_norm);
  const porEmail = new Map<string, PerguntaPontos[]>();
  for (const p of [...perguntas].sort((a, b) => a.criada_em.getTime() - b.criada_em.getTime() || a.message_id.localeCompare(b.message_id))) {
    const l = porEmail.get(p.email) ?? []; l.push(p); porEmail.set(p.email, l);
  }
  const linhas: Linha[] = pessoas.map((pessoa) => {
    const det: Record<string, number> = {};
    const add = (k: string, v: number) => { if (v) det[k] = (det[k] ?? 0) + v; };
    const vistos = new Set<string>();
    const porDia = new Map<string, number>();
    const porConversa = new Map<string, number>();
    const dias2 = new Set<string>();
    let e1 = 0, e2 = 0, n1 = 0, n2 = 0, ultimo = 0;
    // Measures behind the badges (scored questions only).
    let quatro = 0, tresMais = 0, comFeedback = 0, destaques2 = 0, maiorConversa2 = 0;
    const conversa2 = new Map<string, number>();
    const marca = (t: number) => { if (t > ultimo) ultimo = t; };
    for (const p of porEmail.get(pessoa.email) ?? []) {
      const dia = diaSP(p.criada_em);
      const etapa = etapaDoDia(dia, datas);
      const pp: PontosPergunta = { etapa, conta: false, motivo: '', base: 0, qualidade: 0, feedback: 0, aprofundamento: 0, destaque: 0, total: 0 };
      const repetida = vistos.has(p.texto_norm);
      vistos.add(p.texto_norm);
      const ordemConversa = (porConversa.get(p.conversation_id) ?? 0) + 1;
      if (!repetida) porConversa.set(p.conversation_id, ordemConversa);
      if (etapa === 0) pp.motivo = 'fora';
      else if (repetida) pp.motivo = 'repetida';
      else if ((porDia.get(dia) ?? 0) >= LIMITE_DIA) pp.motivo = 'limite';
      else {
        porDia.set(dia, (porDia.get(dia) ?? 0) + 1);
        pp.conta = true;
        pp.base = PONTOS.pergunta;
        pp.qualidade = Math.max(0, Math.min(4, p.criterios)) * PONTOS.criterio;
        const fbEm = feedbacks.get(p.message_id);
        pp.feedback = fbEm ? PONTOS.feedback : 0;
        marca(p.criada_em.getTime());
        if (fbEm) marca(fbEm.getTime());
        if (p.criterios >= 4) quatro++;
        if (p.criterios >= 3) tresMais++;
        if (fbEm) comFeedback++;
        if (etapa === 2) {
          const n = (conversa2.get(p.conversation_id) ?? 0) + 1; conversa2.set(p.conversation_id, n); maiorConversa2 = Math.max(maiorConversa2, n);
          if (destacada(p)) destaques2++;
          pp.aprofundamento = ordemConversa > 1 ? PONTOS.aprofundamento : 0;
          pp.destaque = destacada(p) ? PONTOS.destaque : 0;
          dias2.add(dia);
        }
        pp.total = pp.base + pp.qualidade + pp.feedback + pp.aprofundamento + pp.destaque;
        const rotulo = etapa === 1 ? 'Etapa 1' : 'Etapa 2';
        add(`${rotulo} · perguntas`, pp.base); add(`${rotulo} · qualidade`, pp.qualidade); add(`${rotulo} · feedback`, pp.feedback);
        add('Etapa 2 · aprofundamento', pp.aprofundamento); add('Etapa 2 · destaque', pp.destaque);
        if (etapa === 1) { n1++; e1 += pp.total; if (n1 === META_ETAPA1) { e1 += PONTOS.bonusMeta; add('Etapa 1 · meta de perguntas', PONTOS.bonusMeta); } }
        else { n2++; e2 += pp.total; }
      }
      porPergunta.set(p.message_id, pp);
    }
    e2 += dias2.size * PONTOS.diaAtivo;
    add('Etapa 2 · dias ativos', dias2.size * PONTOS.diaAtivo);
    const total = e1 + e2;
    const medida: Record<BadgeId, number> = {
      primeira: n1 + n2, explorador: n1 + n2, certeira: quatro, mestre: tresMais, voz: comFeedback,
      aprofundador: maiorConversa2, constancia: dias2.size, destaque: destaques2, duasEtapas: (n1 > 0 ? 1 : 0) + (n2 > 0 ? 1 : 0),
      bronze: total, prata: total, ouro: total,
    };
    const badges = Object.fromEntries(BADGES.map((b) => {
      // Gold needs both stages: 500 points in December alone are not enough.
      const conquistado = medida[b.id] >= b.meta && (b.id !== 'ouro' || medida.duasEtapas >= 2);
      return [b.id, { atual: Math.min(medida[b.id], b.meta), meta: b.meta, conquistado }];
    })) as Record<BadgeId, ProgressoBadge>;
    return { email: pessoa.email, nome: pessoa.nome, area: pessoa.area, total, etapa1: e1, etapa2: e2, perguntas1: n1, perguntas2: n2, posicao: 0, detalhes: det, badges, alcancadoEm: ultimo > 0 && e1 + e2 > 0 ? new Date(ultimo).toISOString() : null };
  });
  const quando = (l: Linha) => (l.alcancadoEm ? Date.parse(l.alcancadoEm) : Infinity);
  linhas.sort((a, b) => b.total - a.total || (quando(a) === quando(b) ? 0 : quando(a) < quando(b) ? -1 : 1) || a.email.localeCompare(b.email));
  linhas.forEach((l, i) => { l.posicao = i + 1; });
  return { linhas, porPergunta };
}
