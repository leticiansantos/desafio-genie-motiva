import { useEffect, useRef, useState } from 'react';
import { Alert, AlertDescription, Button, Textarea } from '@databricks/appkit-ui/react';
import { avaliarPergunta, type Criterio } from '../../../shared/qualidadePergunta';
import type { Me, PontosDaPergunta } from '../../../shared/tipos';
import { ErroApi, post } from '../api';
import type { RespostaPerguntar } from '../../../shared/tipos';
import { ComoGanhar } from '../components/ComoGanhar';
import { Premio } from '../components/Premio';
import { Sugestoes } from '../components/Sugestoes';
import { Markdown } from '../components/Markdown';
import { Consultas } from '../components/Consultas';

const NOMES: Record<Criterio, string> = { periodo: 'período', metrica: 'métrica', recorte: 'recorte', foco: 'foco' };

interface Troca { pergunta: string; resposta: RespostaPerguntar }
interface Falha { pergunta: string; msg: string }

function mensagemDeErro(e: unknown): string {
  const { status, message } = e instanceof ErroApi ? e : { status: -1, message: '' };
  if (status === 403) return message || 'Você ainda não tem acesso ao Genie One. Peça acesso ao Genie One e tente de novo.';
  if (status === 429) return message || 'Muitas perguntas em pouco tempo. Aguarde um instante e tente de novo.';
  if (status === 504) return 'O Genie One demorou para responder. Tente de novo.';
  if (status === 502 || status === 503) return 'O Genie One está indisponível no momento. Tente de novo em instantes.';
  if (status === 0) return message || 'Sem conexão. Confira a rede e tente de novo.';
  return message || 'Não foi possível consultar o Genie One. Tente de novo.';
}

/** The main screen: ask the Genie One, see the points of each answer and say whether the data were useful. */
export function Perguntar({ me, onPontos }: { me: Me; onPontos: () => void }) {
  const [trocas, setTrocas] = useState<Troca[]>([]);
  const [conversaId, setConversaId] = useState<string | undefined>();
  const [pendente, setPendente] = useState<string | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [texto, setTexto] = useState('');
  const fim = useRef<HTMLDivElement>(null);
  const geracao = useRef(0); // ignores answers that arrive after "Nova conversa"
  const ocupado = pendente !== null && !falha;

  // Only follow the conversation once there is one: on the empty screen the page stays at the top (scoreboard and stage notice).
  useEffect(() => { if (trocas.length || pendente) fim.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [trocas.length, pendente, falha]);

  const enviar = async (valor: string) => {
    const pergunta = valor.trim();
    if (pergunta.length < 3 || ocupado) return;
    const minha = geracao.current;
    setPendente(pergunta); setFalha(null); setTexto('');
    try {
      const r = await post<RespostaPerguntar>('/perguntar', { pergunta, conversaId });
      if (minha !== geracao.current) return;
      setTrocas((t) => [...t, { pergunta, resposta: r }]);
      setConversaId(r.conversaId); setPendente(null);
      onPontos();
    } catch (e) {
      if (minha !== geracao.current) return;
      setFalha({ pergunta, msg: mensagemDeErro(e) });
    }
  };

  const novaConversa = () => { geracao.current += 1; setTrocas([]); setConversaId(undefined); setPendente(null); setFalha(null); setTexto(''); };
  const av = texto.trim() ? avaliarPergunta(texto) : null;
  const vazio = trocas.length === 0 && pendente === null;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px] lg:grid-rows-[auto_1fr]">
      <section className="flex min-h-[60vh] min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1 flex-col overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)]"><img src="/brand/genie.svg" alt="" width={18} height={18} /></span>
            <span className="truncate font-medium">Genie One</span>
          </div>
          {!vazio && <Button variant="ghost" size="sm" onClick={novaConversa}>Nova conversa</Button>}
        </div>

        <div className="flex-1 space-y-4 overflow-x-hidden px-3 py-4 sm:px-4" aria-live="polite">
          {vazio && (
            <div className="space-y-3 py-6">
              <p className="text-center text-sm text-muted-foreground">Pergunte ao Genie One sobre os dados que você pode ver e sobre os dados públicos da Motiva. Comece por uma destas:</p>
              <Sugestoes grupos={me.sugestoes} onEscolher={(t) => void enviar(t)} desabilitado={ocupado} />
            </div>
          )}
          {trocas.map((t) => (
            <div key={t.resposta.messageId} className="space-y-2">
              <BolhaPessoa texto={t.pergunta} />
              <div className="max-w-full space-y-2 rounded-2xl rounded-tl-sm border bg-background p-3">
                <Markdown texto={t.resposta.resposta} />
                <Consultas consultas={t.resposta.consultas} />
              </div>
              <Resposta id={t.resposta.messageId} pontos={t.resposta.pontos} onSalvo={onPontos} />
            </div>
          ))}
          {pendente !== null && (
            <div className="space-y-2">
              <BolhaPessoa texto={pendente} />
              {!falha && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <span className="inline-flex gap-1" aria-hidden="true">
                    {[0, 150, 300].map((d) => <span key={d} className="size-1.5 animate-bounce rounded-full bg-[var(--brand)]" style={{ animationDelay: `${d}ms` }} />)}
                  </span>
                  O Genie One está consultando os seus dados…
                </p>
              )}
            </div>
          )}
          <div ref={fim} />
        </div>

        {falha && (
          <Alert variant="destructive" className="mx-3 mb-2 w-auto sm:mx-4">
            <AlertDescription className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 break-words">{falha.msg}</span>
              <Button size="sm" variant="outline" className="h-8" onClick={() => void enviar(falha.pergunta)}>Tentar de novo</Button>
            </AlertDescription>
          </Alert>
        )}

        <div className="border-t px-3 py-3 sm:px-4">
          {av?.aplicavel && (
            <p className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              Qualidade da pergunta:
              {(Object.keys(NOMES) as Criterio[]).map((c) => (
                <span key={c} className={`rounded-full border px-2 py-0.5 ${av.criterios[c] ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-ink)]' : ''}`}>{av.criterios[c] ? '✓ ' : ''}{NOMES[c]}</span>
              ))}
              <span>· +2 pontos por critério</span>
            </p>
          )}
          <div className="flex items-end gap-2">
            <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} disabled={ocupado} aria-label="Sua pergunta" maxLength={2000}
              placeholder="Ex.: Qual foi o EBITDA ajustado de Rodovias por trimestre em 2026?" className="max-h-32 min-h-10 min-w-0 resize-none"
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar(texto); } }} />
            <Button className="shrink-0" onClick={() => void enviar(texto)} disabled={ocupado || texto.trim().length < 3}>Enviar</Button>
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">O Genie One responde com o seu login: você só vê os dados a que já tem acesso.</p>
        </div>
      </section>

      <div className="order-first lg:order-none lg:col-start-2 lg:row-start-1"><ComoGanhar me={me} /></div>
      <div className="lg:col-start-2 lg:row-start-2"><Premio etapa2Inicio={me.datas.etapa2Inicio} /></div>
    </div>
  );
}

function BolhaPessoa({ texto }: { texto: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-[var(--brand)] px-3 py-2 text-sm text-white">{texto}</p>
    </div>
  );
}

/** Points of the answer and the "were the data useful?" feedback. */
function Resposta({ id, pontos: pontosIniciais, onSalvo }: { id: string; pontos: PontosDaPergunta | null; onSalvo: () => void }) {
  const [util, setUtil] = useState<boolean | null>(null);
  const [comentario, setComentario] = useState('');
  const [escrevendo, setEscrevendo] = useState(false);
  const [comentarioSalvo, setComentarioSalvo] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const pontos = pontosIniciais;
  const salvar = async (u: boolean | null, c = comentario) => {
    if (u !== null) setUtil(u);
    setEnviando(true); setErro('');
    try {
      await post('/feedback', { messageId: id, ...(u !== null ? { util: u } : {}), comentario: c.trim() || undefined });
      setSalvo(true); if (c.trim()) setComentarioSalvo(true); onSalvo();
    }
    catch (e) { setErro((e as Error).message); setSalvo(false); }
    finally { setEnviando(false); }
  };
  return (
    <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
      <SeloPontos p={pontos} feedbackDado={salvo} />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Os dados foram úteis?</span>
        <Button size="sm" variant={util === true ? 'default' : 'outline'} className="h-8" onClick={() => void salvar(true)} disabled={enviando} aria-pressed={util === true}>👍 Sim</Button>
        <Button size="sm" variant={util === false ? 'default' : 'outline'} className="h-8" onClick={() => void salvar(false)} disabled={enviando} aria-pressed={util === false}>👎 Não</Button>
        <Button size="sm" variant={escrevendo ? 'default' : 'outline'} className="h-8" onClick={() => setEscrevendo((v) => !v)} aria-expanded={escrevendo}>✍️ Escrever feedback</Button>
        {salvo && <span className="text-xs text-muted-foreground">Obrigado!</span>}
      </div>
      {(escrevendo || util !== null) && (
        <div className="flex items-end gap-2">
          <Textarea value={comentario} onChange={(e) => setComentario(e.target.value)} rows={2} maxLength={500} className="min-h-16 resize-y text-sm"
            placeholder={util === true ? 'O que ajudou?' : util === false ? 'O que faltou nos dados?' : 'Escreva o seu feedback sobre a resposta e os dados'} aria-label="Feedback escrito sobre a resposta" />
          <Button size="sm" variant="outline" onClick={() => void salvar(util, comentario)} disabled={enviando || !comentario.trim()}>{comentarioSalvo ? 'Atualizar' : 'Enviar'}</Button>
        </div>
      )}
      {erro && <p className="text-xs text-destructive">{erro}</p>}
    </div>
  );
}

function SeloPontos({ p, feedbackDado }: { p: PontosDaPergunta | null; feedbackDado: boolean }) {
  if (!p) return null;
  if (!p.conta) {
    const motivo = p.motivo === 'repetida' ? 'Pergunta repetida: não pontua de novo.' : p.motivo === 'limite' ? 'Você já fez as 5 perguntas que valem pontos hoje. Pode continuar perguntando.' : 'Fora das datas das etapas: esta pergunta não pontua.';
    return <p className="text-xs text-muted-foreground">{motivo}</p>;
  }
  const extra = !p.feedback && feedbackDado ? 2 : 0;
  const partes = [`${p.base} da pergunta`, p.qualidade ? `${p.qualidade} de qualidade` : '', p.feedback || extra ? '2 do feedback' : '', p.aprofundamento ? `${p.aprofundamento} de aprofundamento` : '', p.destaque ? `${p.destaque} de destaque` : ''].filter(Boolean);
  return (
    <p className="text-sm">
      <span className="mr-1.5 inline-flex rounded-full bg-[var(--brand)] px-2 py-0.5 text-xs font-semibold text-white">+{p.total + extra} pontos</span>
      <span className="text-xs text-muted-foreground">{partes.join(' · ')}{!p.feedback && !feedbackDado ? ' · responda abaixo e ganhe +2' : ''}</span>
    </p>
  );
}
