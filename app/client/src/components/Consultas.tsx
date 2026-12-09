import type { Consulta } from '../../../shared/tipos';

/** The data behind an answer: each query as a collapsible table plus its SQL. */
export function Consultas({ consultas }: { consultas: Consulta[] }) {
  if (!consultas.length) return null;
  return (
    <div className="space-y-2">
      {consultas.map((c, i) => (
        <div key={i} className="space-y-1.5 rounded-lg border bg-background p-2.5">
          <p className="text-xs font-medium">{c.titulo || `Consulta ${i + 1}`}</p>
          {c.colunas.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer select-none py-1 text-muted-foreground">Ver tabela ({c.linhas.length} {c.linhas.length === 1 ? 'linha' : 'linhas'})</summary>
              <div className="mt-1 max-w-full overflow-x-auto">
                <table className="w-full min-w-max border-collapse text-left">
                  <thead><tr>{c.colunas.map((col, j) => <th key={j} className="border-b px-2 py-1 font-semibold">{col}</th>)}</tr></thead>
                  <tbody>{c.linhas.map((l, j) => <tr key={j} className="odd:bg-muted/40">{c.colunas.map((_, k) => <td key={k} className="whitespace-nowrap px-2 py-1">{l[k] ?? '–'}</td>)}</tr>)}</tbody>
                </table>
              </div>
            </details>
          )}
          {c.sql && (
            <details className="text-xs">
              <summary className="cursor-pointer select-none py-1 text-muted-foreground">Ver SQL</summary>
              <pre className="mt-1 max-w-full overflow-x-auto rounded bg-muted p-2 text-[11px]">{c.sql}</pre>
            </details>
          )}
        </div>
      ))}
    </div>
  );
}
