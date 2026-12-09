import { useCallback, useEffect, useState } from 'react';
import { Button, Skeleton } from '@databricks/appkit-ui/react';
import type { PerguntaAdmin, ResumoAdmin } from '../../../shared/tipos';
import { get, post } from '../api';

const FILTROS = [['', 'Todas'], ['nao-uteis', '👎 Não úteis'], ['uteis', '👍 Úteis'], ['sem-feedback', 'Sem feedback'], ['comentarios', '✍️ Com comentário'], ['destaques', 'Destaques']] as const;

/** Ambassadors: what people ask, whether the data helped, highlights for stage 2 and the t-shirt list. */
export function Embaixadores() {
  const [resumo, setResumo] = useState<ResumoAdmin | null>(null);
  const [lista, setLista] = useState<PerguntaAdmin[] | null>(null);
  const [filtro, setFiltro] = useState('');
  const [erro, setErro] = useState('');
  const carregar = useCallback(() => {
    Promise.all([get<ResumoAdmin>('/admin/resumo'), get<{ perguntas: PerguntaAdmin[] }>(`/admin/perguntas?filtro=${filtro}`)])
      .then(([r, l]) => { setResumo(r); setLista(l.perguntas); setErro(''); }).catch((e: Error) => setErro(e.message));
  }, [filtro]);
  useEffect(() => { carregar(); }, [carregar]);
  const marcar = async (q: PerguntaAdmin) => {
    try { await post('/admin/destaque', { messageId: q.messageId, marcar: !q.destaque }); carregar(); } catch (e) { setErro((e as Error).message); }
  };
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

  return (
    <div className="space-y-4">
      {erro && <p className="rounded-lg border border-destructive p-3 text-sm text-destructive">{erro}</p>}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {resumo ? <>
          <Num rotulo="Participantes" v={resumo.pessoas} />
          <Num rotulo="Perguntas" v={resumo.perguntas} />
          <Num rotulo="Com feedback" v={pct(resumo.comFeedback, resumo.perguntas)} />
          <Num rotulo="Dados úteis" v={pct(resumo.uteis, resumo.comFeedback)} />
        </> : [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
      </section>
      {resumo && resumo.porArea.length > 0 && (
        <section className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2">Área</th><th className="px-2 text-right">Pessoas</th><th className="px-2 text-right">Perguntas</th><th className="px-2 text-right">👍</th><th className="px-4 text-right">👎</th></tr></thead>
            <tbody className="divide-y">{resumo.porArea.map((a) => (
              <tr key={a.area}><td className="px-4 py-1.5">{a.area}</td><td className="px-2 text-right tabular-nums">{a.pessoas}</td><td className="px-2 text-right tabular-nums">{a.perguntas}</td><td className="px-2 text-right tabular-nums">{a.uteis}</td><td className="px-4 text-right tabular-nums">{a.naoUteis}</td></tr>
            ))}</tbody>
          </table>
        </section>
      )}
      <section className="rounded-xl border bg-card">
        <header className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
          <h2 className="mr-auto font-semibold">Perguntas</h2>
          {FILTROS.map(([id, rotulo]) => <Button key={id} size="sm" variant={filtro === id ? 'default' : 'outline'} className="h-7" onClick={() => setFiltro(id)}>{rotulo}</Button>)}
          <Button size="sm" variant="outline" className="h-7" asChild><a href="/api/admin/camisetas.csv">Lista das camisetas (CSV)</a></Button>
        </header>
        {!lista && <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>}
        {lista && lista.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhuma pergunta neste filtro.</p>}
        <ul className="divide-y">
          {lista?.map((q) => (
            <li key={q.messageId} className="flex items-start gap-3 px-4 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p>{q.texto}</p>
                <p className="text-[11px] text-muted-foreground">{q.nome} · {q.area} · {new Date(q.criadaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · etapa {q.etapa || '—'} · {q.criterios}/4 critérios
                  {q.util === true ? ' · 👍 útil' : q.util === false ? ' · 👎 não útil' : ''}</p>
                {q.comentario && <p className="mt-1 rounded bg-muted px-2 py-1 text-xs">“{q.comentario}”</p>}
              </div>
              <Button size="sm" variant={q.destaque ? 'default' : 'outline'} className="h-7 shrink-0" onClick={() => void marcar(q)} title="O destaque vale +50 na Etapa 2">{q.destaque ? '★ Destaque' : '☆ Destacar'}</Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

const Num = ({ rotulo, v }: { rotulo: string; v: number | string }) => (
  <div className="rounded-xl border bg-card p-3"><p className="text-[11px] uppercase tracking-wide text-muted-foreground">{rotulo}</p><p className="mt-0.5 text-xl font-semibold tabular-nums">{v}</p></div>
);
