import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Input, Skeleton } from '@databricks/appkit-ui/react';
import type { ParticipanteAdmin, PerguntaAdmin, ResumoAdmin } from '../../../shared/tipos';
import { get, post } from '../api';

const FILTROS = [['', 'Todas'], ['nao-uteis', '👎 Não úteis'], ['uteis', '👍 Úteis'], ['sem-feedback', 'Sem feedback'], ['comentarios', '✍️ Com comentário'], ['destaques', 'Destaques']] as const;
type Grupo = 'com' | 'sem';

const quando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '') : '—');
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

/**
 * Ambassadors: who opened the app (counted by the login), who asked through it and who did not, the questions of December and
 * January, and the list of questions with feedback and highlights. Long lists scroll inside their box.
 */
export function Embaixadores() {
  const [resumo, setResumo] = useState<ResumoAdmin | null>(null);
  const [lista, setLista] = useState<PerguntaAdmin[] | null>(null);
  const [filtro, setFiltro] = useState('');
  const [grupo, setGrupo] = useState<Grupo>('com');
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const carregarResumo = useCallback(() => { get<ResumoAdmin>('/admin/resumo').then((r) => { setResumo(r); setErro(''); }).catch((e: Error) => setErro(e.message)); }, []);
  const carregarLista = useCallback(() => { get<{ perguntas: PerguntaAdmin[] }>(`/admin/perguntas?filtro=${filtro}`).then((l) => setLista(l.perguntas)).catch((e: Error) => setErro(e.message)); }, [filtro]);
  useEffect(() => { carregarResumo(); }, [carregarResumo]);
  useEffect(() => { carregarLista(); }, [carregarLista]);
  const marcar = async (q: PerguntaAdmin) => {
    try { await post('/admin/destaque', { messageId: q.messageId, marcar: !q.destaque }); carregarLista(); } catch (e) { setErro((e as Error).message); }
  };
  const pessoas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (resumo?.pessoas ?? []).filter((p) => (grupo === 'com' ? p.perguntas > 0 : p.perguntas === 0) && (!termo || p.nome.toLowerCase().includes(termo) || p.email.includes(termo)));
  }, [resumo, grupo, busca]);

  return (
    <div className="space-y-4">
      {erro && <p className="rounded-lg border border-destructive p-3 text-sm text-destructive">{erro}</p>}

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Resumo">
        {resumo ? <>
          <Kpi rotulo="Usuários" v={resumo.comPergunta} nota="fizeram alguma pergunta" destaque />
          <Kpi rotulo="Únicos em dezembro" v={resumo.usuariosDez} nota="perguntaram em dezembro" destaque />
          <Kpi rotulo="Únicos em janeiro" v={resumo.usuariosJan} nota="perguntaram em janeiro" destaque />
          <Kpi rotulo="Perguntas em dezembro" v={resumo.perguntasDez} nota="Etapa 1" />
          <Kpi rotulo="Perguntas em janeiro" v={resumo.perguntasJan} nota="Etapa 2" />
          <Kpi rotulo="Dados úteis" v={pct(resumo.uteis, resumo.comFeedback)} nota={`${resumo.comFeedback} respostas avaliadas`} />
        </> : [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-24" />)}
      </section>
      {resumo && <p className="-mt-2 text-[11px] text-muted-foreground">Os quadros contam só quem fez pergunta pelo app. {resumo.usuariosApp} {resumo.usuariosApp === 1 ? 'pessoa acessou' : 'pessoas acessaram'} o app; {resumo.semPergunta} ainda sem pergunta (veja na lista abaixo).</p>}

      <section className="rounded-xl border bg-card">
        <header className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
          <h2 className="mr-auto font-semibold">Participantes</h2>
          <div className="inline-flex rounded-lg border p-0.5" role="tablist" aria-label="Grupo de participantes">
            {([['com', 'Acessaram e perguntaram', resumo?.comPergunta], ['sem', 'Acessaram e não perguntaram', resumo?.semPergunta]] as const).map(([id, rotulo, n]) => (
              <button key={id} role="tab" aria-selected={grupo === id} onClick={() => setGrupo(id)}
                className={`rounded-md px-3 py-1 text-xs ${grupo === id ? 'bg-[var(--brand)] font-semibold text-white' : 'text-muted-foreground hover:text-foreground'}`}>
                {rotulo} <span className="tabular-nums">({n ?? 0})</span>
              </button>
            ))}
          </div>
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome ou e-mail" className="h-8 w-52 text-sm" aria-label="Buscar participante" />
          <Button size="sm" variant="outline" className="h-8" asChild><a href="/api/admin/badges.csv">Pontos e badges (CSV)</a></Button>
        </header>
        {!resumo && <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-8" />)}</div>}
        {resumo && pessoas.length === 0 && <p className="p-4 text-sm text-muted-foreground">{busca ? 'Ninguém com esse nome ou e-mail neste grupo.' : grupo === 'com' ? 'Ninguém perguntou pelo app ainda.' : 'Todo mundo que acessou já fez pergunta.'}</p>}
        {resumo && pessoas.length > 0 && (
          <div className="max-h-[26rem] overflow-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="sticky top-0 z-10 bg-card text-left text-[11px] uppercase tracking-wide text-muted-foreground shadow-[0_1px_0_var(--border)]">
                <tr><th className="px-4 py-2">Pessoa</th><th className="px-2">Primeiro acesso</th><th className="px-2">Último acesso</th>
                  {grupo === 'com' && <><th className="px-2 text-right">Dez</th><th className="px-2 text-right">Jan</th><th className="px-2">Última pergunta</th><th className="px-2 text-right">Pontos</th><th className="px-4 text-right">Badges</th></>}</tr>
              </thead>
              <tbody className="divide-y">
                {pessoas.map((p) => <LinhaPessoa key={p.email} p={p} comPergunta={grupo === 'com'} />)}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-card">
        <header className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
          <h2 className="mr-auto font-semibold">Perguntas {lista ? <span className="text-sm font-normal text-muted-foreground">({lista.length}{lista.length === 300 ? '+' : ''})</span> : null}</h2>
          {FILTROS.map(([id, rotulo]) => <Button key={id} size="sm" variant={filtro === id ? 'default' : 'outline'} className="h-7" onClick={() => setFiltro(id)}>{rotulo}</Button>)}
        </header>
        {!lista && <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>}
        {lista && lista.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhuma pergunta neste filtro.</p>}
        {lista && lista.length > 0 && (
          <ul className="max-h-[32rem] divide-y overflow-y-auto">
            {lista.map((q) => (
              <li key={q.messageId} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p>{q.texto}</p>
                  <p className="text-[11px] text-muted-foreground">{q.nome} · {quando(q.criadaEm)} · etapa {q.etapa || '—'} · {q.criterios}/4 critérios
                    {q.util === true ? ' · 👍 útil' : q.util === false ? ' · 👎 não útil' : ''}</p>
                  {q.comentario && <p className="mt-1 rounded bg-muted px-2 py-1 text-xs">“{q.comentario}”</p>}
                </div>
                <BotaoDestaque q={q} onClick={() => void marcar(q)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/**
 * Highlight button with a balloon on hover/focus. The balloon is fixed to the screen: the questions list scrolls inside its
 * box, which would cut a balloon positioned inside it.
 */
function BotaoDestaque({ q, onClick }: { q: PerguntaAdmin; onClick: () => void }) {
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  // Below the button, or above it when the button is near the bottom of the screen.
  const abrir = (el: HTMLElement) => { const r = el.getBoundingClientRect(); const right = window.innerWidth - r.right; setPos(r.bottom + 140 > window.innerHeight ? { bottom: window.innerHeight - r.top + 6, right } : { top: r.bottom + 6, right }); };
  const id = `dica-${q.messageId}`;
  return (
    <span className="shrink-0" onMouseEnter={(e) => abrir(e.currentTarget)} onMouseLeave={() => setPos(null)} onFocus={(e) => abrir(e.currentTarget)} onBlur={() => setPos(null)}>
      {q.destaqueAuto
        ? <span tabIndex={0} aria-describedby={id} className="inline-flex h-7 items-center rounded-md border border-[var(--brand)]/50 bg-[var(--brand-soft)] px-2.5 text-xs font-medium text-[var(--brand-ink)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]">★ Destaque automático</span>
        : <Button size="sm" variant={q.destaque ? 'default' : 'outline'} className="h-7" onClick={onClick} aria-describedby={id}>{q.destaque ? '★ Destaque' : '☆ Destacar'}</Button>}
      <span id={id} role="tooltip" style={pos ?? undefined}
        className={`pointer-events-none fixed z-50 w-64 rounded-lg bg-[#1d1240] px-3 py-2 text-left text-[12px] leading-snug text-white shadow-lg ${pos ? '' : 'sr-only'}`}>
        <span className="block font-semibold">⭐ {q.destaqueAuto ? 'Destaque automático' : q.destaque ? 'Pergunta destacada' : 'Destacar esta pergunta'}</span>
        <span className="mt-0.5 block text-white/90">{q.destaqueAuto
          ? <>Outra pessoa fez a mesma pergunta e ela foi destacada: esta ganha o destaque também, com <b>+50 pontos</b> e o badge ⭐ Destaque.</>
          : <>Marque quando a pergunta for boa e relevante. Quem fez ganha <b>+50 pontos</b> e o badge ⭐ Destaque. Quem fizer a mesma pergunta ganha o destaque automaticamente.</>}</span>
        <span className="mt-1 block text-[11px] text-white/70">{q.destaqueAuto ? 'Para tirar, tire o destaque da pergunta original.' : q.etapa === 2 ? (q.destaque ? 'Clique de novo para tirar o destaque (e o automático das iguais).' : 'Pergunta da Etapa 2: vale os +50 pontos.') : 'Os +50 pontos e o badge valem para perguntas da Etapa 2 (a partir de 05/01).'}</span>
      </span>
    </span>
  );
}

function LinhaPessoa({ p, comPergunta }: { p: ParticipanteAdmin; comPergunta: boolean }) {
  return (
    <tr>
      <td className="px-4 py-1.5"><span className="block font-medium">{p.nome}</span><span className="block text-[11px] text-muted-foreground">{p.email}</span></td>
      <td className="px-2 text-xs tabular-nums">{quando(p.primeiroAcesso)}</td>
      <td className="px-2 text-xs tabular-nums">{quando(p.ultimoAcesso)}</td>
      {comPergunta && <>
        <td className="px-2 text-right tabular-nums">{p.perguntasDez}</td>
        <td className="px-2 text-right tabular-nums">{p.perguntasJan}</td>
        <td className="px-2 text-xs tabular-nums">{quando(p.ultimaPergunta)}</td>
        <td className="px-2 text-right font-semibold tabular-nums">{p.pontos}</td>
        <td className="px-4 text-right tabular-nums">{p.badges}</td>
      </>}
    </tr>
  );
}

const Kpi = ({ rotulo, v, nota, destaque }: { rotulo: string; v: number | string; nota?: string; destaque?: boolean }) => (
  <div className={`rounded-xl border bg-card p-3 ${destaque ? 'border-[var(--brand)]/50' : ''}`}>
    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{rotulo}</p>
    <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${destaque ? 'text-[var(--brand-ink)]' : ''}`}>{v}</p>
    {nota && <p className="text-[11px] text-muted-foreground">{nota}</p>}
  </div>
);
