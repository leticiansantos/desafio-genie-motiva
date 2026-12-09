/** Tiny markdown parser (no dependencies): headings, paragraphs, lists, pipe tables, bold, inline code and http(s) links. Output is data, never HTML. */
export type Inline =
  | { tipo: 'texto' | 'negrito' | 'codigo'; texto: string }
  | { tipo: 'link'; url: string; itens: Inline[] };
export type Bloco =
  | { tipo: 'titulo'; nivel: number; itens: Inline[] }
  | { tipo: 'paragrafo'; itens: Inline[] }
  | { tipo: 'lista'; ordenada: boolean; itens: Inline[][] }
  | { tipo: 'tabela'; cabecalho: Inline[][]; linhas: Inline[][][] };

const LINK = /^https?:\/\/[^\s]+$/i;

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[((?:[^\][]|`[^`]*`)+)\]\((\S+?)\)/g;
  let ultimo = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > ultimo) out.push({ tipo: 'texto', texto: s.slice(ultimo, m.index) });
    if (m[1] !== undefined) out.push({ tipo: 'negrito', texto: m[1] });
    else if (m[2] !== undefined) out.push({ tipo: 'codigo', texto: m[2] });
    else if (LINK.test(m[4])) out.push({ tipo: 'link', url: m[4], itens: parseInline(m[3]) });
    else out.push({ tipo: 'texto', texto: m[0] }); // unsafe scheme (javascript:, data:...): keep as plain text
    ultimo = m.index + m[0].length;
  }
  if (ultimo < s.length) out.push({ tipo: 'texto', texto: s.slice(ultimo) });
  return out;
}

const ehLinhaTabela = (l: string) => l.startsWith('|') && l.indexOf('|', 1) > 0;
const ehSeparador = (l: string) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(l) && l.includes('|');
function celulas(l: string): Inline[][] {
  const t = l.replace(/^\|/, '').replace(/\|$/, '');
  return t.split(/(?<!\\)\|/).map((c) => parseInline(c.replace(/\\\|/g, '|').trim()));
}

export function parseMarkdown(md: string): Bloco[] {
  const blocos: Bloco[] = [];
  let par: string[] = [];
  const fechar = () => { if (par.length) { blocos.push({ tipo: 'paragrafo', itens: parseInline(par.join(' ')) }); par = []; } };
  const linhas = md.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim());
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];
    if (!linha) { fechar(); continue; }
    if (ehLinhaTabela(linha) && i + 1 < linhas.length && ehSeparador(linhas[i + 1])) {
      fechar();
      const cabecalho = celulas(linha);
      const corpo: Inline[][][] = [];
      i += 2;
      while (i < linhas.length && ehLinhaTabela(linhas[i])) { corpo.push(celulas(linhas[i])); i++; }
      i--;
      blocos.push({ tipo: 'tabela', cabecalho, linhas: corpo });
      continue;
    }
    const item = /^(?:([-*•])|(\d+)[.)])\s+(.*)$/.exec(linha);
    if (item) {
      fechar();
      const ordenada = item[2] !== undefined;
      const ult = blocos[blocos.length - 1];
      if (ult?.tipo === 'lista' && ult.ordenada === ordenada) ult.itens.push(parseInline(item[3]));
      else blocos.push({ tipo: 'lista', ordenada, itens: [parseInline(item[3])] });
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(linha);
    if (h) { fechar(); blocos.push({ tipo: 'titulo', nivel: h[1].length, itens: parseInline(h[2]) }); continue; }
    par.push(linha);
  }
  fechar();
  return blocos;
}
