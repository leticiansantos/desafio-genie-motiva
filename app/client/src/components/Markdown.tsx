import type { Inline } from './markdownParse';
import { parseMarkdown } from './markdownParse';

function Trecho({ itens }: { itens: Inline[] }) {
  return <>{itens.map((i, k) => i.tipo === 'negrito' ? <strong key={k}>{i.texto}</strong>
    : i.tipo === 'codigo' ? <code key={k} className="rounded bg-muted px-1 py-0.5 text-[0.85em]">{i.texto}</code>
    : i.tipo === 'link' ? <a key={k} href={i.url} target="_blank" rel="noopener noreferrer" className="break-all text-[var(--brand)] underline underline-offset-2"><Trecho itens={i.itens} /></a>
    : <span key={k}>{i.texto}</span>)}</>;
}

/** Renders the Genie answer. Plain React nodes only: no HTML is ever injected. */
export function Markdown({ texto }: { texto: string }) {
  return (
    <div className="space-y-2 break-words text-sm leading-relaxed">
      {parseMarkdown(texto).map((b, k) => {
        if (b.tipo === 'titulo') return <p key={k} className={`font-semibold ${b.nivel <= 2 ? 'pt-1 text-[15px]' : ''}`}><Trecho itens={b.itens} /></p>;
        if (b.tipo === 'paragrafo') return <p key={k}><Trecho itens={b.itens} /></p>;
        if (b.tipo === 'tabela') return (
          <div key={k} className="max-w-full overflow-x-auto rounded-lg border">
            <table className="min-w-max border-collapse text-xs">
              <thead className="bg-muted"><tr>{b.cabecalho.map((c, j) => <th key={j} className="whitespace-nowrap px-2.5 py-1.5 text-left font-semibold"><Trecho itens={c} /></th>)}</tr></thead>
              <tbody>{b.linhas.map((l, j) => <tr key={j} className="border-t">{l.map((c, n) => <td key={n} className="px-2.5 py-1.5 align-top tabular-nums"><Trecho itens={c} /></td>)}</tr>)}</tbody>
            </table>
          </div>
        );
        return b.ordenada
          ? <ol key={k} className="list-decimal space-y-1 pl-5">{b.itens.map((i, j) => <li key={j}><Trecho itens={i} /></li>)}</ol>
          : <ul key={k} className="list-disc space-y-1 pl-5">{b.itens.map((i, j) => <li key={j}><Trecho itens={i} /></li>)}</ul>;
      })}
    </div>
  );
}
