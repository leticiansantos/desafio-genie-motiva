/** Contract between the server and the browser. */
import type { Criterio } from './qualidadePergunta';
import type { BadgeId, Datas } from './regras';

export interface PontosDaPergunta { etapa: 0 | 1 | 2; conta: boolean; motivo: '' | 'repetida' | 'limite' | 'fora'; total: number; base: number; qualidade: number; feedback: number; aprofundamento: number; destaque: number }

/** Suggested questions: general ones to find the data the person can see, and ones about the public data of the company. */
export interface Sugestoes { seusDados: string[]; publicos: string[] }

export interface Me {
  email: string; embaixador: boolean; empresa: string; sugestoes: Sugestoes; datas: Datas; hoje: string; etapa: 0 | 1 | 2;
  /** Always filled: the first access registers the person (no sign-up). */
  participante: { nome: string };
  placar: null | { total: number; etapa1: number; etapa2: number; perguntas1: number; perguntas2: number; posicao: number; pessoas: number; detalhes: Record<string, number>; hojeContam: number; badges: Record<BadgeId, ProgressoBadge> };
}

/** Progress of one badge for the person. */
export interface ProgressoBadge { atual: number; meta: number; conquistado: boolean }

export interface MinhaPergunta { messageId: string; conversationId: string; texto: string; criadaEm: string; criterios: number; util: boolean | null; comentario: string | null; destaque: boolean; pontos: PontosDaPergunta }

export interface LinhaRanking { posicao: number; nome: string; total: number; etapa1: number; etapa2: number; badges: BadgeId[]; eu: boolean; alcancadoEm: string | null }
export interface Ranking { linhas: LinhaRanking[]; eu: LinhaRanking | null; pessoas: number }

export interface PerguntaAdmin { messageId: string; nome: string; email: string; texto: string; criadaEm: string; criterios: number; util: boolean | null; comentario: string | null; destaque: boolean; /** Same text as a highlighted question of someone else: highlighted automatically. */ destaqueAuto: boolean; etapa: 0 | 1 | 2 }
/** Ambassadors: one person who opened the app (registered by the login). */
export interface ParticipanteAdmin { email: string; nome: string; primeiroAcesso: string; ultimoAcesso: string; perguntas: number; perguntasDez: number; perguntasJan: number; ultimaPergunta: string | null; pontos: number; badges: number }
export interface ParticipantesAdmin { usuariosApp: number; comPergunta: number; semPergunta: number; usuariosDez: number; usuariosJan: number; perguntas: number; perguntasDez: number; perguntasJan: number; pessoas: ParticipanteAdmin[] }
export interface ResumoAdmin extends Omit<ParticipantesAdmin, 'pessoas'> { comFeedback: number; uteis: number; naoUteis: number; pessoas: ParticipanteAdmin[] }

/** One query Genie One ran for the answer (columns and rows as text, as the MCP returns them). */
export interface Consulta { titulo?: string; sql?: string; colunas: string[]; linhas: (string | null)[][] }
/** POST /api/perguntar */
export interface RespostaPerguntar {
  messageId: string; conversaId: string; resposta: string; consultas: Consulta[];
  pontos: PontosDaPergunta | null; criterios: Record<Criterio, boolean>; aplicavel: boolean;
}
