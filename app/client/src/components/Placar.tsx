import { BADGES, LIMITE_DIA } from '../../../shared/regras';
import { conquistados, nivelDe, NovoBadge } from './Badges';
import type { Me } from '../../../shared/tipos';

const dataCurta = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** Stage, points, position and today's scored questions: the only status the person needs while asking. */
export function Placar({ me }: { me: Me }) {
  const p = me.placar;
  const antesEtapa2 = me.hoje < me.datas.etapa2Inicio;
  const etapa = me.etapa === 1 ? `Etapa 1 vai até ${dataCurta(me.datas.etapa1Fim)}. Volte no dia ${dataCurta(me.datas.etapa2Inicio)} para a Etapa 2.`
    : me.etapa === 2 ? `Etapa 2 · Perguntas que decidem (até ${dataCurta(me.datas.etapa2Fim)})`
    : me.hoje < me.datas.etapa1Inicio ? `O desafio começa em ${dataCurta(me.datas.etapa1Inicio)}`
    : me.hoje < me.datas.etapa2Inicio ? `Intervalo: a Etapa 2 começa em ${dataCurta(me.datas.etapa2Inicio)}. Pode perguntar, mas não pontua.`
    : 'O desafio terminou. Obrigado por participar!';
  const ganhos = conquistados(me);
  return (
    <>
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-2 sm:flex-row sm:items-center sm:gap-3" aria-label="Seu placar">
      <p className="min-w-0 flex-1 rounded-lg bg-[var(--brand-soft)] px-3 py-1.5 text-xs font-medium text-[var(--brand-ink)]">{etapa}</p>
      <div className="grid shrink-0 grid-cols-4 gap-1.5">
        <Item rotulo="Pontos" valor={p ? String(p.total) : '0'} />
        <Item rotulo="Posição" valor={p && p.total > 0 ? `${p.posicao}º` : '—'} sub={p ? `de ${p.pessoas}` : undefined} />
        <Item rotulo="Hoje" valor={`${p?.hojeContam ?? 0}/${LIMITE_DIA}`} sub="valem pontos" dica={<>
          <span className="block font-semibold">Perguntas de hoje que valem pontos</span>
          <span className="mt-0.5 block text-white/90">Você já fez <b>{p?.hojeContam ?? 0} de {LIMITE_DIA}</b> perguntas que pontuam hoje. Cada dia, só as {LIMITE_DIA} primeiras valem pontos.</span>
          <span className="mt-1 block text-[11px] text-white/70">{(p?.hojeContam ?? 0) >= LIMITE_DIA ? 'Pode continuar perguntando: as próximas são respondidas, mas só pontuam amanhã.' : `Faltam ${LIMITE_DIA - (p?.hojeContam ?? 0)} hoje.`} Pergunta repetida não conta.</span>
        </>} />
        <Item rotulo="Badges" valor={`${ganhos.length}/${BADGES.length}`} sub={nivelDe(ganhos) || (antesEtapa2 ? 'Etapa 2 abre mais' : undefined)} destaque={ganhos.length > 0} />
      </div>
    </section>
    <NovoBadge me={me} />
    </>
  );
}

/** One number of the scoreboard; `dica` opens a balloon on hover, focus or tap explaining it. */
function Item({ rotulo, valor, sub, destaque, dica }: { rotulo: string; valor: string; sub?: string; destaque?: boolean; dica?: React.ReactNode }) {
  return (
    <div tabIndex={dica ? 0 : undefined} aria-label={dica ? `${rotulo}: ${valor}` : undefined}
      className={`group relative min-w-0 rounded-lg border px-2 py-1 outline-none sm:min-w-28 ${destaque ? 'border-[var(--brand)]' : ''} ${dica ? 'cursor-help hover:border-[var(--brand)]/50 focus-visible:ring-2 focus-visible:ring-[var(--brand)]' : ''}`}>
      {dica && (
        <span role="tooltip" className="pointer-events-none invisible absolute left-1/2 top-full z-30 mt-1.5 w-64 -translate-x-1/2 rounded-lg bg-[#1d1240] px-3 py-2 text-left text-[12px] font-normal normal-case leading-snug tracking-normal text-white opacity-0 shadow-lg transition-opacity duration-100 group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100">{dica}</span>
      )}
      <p className="truncate text-[10px] uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p className="text-xs font-semibold leading-tight tabular-nums sm:truncate sm:text-sm">{valor}{sub && <span className="ml-1 hidden text-[10px] font-normal text-muted-foreground sm:inline">{sub}</span>}</p>
    </div>
  );
}
