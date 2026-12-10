import { useCallback, useEffect, useState } from 'react';
import { Button, Skeleton } from '@databricks/appkit-ui/react';
import type { Me } from '../../shared/tipos';
import { get } from './api';
import { Cadastro } from './pages/Cadastro';
import { Perguntar } from './pages/Perguntar';
import { Ranking } from './pages/Ranking';
import { Embaixadores } from './pages/Embaixadores';
import { Placar } from './components/Placar';

type Aba = 'perguntar' | 'ranking' | 'embaixadores';

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState<Aba>('perguntar');
  const carregar = useCallback(() => {
    get<Me>('/me').then((m) => { setMe(m); setErro(''); }).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (erro && !me) return (
    <Moldura>
      <div className="mx-auto max-w-md rounded-xl border bg-card p-6 text-center">
        <p className="text-sm">{erro}</p>
        <Button className="mt-4" onClick={carregar}>Tentar de novo</Button>
      </div>
    </Moldura>
  );
  if (!me) return <Moldura><div className="mx-auto max-w-2xl space-y-3"><Skeleton className="h-24" /><Skeleton className="h-96" /></div></Moldura>;
  if (!me.participante) return <Moldura><Cadastro me={me} onPronto={carregar} /></Moldura>;

  const abas: { id: Aba; rotulo: string }[] = [
    { id: 'perguntar', rotulo: 'Perguntar' },
    { id: 'ranking', rotulo: 'Ranking e pontos' },
    ...(me.embaixador ? [{ id: 'embaixadores' as const, rotulo: 'Embaixadores' }] : []),
  ];
  return (
    <Moldura nome={me.participante.nome} abas={abas} aba={aba} setAba={setAba}>
      {aba !== 'embaixadores' && <Placar me={me} />}
      {aba === 'perguntar' && <Perguntar me={me} onPontos={carregar} />}
      {aba === 'ranking' && <Ranking me={me} />}
      {aba === 'embaixadores' && me.embaixador && <Embaixadores />}
    </Moldura>
  );
}

function Moldura({ children, nome, abas, aba, setAba }: { children: React.ReactNode; nome?: string; abas?: { id: Aba; rotulo: string }[]; aba?: Aba; setAba?: (a: Aba) => void }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <img src="/motiva/marca.png" alt="Motiva" className="h-7 w-auto" />
          <span className="text-sm font-semibold tracking-tight">Desafio Genie</span>
          {nome && <span className="ml-auto truncate text-xs text-muted-foreground">Olá, {nome.split(' ')[0]}</span>}
        </div>
        {abas && (
          <nav className="mx-auto flex max-w-6xl gap-1 px-2" aria-label="Seções">
            {abas.map((a) => (
              <button key={a.id} onClick={() => setAba?.(a.id)} aria-current={aba === a.id ? 'page' : undefined}
                className={`border-b-2 px-3 py-2 text-sm transition-colors ${aba === a.id ? 'border-[var(--brand)] font-semibold text-[var(--brand)]' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
                {a.rotulo}
              </button>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-6xl space-y-3 px-4 py-3">{children}</main>
    </div>
  );
}
