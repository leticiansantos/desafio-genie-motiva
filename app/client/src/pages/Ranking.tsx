import { useEffect, useState } from 'react';
import { Button, Skeleton } from '@databricks/appkit-ui/react';
import { CAMISETAS } from '../../../shared/regras';
import type { Me, MinhaPergunta, Ranking as TRanking } from '../../../shared/tipos';
import { get } from '../api';
import { ComoGanhar } from '../components/ComoGanhar';
import { Premio } from '../components/Premio';

const chegou = (iso: string) => `chegou em ${new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).replace(',', '')}`;

export function Ranking({ me }: { me: Me }) {
  const [r, setR] = useState<TRanking | null>(null);
  const [minhas, setMinhas] = useState<MinhaPergunta[] | null>(null);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let vivo = true;
    Promise.all([get<TRanking>('/ranking'), get<{ perguntas: MinhaPergunta[] }>('/minhas-perguntas')])
      .then(([a, b]) => { if (vivo) { setR(a); setMinhas(b.perguntas); setErro(''); } })
      .catch((e: Error) => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [tentativa]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <section className="rounded-xl border bg-card">
        <header className="flex items-baseline justify-between border-b px-4 py-3">
          <h2 className="font-semibold">Ranking</h2>
          <span className="text-xs text-muted-foreground">{r ? `${r.pessoas} participantes` : ''}</span>
        </header>
        {erro && <div className="p-4 text-sm">{erro} <Button size="sm" variant="outline" onClick={() => setTentativa((t) => t + 1)}>Tentar de novo</Button></div>}
        {!r && !erro && <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</div>}
        {r && r.linhas.length === 0 && <p className="p-4 text-sm text-muted-foreground">Ninguém pontuou ainda. Faça a primeira pergunta!</p>}
        {r && r.linhas.length > 0 && (
          <ol className="divide-y">
            {r.linhas.map((l, i) => (
              <li key={`${l.posicao}-${l.nome}`}>
                {i > 0 && r.linhas[i - 1].camiseta && !l.camiseta && <p className="bg-muted px-4 py-1 text-center text-[11px] text-muted-foreground">Linha da camiseta: os {CAMISETAS} primeiros, com participação obrigatória nas duas etapas</p>}
                <div className={`flex items-center gap-3 px-4 py-2 text-sm ${l.eu ? 'bg-[var(--brand-soft)] font-medium' : ''}`}>
                  <span className="w-8 tabular-nums text-muted-foreground">{l.posicao}º</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{l.nome}{l.eu ? ' (você)' : ''} <span className="text-xs text-muted-foreground">· {l.area}</span></span>
                    {l.alcancadoEm && <span className="block text-[11px] font-normal text-muted-foreground">{chegou(l.alcancadoEm)}</span>}
                  </span>
                  {l.camiseta && <span title="Camiseta" aria-label="Camiseta">👕</span>}
                  <span className="w-14 text-right font-semibold tabular-nums">{l.total}</span>
                </div>
              </li>
            ))}
          </ol>
        )}
        {r?.eu && !r.linhas.some((l) => l.eu) && <p className="border-t px-4 py-2 text-sm">Você: {r.eu.posicao}º · {r.eu.total} pontos</p>}
      </section>

      <aside className="space-y-4">
        <Premio etapa2Inicio={me.datas.etapa2Inicio} />
        <ComoGanhar me={me} />
        {me.placar && Object.keys(me.placar.detalhes).length > 0 && (
          <section className="rounded-xl border bg-card p-4 text-sm">
            <h3 className="mb-2 font-semibold">Seus pontos</h3>
            <ul className="space-y-1 text-[13px]">
              {Object.entries(me.placar.detalhes).map(([k, v]) => <li key={k} className="flex justify-between"><span>{k}</span><span className="tabular-nums">{v}</span></li>)}
            </ul>
          </section>
        )}
      </aside>

      {minhas && minhas.length > 0 && (
        <section className="rounded-xl border bg-card lg:col-span-2">
          <h2 className="border-b px-4 py-3 font-semibold">Suas perguntas</h2>
          <ul className="divide-y">
            {minhas.map((q) => (
              <li key={q.messageId} className="flex items-start gap-3 px-4 py-2 text-sm">
                <span className="min-w-0 flex-1">{q.texto}{q.destaque && <span className="ml-1.5 rounded-full bg-[var(--brand)] px-1.5 text-[10px] text-white">destaque</span>}
                  <span className="block text-[11px] text-muted-foreground">{new Date(q.criadaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}{q.util === true ? ' · 👍 útil' : q.util === false ? ' · 👎 não útil' : ' · sem feedback'}</span>
                </span>
                <span className="w-12 text-right font-semibold tabular-nums">{q.pontos.conta ? `+${q.pontos.total}` : '0'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
