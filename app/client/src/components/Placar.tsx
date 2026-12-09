import { CAMISETAS, LIMITE_DIA } from '../../../shared/regras';
import type { Me } from '../../../shared/tipos';

const dataCurta = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** Stage, points, position and today's scored questions: the only status the person needs while asking. */
export function Placar({ me }: { me: Me }) {
  const p = me.placar;
  const antesEtapa2 = me.hoje < me.datas.etapa2Inicio;
  const etapa = me.etapa === 1 ? `Etapa 1 · Primeiras perguntas (até ${dataCurta(me.datas.etapa1Fim)}). Volte a partir de ${dataCurta(me.datas.etapa2Inicio)} para a Etapa 2: as duas são obrigatórias para a camiseta.`
    : me.etapa === 2 ? `Etapa 2 · Perguntas que decidem (até ${dataCurta(me.datas.etapa2Fim)})`
    : me.hoje < me.datas.etapa1Inicio ? `O desafio começa em ${dataCurta(me.datas.etapa1Inicio)}`
    : me.hoje < me.datas.etapa2Inicio ? `Intervalo: a Etapa 2 começa em ${dataCurta(me.datas.etapa2Inicio)}. Pode perguntar, mas não pontua.`
    : 'O desafio terminou. Obrigado por participar!';
  return (
    <section className="grid grid-cols-4 gap-1.5 sm:gap-2" aria-label="Seu placar">
      <div className="col-span-4 rounded-xl border bg-[var(--brand-soft)] px-3 py-2">
        <p className="text-xs font-medium text-[var(--brand-ink)]">{etapa}</p>
      </div>
      <Item rotulo="Pontos" valor={p ? String(p.total) : '0'} />
      <Item rotulo="Posição" valor={p && p.total > 0 ? `${p.posicao}º` : '—'} sub={p ? `de ${p.pessoas}` : undefined} />
      <Item rotulo="Hoje" valor={`${p?.hojeContam ?? 0}/${LIMITE_DIA}`} sub="valem pontos" />
      <Item rotulo="Camiseta" valor={p?.camiseta ? (antesEtapa2 ? '👕 No caminho' : '👕 Sim') : 'Ainda não'} sub={p?.camiseta && antesEtapa2 ? 'falta a Etapa 2' : p?.camiseta ? `no top ${CAMISETAS}` : `top ${CAMISETAS} ganha`} destaque={p?.camiseta} />
    </section>
  );
}

function Item({ rotulo, valor, sub, destaque }: { rotulo: string; valor: string; sub?: string; destaque?: boolean }) {
  return (
    <div className={`min-w-0 rounded-xl border bg-card px-2 py-2 sm:p-3 ${destaque ? 'border-[var(--brand)]' : ''}`}>
      <p className="truncate text-[10px] uppercase tracking-wide text-muted-foreground sm:text-[11px]">{rotulo}</p>
      <p className="mt-0.5 truncate text-base font-semibold tabular-nums sm:text-xl">{valor}</p>
      {sub && <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">{sub}</p>}
    </div>
  );
}
