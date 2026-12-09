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
/** T-shirt for the first N of the ranking (with at least one question in each stage). */
export const CAMISETAS = 200;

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
