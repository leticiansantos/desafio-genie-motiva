import { Button } from '@databricks/appkit-ui/react';
import type { Sugestoes as GruposSugestoes } from '../../../shared/tipos';

export function Sugestoes({ grupos, onEscolher, desabilitado }: { grupos: GruposSugestoes; onEscolher: (t: string) => void; desabilitado?: boolean }) {
  const lista = [
    { titulo: 'Descubra seus dados', itens: grupos.seusDados },
    { titulo: 'Dados públicos da Motiva', itens: grupos.publicos },
  ].filter((g) => g.itens.length > 0);
  return (
    <div className="space-y-3">
      {lista.map((g) => (
        <div key={g.titulo} className="space-y-1.5">
          <p className="text-left text-xs font-medium text-[var(--brand-ink)]">{g.titulo}</p>
          <div className="flex flex-col gap-2">
            {g.itens.map((s) => (
              <Button key={s} variant="outline" size="sm" className="h-auto w-full max-w-full justify-start whitespace-normal py-1.5 text-left" onClick={() => onEscolher(s)} disabled={desabilitado}>{s}</Button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
