/** Contract between the server and the browser. */
import type { Criterio } from './qualidadePergunta';
import type { BadgeId, Datas } from './regras';

export interface PontosDaPergunta { etapa: 0 | 1 | 2; conta: boolean; motivo: '' | 'repetida' | 'limite' | 'fora'; total: number; base: number; qualidade: number; feedback: number; aprofundamento: number; destaque: number }

/** Suggested questions: general ones to find the data the person can see, and ones about the public data of the company. */
export interface Sugestoes { seusDados: string[]; publicos: string[] }

export interface Me {
  email: string; embaixador: boolean; empresa: string; areas: string[]; sugestoes: Sugestoes; datas: Datas; hoje: string; etapa: 0 | 1 | 2;
  participante: null | { nome: string; area: string };
  placar: null | { total: number; etapa1: number; etapa2: number; perguntas1: number; perguntas2: number; posicao: number; pessoas: number; detalhes: Record<string, number>; hojeContam: number; badges: Record<BadgeId, ProgressoBadge> };
}

/** Progress of one badge for the person. */
export interface ProgressoBadge { atual: number; meta: number; conquistado: boolean }

export interface MinhaPergunta { messageId: string; conversationId: string; texto: string; criadaEm: string; criterios: number; util: boolean | null; comentario: string | null; destaque: boolean; pontos: PontosDaPergunta }

export interface LinhaRanking { posicao: number; nome: string; area: string; total: number; etapa1: number; etapa2: number; badges: BadgeId[]; eu: boolean; alcancadoEm: string | null }
export interface Ranking { linhas: LinhaRanking[]; eu: LinhaRanking | null; pessoas: number }

export interface PerguntaAdmin { messageId: string; nome: string; email: string; area: string; texto: string; criadaEm: string; criterios: number; util: boolean | null; comentario: string | null; destaque: boolean; etapa: 0 | 1 | 2 }
export interface ResumoAdmin { pessoas: number; perguntas: number; comFeedback: number; uteis: number; naoUteis: number; porArea: { area: string; pessoas: number; perguntas: number; uteis: number; naoUteis: number }[] }

/** One query Genie One ran for the answer (columns and rows as text, as the MCP returns them). */
export interface Consulta { titulo?: string; sql?: string; colunas: string[]; linhas: (string | null)[][] }
/** POST /api/perguntar */
export interface RespostaPerguntar {
  messageId: string; conversaId: string; resposta: string; consultas: Consulta[];
  pontos: PontosDaPergunta | null; criterios: Record<Criterio, boolean>; aplicavel: boolean;
}
