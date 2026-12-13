import { useEffect, useRef, useState } from 'react';
import { BADGES, type Badge, type BadgeId } from '../../../shared/regras';
import type { Me } from '../../../shared/tipos';

const diaMes = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
const GRUPOS: { id: Badge['grupo']; titulo: string }[] = [
  { id: 'perguntas', titulo: 'Perguntas' },
  { id: 'etapa2', titulo: 'Etapa 2' },
  { id: 'nivel', titulo: 'Níveis' },
];

export const conquistados = (me: Me): BadgeId[] => (me.placar ? BADGES.filter((b) => me.placar!.badges[b.id].conquistado).map((b) => b.id) : []);
export const nivelDe = (ids: BadgeId[]) => (ids.includes('ouro') ? '🥇 Ouro' : ids.includes('prata') ? '🥈 Prata' : ids.includes('bronze') ? '🥉 Bronze' : '');

/**
 * The person's badges: the only reward of the challenge. Earned ones in color; the others in gray with the progress. The
 * stage 2 ones say when they open, so the person knows she has to come back in January.
 */
export function MeusBadges({ me, compacto = false }: { me: Me; compacto?: boolean }) {
  const ganhos = new Set(conquistados(me));
  const antesEtapa2 = me.hoje < me.datas.etapa2Inicio;
  if (compacto) return (
    <section className="rounded-xl border bg-card p-4">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">Seus badges</h3>
        <span className="text-xs text-muted-foreground tabular-nums">{ganhos.size} de {BADGES.length}</span>
      </div>
      <ul className="grid grid-cols-4 gap-1.5">
        {BADGES.map((b, i) => {
          const ok = ganhos.has(b.id);
          const p = me.placar?.badges[b.id];
          const fechado = b.grupo === 'etapa2' && b.id !== 'duasEtapas' && antesEtapa2;
          // The balloon opens toward the inside of the card: left on the first column, right on the last.
          const lado = i % 4 === 0 ? 'left-0' : i % 4 === 3 ? 'right-0' : 'left-1/2 -translate-x-1/2';
          const situacao = ok ? 'Conquistado ✓' : fechado ? `Abre em ${diaMes(me.datas.etapa2Inicio)}` : `Progresso: ${p?.atual ?? 0} de ${b.meta}`;
          return (
            <li key={b.id} tabIndex={0} aria-label={`${b.nome}. ${b.como}. ${situacao}`}
              className={`group relative flex cursor-help flex-col items-center rounded-lg border px-1 py-1.5 text-center outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${ok ? 'border-[var(--brand)]/40 bg-[var(--brand-soft)]/50' : 'hover:border-[var(--brand)]/40'}`}>
              <span className={`text-xl leading-none ${ok ? '' : 'opacity-30 grayscale'}`} aria-hidden>{b.emoji}</span>
              <span className="mt-1 w-full truncate text-[10px] leading-tight">{b.curto}</span>
              <span className="text-[10px] leading-tight tabular-nums text-muted-foreground">{ok ? '✓' : fechado ? 'jan' : `${p?.atual ?? 0}/${b.meta}`}</span>
              <span role="tooltip" className={`pointer-events-none invisible absolute bottom-full z-20 mb-1.5 w-52 rounded-lg bg-[#1d1240] px-3 py-2 text-left text-[12px] leading-snug text-white opacity-0 shadow-lg transition-opacity duration-100 group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100 ${lado}`}>
                <span className="block font-semibold">{b.emoji} {b.nome}</span>
                <span className="mt-0.5 block text-white/90">{b.como}</span>
                <span className={`mt-1 block text-[11px] ${ok ? 'text-emerald-300' : 'text-white/70'}`}>{situacao}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{antesEtapa2 ? `Passe o mouse num badge para ver como ganhar. Os da Etapa 2 e o Ouro abrem em ${diaMes(me.datas.etapa2Inicio)}.` : 'Passe o mouse num badge para ver como ganhar.'}</p>
    </section>
  );
  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">Seus badges</h3>
        <span className="text-xs text-muted-foreground tabular-nums">{ganhos.size} de {BADGES.length}</span>
      </div>
      <div className="space-y-3">
        {GRUPOS.map((g) => (
          <div key={g.id}>
            <p className="mb-1 text-[11px] font-medium text-[var(--brand-ink)]">{g.titulo}{g.id === 'etapa2' && antesEtapa2 ? ` · abre em ${diaMes(me.datas.etapa2Inicio)}` : ''}</p>
            <ul className="grid grid-cols-1 gap-1">
              {BADGES.filter((b) => b.grupo === g.id).map((b) => {
                const p = me.placar?.badges[b.id];
                const ok = ganhos.has(b.id);
                return (
                  <li key={b.id} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${ok ? 'border-[var(--brand)]/40 bg-[var(--brand-soft)]/50' : ''}`} title={b.como}>
                    <span className={`text-lg leading-none ${ok ? '' : 'opacity-35 grayscale'}`} aria-hidden>{b.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[13px] ${ok ? 'font-semibold' : ''}`}>{b.nome}</span>
                      <span className="block text-[11px] leading-snug text-muted-foreground">{b.como}</span>
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{ok ? '✓' : p ? `${p.atual}/${p.meta}` : `0/${b.meta}`}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-snug text-muted-foreground">Os badges ficam no seu perfil e aparecem no ranking. {antesEtapa2 ? `Os da Etapa 2 e o nível Ouro só saem se você voltar a partir de ${diaMes(me.datas.etapa2Inicio)}.` : ''}</p>
    </section>
  );
}

/** A short notice when the person earns a badge (compares with the badges seen before, kept in this session only). */
export function NovoBadge({ me }: { me: Me }) {
  const antes = useRef<Set<BadgeId> | null>(null);
  const [novos, setNovos] = useState<Badge[]>([]);
  useEffect(() => {
    const agora = conquistados(me);
    if (antes.current) {
      const n = BADGES.filter((b) => agora.includes(b.id) && !antes.current!.has(b.id));
      if (n.length) setNovos(n);
    }
    antes.current = new Set(agora);
  }, [me]);
  // Its own timer: a later reload of the scoreboard (feedback, new question) must not keep the notice on screen.
  useEffect(() => {
    if (!novos.length) return undefined;
    const t = setTimeout(() => setNovos([]), 9000);
    return () => clearTimeout(t);
  }, [novos]);
  if (!novos.length) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)] px-3 py-2 text-sm text-[var(--brand-ink)]">
      <span className="font-semibold">Novo badge!</span>
      {novos.map((b) => <span key={b.id}>{b.emoji} {b.nome}</span>)}
    </div>
  );
}
