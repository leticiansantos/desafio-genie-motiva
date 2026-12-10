import { CAMISETAS } from '../../../shared/regras';

const diaMes = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });

export function Premio({ etapa2Inicio }: { etapa2Inicio: string }) {
  return (
    <section className="overflow-hidden rounded-xl border-2 border-[var(--brand)] bg-card">
      <img src="/motiva/premio-camiseta.jpg" alt="Camiseta do Desafio Genie" className="aspect-[16/10] w-full object-cover object-top" />
      <div className="p-3">
        <h3 className="text-base font-bold text-[var(--brand-ink)]">Camiseta para os {CAMISETAS} primeiros do ranking</h3>
        <p className="mt-1 text-sm"><b>Obrigatório participar das duas etapas.</b> Pergunte agora na Etapa 1 e <b>volte a partir de {diaMes(etapa2Inicio)}</b> para a Etapa 2: sem perguntas nas duas, não há camiseta.</p>
      </div>
    </section>
  );
}
