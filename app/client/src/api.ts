/** Calls to the app API. Errors always carry a readable message (never an empty one). */
export class ErroApi extends Error {
  status: number;
  constructor(status: number, msg: string) { super(msg); this.status = status; }
}

async function ler<T>(r: Response): Promise<T> {
  const corpo = await r.json().catch(() => ({})) as { error?: string };
  if (!r.ok) throw new ErroApi(r.status, corpo.error || `Erro HTTP ${r.status}`);
  return corpo as T;
}

export async function get<T>(rota: string): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api${rota}`); } catch { throw new ErroApi(0, 'Sem conexão. Confira a rede e tente de novo.'); }
  return ler<T>(r);
}

export async function post<T>(rota: string, corpo: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); }
  catch { throw new ErroApi(0, 'Sem conexão. Confira a rede e tente de novo.'); }
  return ler<T>(r);
}
