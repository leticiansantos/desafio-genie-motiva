/** Lakebase (Postgres) state of the program: people, questions, feedback, highlights and ambassadors. */

export interface Banco { query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }> }

const nomeOk = (s: string) => /^[a-z_][a-z0-9_]{0,62}$/.test(s);
export const SCHEMA = (() => { const s = (process.env.PG_SCHEMA ?? 'perguntas').toLowerCase(); if (!nomeOk(s)) throw new Error(`PG_SCHEMA inválido: ${s}`); return s; })();

const S = SCHEMA;
export const DDL = [
  `CREATE SCHEMA IF NOT EXISTS ${S}`,
  `CREATE TABLE IF NOT EXISTS ${S}.participante (email TEXT PRIMARY KEY, nome TEXT NOT NULL, area TEXT NOT NULL, consentimento_em TIMESTAMPTZ NOT NULL, criado_em TIMESTAMPTZ NOT NULL DEFAULT now())`,
  // A question is stored only after Genie One answered it with the person's token; message_id is Genie One's or a server uuid.
  `CREATE TABLE IF NOT EXISTS ${S}.pergunta (message_id TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES ${S}.participante(email), conversation_id TEXT NOT NULL,
     texto TEXT NOT NULL, texto_norm TEXT NOT NULL, criterios INT NOT NULL DEFAULT 0, detalhe_qualidade JSONB, statement_ids TEXT[] NOT NULL DEFAULT '{}', criada_em TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS pergunta_email ON ${S}.pergunta (email, criada_em)`,
  // Genie One conversation of each question: a follow-up only continues a conversation of the same person.
  `CREATE INDEX IF NOT EXISTS pergunta_conversa ON ${S}.pergunta (conversation_id)`,
  `CREATE TABLE IF NOT EXISTS ${S}.feedback (message_id TEXT PRIMARY KEY REFERENCES ${S}.pergunta(message_id), email TEXT NOT NULL, util BOOLEAN NOT NULL, comentario TEXT, criado_em TIMESTAMPTZ NOT NULL DEFAULT now(), atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now())`,
  // Written feedback may come without the yes/no answer.
  `ALTER TABLE ${S}.feedback ALTER COLUMN util DROP NOT NULL`,
  // No sign-up any more: the first access registers the person (area and consent are no longer asked).
  `ALTER TABLE ${S}.participante ALTER COLUMN area DROP NOT NULL`,
  `ALTER TABLE ${S}.participante ALTER COLUMN consentimento_em DROP NOT NULL`,
  `ALTER TABLE ${S}.participante ADD COLUMN IF NOT EXISTS ultimo_acesso TIMESTAMPTZ`,
  `CREATE TABLE IF NOT EXISTS ${S}.destaque (message_id TEXT PRIMARY KEY REFERENCES ${S}.pergunta(message_id), marcado_por TEXT NOT NULL, criado_em TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ${S}.embaixador (email TEXT PRIMARY KEY, criado_em TIMESTAMPTZ NOT NULL DEFAULT now())`,
];

let pronto = false;
export const bancoPronto = () => pronto;

/** Creates the tables, trying again with backoff (Lakebase may be waking up); the app answers 503 meanwhile. */
export async function prepararBanco(db: Banco, espera = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<void> {
  for (let tentativa = 1; ; tentativa++) {
    try {
      for (const q of DDL) await db.query(q);
      pronto = true;
      console.log(`[banco] esquema ${S} pronto`);
      return;
    } catch (e) {
      const ms = Math.min(60_000, 2_000 * 2 ** (tentativa - 1));
      console.warn(`[banco] preparação falhou (tentativa ${tentativa}), nova tentativa em ${ms / 1000} s:`, (e as Error).message);
      await espera(ms);
    }
  }
}
