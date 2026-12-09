import type { Request } from 'express';

const PROD = process.env.NODE_ENV === 'production';

export class ErroHttp extends Error { constructor(public status: number, msg: string) { super(msg); } }

/** Workspace URL, with https:// (DATABRICKS_HOST may come without it). */
export const host = () => { const h = (process.env.DATABRICKS_HOST ?? '').replace(/\/+$/, ''); return h && !/^https?:\/\//.test(h) ? `https://${h}` : h; };

/**
 * Signed-in person. The Apps proxy sends the e-mail; locally AppKit's dev OBO (DATABRICKS_CONFIG_PROFILE) fills the same
 * headers with the profile's user. Without the header there is no user: never a fallback in production.
 */
export function emailDe(req: Request): string {
  const e = (req.header('x-forwarded-email') ?? req.header('x-forwarded-user') ?? (PROD ? '' : process.env.LOCAL_USER ?? '')).trim().toLowerCase();
  if (!e) throw new ErroHttp(401, 'Abra o app pelo link do Desafio Genie para entrar com a sua conta.');
  return e;
}

/** The person's token (forwarded by the Apps proxy because of user_api_scopes; locally, by AppKit's dev OBO). */
export function tokenDe(req: Request): string {
  const t = req.header('x-forwarded-access-token') ?? '';
  if (!t) throw new ErroHttp(401, 'Sem o token da pessoa: abra o app de novo e autorize o acesso.');
  return t;
}

/** Ambassadors of the install (EMBAIXADORES, comma separated) plus the ones added in the app. */
const DO_ENV = new Set((process.env.EMBAIXADORES ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
export const embaixadoresApp = new Set<string>();
export const ehEmbaixador = (email: string) => DO_ENV.has(email) || embaixadoresApp.has(email);
