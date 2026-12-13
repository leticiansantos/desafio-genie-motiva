import { host } from './identidade';
import { workspaceId } from './genieOne';

/**
 * Follow-up questions under an answer (Genie One over MCP returns none): a small model on the AI Gateway, called with the
 * PERSON's token, writes 3 short questions on the same subject. Best effort: any failure returns [].
 */
const MODELO = () => process.env.MODELO_SUGESTOES || 'system.ai.llama-4-maverick';

/** The 3 questions from the model text: a JSON array, or one question per line as a fallback. */
export function lerSugestoes(texto: string): string[] {
  const m = /\[[\s\S]*\]/.exec(texto);
  let lista: unknown = null;
  if (m) { try { lista = JSON.parse(m[0]); } catch { lista = null; } }
  const itens = Array.isArray(lista) ? lista.map(String) : texto.split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, ''));
  return [...new Set(itens.map((x) => x.trim().replace(/^"|"$/g, '').replace(/`/g, '')).filter((x) => x.length >= 8 && x.length <= 160 && x.endsWith('?')))].slice(0, 3);
}

export function promptSugestoes(pergunta: string, resposta: string): string {
  return `Uma pessoa perguntou a um assistente de dados: "${pergunta}".\nResumo da resposta:\n${resposta}\n
Escreva 3 perguntas de continuação curtas (até 15 palavras cada), em português do Brasil, sobre o MESMO assunto e os MESMOS dados: comparar períodos, detalhar por uma dimensão (concessionária, segmento, mês), achar o maior ou o menor, ver a evolução. Cada pergunta deve citar o período ou a métrica. Não repita a pergunta original e não cite nomes de tabelas ou catálogos. Responda só com um array JSON de 3 strings.`;
}

export async function gerarSugestoes(token: string, pergunta: string, resposta: string, f: typeof fetch = fetch): Promise<string[]> {
  // The small model now and then answers without usable questions: one more try before giving up.
  const primeira = await umaVez(token, pergunta, resposta, f);
  return primeira.length ? primeira : umaVez(token, pergunta, resposta, f);
}

async function umaVez(token: string, pergunta: string, resposta: string, f: typeof fetch): Promise<string[]> {
  const ws = workspaceId();
  try {
    const r = await f(`${host()}/ai-gateway/mlflow/v1/chat/completions${ws ? `?o=${ws}` : ''}`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({ model: MODELO(), max_tokens: 300, messages: [{ role: 'user', content: promptSugestoes(pergunta, resposta) }] }),
    });
    if (!r.ok) { console.error('[sugestoes]', r.status, (await r.text().catch(() => '')).slice(0, 200)); return []; }
    const j = (await r.json()) as { choices?: { message?: { content?: unknown } }[] };
    const c = j.choices?.[0]?.message?.content;
    const texto = typeof c === 'string' ? c : Array.isArray(c) ? c.map((x: { text?: string }) => x.text ?? '').join('') : '';
    const lista = lerSugestoes(texto);
    if (!lista.length) console.error('[sugestoes] sem perguntas na resposta do modelo:', texto.slice(0, 200));
    return lista;
  } catch (e) { console.error('[sugestoes]', (e as Error).message); return []; }
}
