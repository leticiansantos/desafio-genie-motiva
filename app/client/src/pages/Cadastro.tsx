import { useState } from 'react';
import { Alert, AlertDescription, Button, Checkbox, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@databricks/appkit-ui/react';
import { CAMISETAS } from '../../../shared/regras';
import type { Me } from '../../../shared/tipos';
import { post } from '../api';

/** Sign-up: name, area and consent, plus the rules in three lines. */
export function Cadastro({ me, onPronto }: { me: Me; onPronto: () => void }) {
  const [nome, setNome] = useState('');
  const [area, setArea] = useState('');
  const [ok, setOk] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const pode = nome.trim().length >= 2 && area && ok && !enviando;
  const enviar = async () => {
    if (!pode) return;
    setEnviando(true); setErro('');
    try { await post('/cadastro', { nome: nome.trim(), area, consentimento: true }); onPronto(); }
    catch (e) { setErro((e as Error).message); setEnviando(false); }
  };
  return (
    <div className="mx-auto max-w-lg space-y-5 py-4">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Pergunte aos dados da {me.empresa}</h1>
        <p className="text-sm text-muted-foreground">Faça perguntas ao Genie, diga se os dados foram úteis e suba no ranking.</p>
      </div>
      <ol className="space-y-2 rounded-xl border bg-card p-4 text-sm">
        <li><b>1.</b> Cada pergunta respondida vale pontos. Perguntas com período, métrica e recorte valem mais.</li>
        <li><b>2.</b> São duas etapas: em dezembro e em janeiro. Na Etapa 2, aprofundar a conversa e voltar em outros dias também pontua.</li>
        <li><b>3.</b> Os {CAMISETAS} primeiros do ranking ganham a camiseta do desafio. <b>É obrigatório participar das duas etapas:</b> pergunte agora e volte a partir de {new Date(`${me.datas.etapa2Inicio}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}.</li>
      </ol>
      <form className="space-y-4 rounded-xl border bg-card p-4" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
        <div className="space-y-1.5">
          <Label htmlFor="nome">Seu nome</Label>
          <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} autoComplete="name" placeholder="Como quer aparecer no ranking" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="area">Sua área</Label>
          <Select value={area} onValueChange={setArea}>
            <SelectTrigger id="area" className="w-full"><SelectValue placeholder="Escolha a sua área" /></SelectTrigger>
            <SelectContent>{me.areas.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox checked={ok} onCheckedChange={(v) => setOk(v === true)} className="mt-0.5" />
          <span>Concordo que as minhas perguntas, o meu feedback e a minha pontuação sejam usados no Desafio Genie e que meu nome e área apareçam no ranking.</span>
        </label>
        {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
        <Button type="submit" className="w-full" disabled={!pode}>{enviando ? 'Entrando…' : 'Começar a perguntar'}</Button>
      </form>
    </div>
  );
}
