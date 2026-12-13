/**
 * Rules of the Desafio Genie Motiva (questions only), shared by the server (scoring) and the browser (rules screen).
 * Two stages of questions; the dates come from the install (env) and default to the program calendar.
 */

export const PONTOS = {
  /** Each question answered by Genie and validated in the person's account. */
  pergunta: 10,
  /** Each quality criterion met (period, metric, breakdown, focus), up to 4. */
  criterio: 2,
  /** Answering "were the data useful?" for that question. */
  feedback: 2,
  /** Stage 1: once, when the person reaches META_ETAPA1 scored questions. */
  bonusMeta: 30,
  /** Stage 2: a follow-up question (2nd or later in the same conversation). */
  aprofundamento: 5,
  /** Stage 2: each different day with at least one scored question. */
  diaAtivo: 10,
  /** Stage 2: the question chosen as highlight by an ambassador. */
  destaque: 50,
} as const;

/** Questions that score per person per day (the others are answered, but do not score). */
export const LIMITE_DIA = 5;
export const META_ETAPA1 = 10;
/**
 * Badges: the only reward of the challenge (no prize). Earned from scored questions only (repeated questions, the daily limit
 * and days off the stages do not count). Some open only in stage 2, and Gold needs both stages: that brings people back in January.
 * `etapa` 2 = only stage 2 questions count; `meta` = how much of the measure earns the badge.
 */
export type BadgeId = 'primeira' | 'explorador' | 'certeira' | 'mestre' | 'voz' | 'aprofundador' | 'constancia' | 'destaque' | 'duasEtapas' | 'bronze' | 'prata' | 'ouro';
export interface Badge { id: BadgeId; emoji: string; nome: string; curto: string; como: string; meta: number; etapa?: 2; grupo: 'perguntas' | 'etapa2' | 'nivel' }
export const BADGES: readonly Badge[] = [
  { id: 'primeira', curto: 'Primeira', emoji: '🌱', nome: 'Primeira pergunta', como: 'Faça a primeira pergunta que pontua', meta: 1, grupo: 'perguntas' },
  { id: 'explorador', curto: 'Explorador', emoji: '🔍', nome: 'Explorador(a)', como: '10 perguntas que pontuam', meta: 10, grupo: 'perguntas' },
  { id: 'certeira', curto: 'Certeira', emoji: '🎯', nome: 'Pergunta certeira', como: 'Uma pergunta com os 4 critérios: período, métrica, recorte e foco', meta: 1, grupo: 'perguntas' },
  { id: 'mestre', curto: 'Mestre', emoji: '🧠', nome: 'Mestre das perguntas', como: '10 perguntas com 3 ou mais critérios', meta: 10, grupo: 'perguntas' },
  { id: 'voz', curto: 'Voz dos dados', emoji: '💬', nome: 'Voz dos dados', como: 'Diga se os dados foram úteis em 10 respostas', meta: 10, grupo: 'perguntas' },
  { id: 'aprofundador', curto: 'Aprofunda', emoji: '🧭', nome: 'Aprofundador(a)', como: 'Na Etapa 2, 3 perguntas seguidas na mesma conversa', meta: 3, etapa: 2, grupo: 'etapa2' },
  { id: 'constancia', curto: 'Constância', emoji: '📅', nome: 'Constância', como: 'Na Etapa 2, pergunte em 5 dias diferentes', meta: 5, etapa: 2, grupo: 'etapa2' },
  { id: 'destaque', curto: 'Destaque', emoji: '⭐', nome: 'Destaque', como: 'Na Etapa 2, uma pergunta escolhida pelos embaixadores', meta: 1, etapa: 2, grupo: 'etapa2' },
  { id: 'duasEtapas', curto: '2 etapas', emoji: '🏁', nome: 'Duas etapas', como: 'Pergunte na Etapa 1 e volte para perguntar na Etapa 2', meta: 2, grupo: 'etapa2' },
  { id: 'bronze', curto: 'Bronze', emoji: '🥉', nome: 'Nível Bronze', como: '100 pontos', meta: 100, grupo: 'nivel' },
  { id: 'prata', curto: 'Prata', emoji: '🥈', nome: 'Nível Prata', como: '250 pontos', meta: 250, grupo: 'nivel' },
  { id: 'ouro', curto: 'Ouro', emoji: '🥇', nome: 'Nível Ouro', como: '500 pontos e o badge Duas etapas', meta: 500, grupo: 'nivel' },
];

export interface Datas { etapa1Inicio: string; etapa1Fim: string; etapa2Inicio: string; etapa2Fim: string }

export const DATAS_PADRAO: Datas = { etapa1Inicio: '2026-12-01', etapa1Fim: '2026-12-24', etapa2Inicio: '2027-01-05', etapa2Fim: '2027-01-27' };

/** Stage of a day (YYYY-MM-DD, São Paulo time): 1, 2, or 0 (before, the break between stages, or after the end). */
export function etapaDoDia(dia: string, d: Datas): 0 | 1 | 2 {
  if (dia >= d.etapa1Inicio && dia <= d.etapa1Fim) return 1;
  if (dia >= d.etapa2Inicio && dia <= d.etapa2Fim) return 2;
  return 0;
}

/** Day (YYYY-MM-DD) of an instant in São Paulo time. */
export const diaSP = (t: Date | string | number): string => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

/** Text used to spot a repeated question: lower case, no accents, no punctuation, single spaces. */
export const normalizar = (t: string): string => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
