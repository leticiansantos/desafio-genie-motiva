import { LIMITE_DIA, META_ETAPA1, PONTOS } from '../../../shared/regras';
import type { Me } from '../../../shared/tipos';

const dataCurta = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

function Regras({ me }: { me: Me }) {
  return (
    <div className="text-sm">
      <p className="text-xs font-medium text-[var(--brand-ink)]">Etapa 1 · até {dataCurta(me.datas.etapa1Fim)}</p>
      <ul className="mb-3 mt-1 space-y-1 text-[13px]">
        <li>+{PONTOS.pergunta} por pergunta respondida (até {LIMITE_DIA} por dia)</li>
        <li>+{PONTOS.criterio} por critério: período, métrica, recorte e foco</li>
        <li>+{PONTOS.feedback} por dizer se os dados foram úteis</li>
        <li>+{PONTOS.bonusMeta} ao chegar a {META_ETAPA1} perguntas</li>
      </ul>
      <p className="text-xs font-medium text-[var(--brand-ink)]">Etapa 2 · {dataCurta(me.datas.etapa2Inicio)} a {dataCurta(me.datas.etapa2Fim)}</p>
      <ul className="mt-1 space-y-1 text-[13px]">
        <li>Tudo da Etapa 1, menos o bônus de {META_ETAPA1}</li>
        <li>+{PONTOS.aprofundamento} por aprofundar na mesma conversa</li>
        <li>+{PONTOS.diaAtivo} por dia diferente em que você pergunta</li>
        <li>+{PONTOS.destaque} se a sua pergunta for destaque dos embaixadores</li>
      </ul>
      <p className="mt-3 text-[12px] leading-snug text-muted-foreground">Pergunta repetida não pontua. Só contam as respostas do Genie na sua conta.</p>
      <p className="mt-1 text-[12px] leading-snug text-muted-foreground">Empate: fica à frente quem chegou antes ao total</p>
      <p className="mt-1 text-[12px] leading-snug text-muted-foreground">Não há brinde: o reconhecimento são os badges e o ranking. Os pontos dão os níveis Bronze (100), Prata (250) e Ouro (500, com as duas etapas).</p>
    </div>
  );
}

/** Scoring rules: collapsible (closed) below lg, always open on lg. */
export function ComoGanhar({ me }: { me: Me }) {
  return (
    <>
      <details className="rounded-xl border bg-card p-4 lg:hidden">
        <summary className="cursor-pointer text-sm font-semibold">Como ganhar pontos</summary>
        <div className="mt-2"><Regras me={me} /></div>
      </details>
      <section className="hidden rounded-xl border bg-card p-4 lg:block">
        <h3 className="mb-2 text-sm font-semibold">Como ganhar pontos</h3>
        <Regras me={me} />
      </section>
    </>
  );
}
