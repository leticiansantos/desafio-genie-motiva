import { useEffect, useRef, useState } from 'react';
import { Button, Textarea } from '@databricks/appkit-ui/react';
import { avaliarPergunta, type Criterio } from '../../../shared/qualidadePergunta';
import type { Me, PontosDaPergunta, RespostaPerguntar } from '../../../shared/tipos';
import { ErroApi, get, post } from '../api';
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

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * The main screen, built around the conversation: the thread fills the height of the screen with the input always at the
 * bottom; each answer carries its points and a one-line feedback; while Genie One works its steps show live; after the last
 * answer, up to 3 follow-up questions on the same subject.
 */
export function Perguntar({ me, onPontos }: { me: Me; onPontos: () => void }) {
  const [trocas, setTrocas] = useState<Troca[]>([]);
  const [conversaId, setConversaId] = useState<string | undefined>();
  const [pendente, setPendente] = useState<string | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [texto, setTexto] = useState('');
  const fim = useRef<HTMLDivElement>(null);
  const geracao = useRef(0); // ignores answers that arrive after "Nova conversa"
  const ocupado = pendente !== null && !falha;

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
  const ultima = trocas[trocas.length - 1];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <section className="flex min-w-0 flex-col rounded-xl border bg-card lg:h-[calc(100dvh-12.5rem)] lg:min-h-[32rem]">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)]"><img src="/brand/genie.svg" alt="" width={18} height={18} /></span>
            <span className="truncate font-medium">Genie One</span>
            {trocas.length > 0 && <span className="hidden text-xs text-muted-foreground sm:inline">· {trocas.length} {trocas.length === 1 ? 'pergunta' : 'perguntas'} nesta conversa</span>}
          </div>
          {!vazio && <Button variant="ghost" size="sm" onClick={novaConversa} disabled={ocupado}>Nova conversa</Button>}
        </div>

        <div className="min-h-[50vh] flex-1 overflow-y-auto overflow-x-hidden lg:min-h-0" aria-live="polite">
          <div className="mx-auto max-w-3xl space-y-5 px-3 py-4 sm:px-5">
            {vazio && (
              <div className="space-y-3 py-4">
                <p className="text-center text-sm text-muted-foreground">Pergunte ao Genie One sobre os dados que você pode ver e sobre os dados públicos da Motiva. Comece por uma destas:</p>
                <Sugestoes grupos={me.sugestoes} onEscolher={(t) => void enviar(t)} desabilitado={ocupado} />
              </div>
            )}
            {trocas.map((t) => (
              <div key={t.resposta.messageId} className="space-y-2">
                <BolhaPessoa texto={t.pergunta} />
                <div className="rounded-2xl rounded-tl-sm border bg-background">
                  <div className="space-y-2 p-3 sm:p-4">
                    <Markdown texto={t.resposta.resposta} />
                    <Consultas consultas={t.resposta.consultas} />
                  </div>
                  <Avaliacao id={t.resposta.messageId} pontos={t.resposta.pontos} onSalvo={onPontos} />
                </div>
              </div>
            ))}
            {pendente !== null && (
              <div className="space-y-2">
                <BolhaPessoa texto={pendente} />
                {falha ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                    <span className="min-w-0 flex-1 break-words">{falha.msg}</span>
                    <Button size="sm" variant="outline" className="h-7" onClick={() => void enviar(falha.pergunta)}>Tentar de novo</Button>
                  </div>
                ) : <Processando />}
              </div>
            )}
            {!pendente && ultima && (
              <Continuacao key={ultima.resposta.messageId} messageId={ultima.resposta.messageId} resposta={ultima.resposta.resposta}
                evitar={trocas.map((t) => t.pergunta)} onPerguntar={(q) => void enviar(q)} onPronto={() => fim.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })} />
            )}
            <div ref={fim} />
          </div>
        </div>

        <div className="sticky bottom-0 rounded-b-xl border-t bg-card px-3 py-2.5 sm:px-4">
          <div className="mx-auto max-w-3xl">
            {av?.aplicavel && (
              <p className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                Qualidade:
                {(Object.keys(NOMES) as Criterio[]).map((c) => (
                  <span key={c} className={`rounded-full border px-2 py-0.5 ${av.criterios[c] ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-ink)]' : ''}`}>{av.criterios[c] ? '✓ ' : ''}{NOMES[c]}</span>
                ))}
                <span>· +2 por critério</span>
              </p>
            )}
            <div className="flex items-end gap-2">
              <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} disabled={ocupado} aria-label="Sua pergunta" maxLength={2000}
                placeholder={trocas.length ? 'Continue a conversa ou faça outra pergunta…' : 'Ex.: Qual foi o EBITDA ajustado de Rodovias por trimestre em 2026?'} className="max-h-32 min-h-10 min-w-0 resize-none"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar(texto); } }} />
              <Button className="shrink-0" onClick={() => void enviar(texto)} disabled={ocupado || texto.trim().length < 3}>Enviar</Button>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">O Genie One responde com o seu login: você só vê os dados a que já tem acesso.</p>
          </div>
        </div>
      </section>

      <aside className="space-y-4 lg:sticky lg:top-28">
        <ComoGanhar me={me} />
        <Premio etapa2Inicio={me.datas.etapa2Inicio} />
      </aside>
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

/** While Genie One works: the elapsed time and the steps it reports (polled from /progresso). */
function Processando() {
  const [passos, setPassos] = useState<string[]>([]);
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    let vivo = true;
    const inicio = Date.now();
    const relogio = setInterval(() => setSegundos(Math.round((Date.now() - inicio) / 1000)), 1000);
    const ler = () => { void get<{ passos: string[] }>('/progresso').then((r) => { if (vivo && r.passos.length) setPassos(r.passos); }).catch(() => {}); };
    const t = setInterval(ler, 1500);
    return () => { vivo = false; clearInterval(relogio); clearInterval(t); };
  }, []);
  return (
    <div className="rounded-2xl rounded-tl-sm border bg-background p-3 text-sm" role="status">
      <p className="flex items-center gap-2 text-muted-foreground">
        <span className="inline-flex gap-1" aria-hidden="true">
          {[0, 150, 300].map((d) => <span key={d} className="size-1.5 animate-bounce rounded-full bg-[var(--brand)]" style={{ animationDelay: `${d}ms` }} />)}
        </span>
        <span className="font-medium text-foreground">O Genie One está consultando os seus dados</span>
        <span className="tabular-nums">· {segundos} s</span>
      </p>
      {passos.length > 0 && (
        <ol className="mt-2 space-y-1 border-l-2 border-[var(--brand-soft)] pl-3 text-xs text-muted-foreground">
          {passos.map((p, i) => (
            <li key={`${i}-${p}`} className={i === passos.length - 1 ? 'font-medium text-foreground' : ''}>
              <span className="mr-1">{i === passos.length - 1 ? '…' : '✓'}</span>{p}
            </li>
          ))}
        </ol>
      )}
      {segundos > 30 && <p className="mt-2 text-xs text-muted-foreground">Perguntas com mais dados levam até um minuto.</p>}
    </div>
  );
}

/** Up to 3 follow-up questions on the same subject, under the last answer (best effort: nothing shows on failure). */
function Continuacao({ messageId, resposta, evitar, onPerguntar, onPronto }: { messageId: string; resposta: string; evitar: string[]; onPerguntar: (q: string) => void; onPronto: () => void }) {
  const [lista, setLista] = useState<string[] | null>(null);
  // The chips arrive after the answer: follow them down so they are never hidden under the input.
  useEffect(() => { if (lista?.length) onPronto(); }, [lista]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let vivo = true;
    post<{ sugestoes: string[] }>('/sugestoes', { messageId, resposta: resposta.slice(0, 3000) })
      .then((r) => { if (vivo) setLista(r.sugestoes ?? []); }).catch(() => { if (vivo) setLista([]); });
    return () => { vivo = false; };
  }, [messageId, resposta]);
  if (lista === null) return (
    <div className="flex flex-wrap gap-1.5" aria-hidden>{[44, 56, 36].map((w) => <span key={w} className="h-7 animate-pulse rounded-full bg-muted" style={{ width: `${w * 4}px` }} />)}</div>
  );
  const vistas = new Set(evitar.map(norm));
  const itens = lista.filter((q) => !vistas.has(norm(q))).slice(0, 3);
  if (!itens.length) return null;
  return (
    <div className="space-y-1.5" aria-label="Continue a conversa">
      <p className="text-[11px] text-muted-foreground">↳ Continue a conversa</p>
      <div className="flex flex-wrap gap-1.5">{itens.map((q) => (
        <button key={q} type="button" onClick={() => onPerguntar(q)}
          className="rounded-full border border-[var(--brand)]/30 bg-[var(--brand-soft)]/40 px-3 py-1.5 text-left text-[13px] leading-snug text-foreground transition-colors hover:border-[var(--brand)]/70 hover:bg-[var(--brand-soft)]">{q}</button>
      ))}</div>
    </div>
  );
}

/** Footer of an answer, in one line: the points and "were the data useful?"; the written feedback opens only on demand. */
function Avaliacao({ id, pontos, onSalvo }: { id: string; pontos: PontosDaPergunta | null; onSalvo: () => void }) {
  const [util, setUtil] = useState<boolean | null>(null);
  const [comentario, setComentario] = useState('');
  const [escrevendo, setEscrevendo] = useState(false);
  const [comentarioSalvo, setComentarioSalvo] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const salvar = async (u: boolean | null, c = '') => {
    if (u !== null) setUtil(u);
    setEnviando(true); setErro('');
    try {
      await post('/feedback', { messageId: id, ...(u !== null ? { util: u } : {}), comentario: c.trim() || undefined });
      setSalvo(true); if (c.trim()) { setComentarioSalvo(true); setEscrevendo(false); } onSalvo();
    }
    catch (e) { setErro((e as Error).message); setSalvo(false); }
    finally { setEnviando(false); }
  };
  const icone = (ativo: boolean) => `inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs transition-colors disabled:opacity-60 ${ativo ? 'border-[var(--brand)] bg-[var(--brand)] text-white' : 'bg-card hover:border-[var(--brand)]/60'}`;
  return (
    <div className="space-y-2 border-t bg-muted/30 px-3 py-2 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <SeloPontos p={pontos} feedbackDado={salvo} />
        <div className="ml-auto flex items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Os dados foram úteis?</span>
          <button type="button" className={icone(util === true)} onClick={() => void salvar(true)} disabled={enviando} aria-pressed={util === true}>👍 Sim</button>
          <button type="button" className={icone(util === false)} onClick={() => void salvar(false)} disabled={enviando} aria-pressed={util === false}>👎 Não</button>
          <button type="button" className={icone(escrevendo)} onClick={() => setEscrevendo((v) => !v)} aria-expanded={escrevendo} title="Escrever feedback">✍️ {comentarioSalvo ? 'Editar' : 'Comentar'}</button>
        </div>
      </div>
      {salvo && !escrevendo && !comentarioSalvo && <p className="text-[11px] text-muted-foreground">Obrigado! Se quiser, conte {util === false ? 'o que faltou' : 'o que ajudou'} em ✍️ Comentar.</p>}
      {escrevendo && (
        <div className="flex items-end gap-2">
          <Textarea value={comentario} onChange={(e) => setComentario(e.target.value)} rows={2} maxLength={500} className="min-h-14 resize-y bg-card text-sm" autoFocus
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
    const motivo = p.motivo === 'repetida' ? 'Pergunta repetida: não pontua de novo.' : p.motivo === 'limite' ? 'Você já fez as 5 perguntas que valem pontos hoje.' : 'Fora das datas das etapas: não pontua.';
    return <p className="text-xs text-muted-foreground">{motivo}</p>;
  }
  const extra = !p.feedback && feedbackDado ? 2 : 0;
  const partes = [`${p.base} da pergunta`, p.qualidade ? `${p.qualidade} de qualidade` : '', p.feedback || extra ? '2 do feedback' : '', p.aprofundamento ? `${p.aprofundamento} de aprofundamento` : '', p.destaque ? `${p.destaque} de destaque` : ''].filter(Boolean);
  return (
    <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
      <span className="inline-flex rounded-full bg-[var(--brand)] px-2 py-0.5 font-semibold text-white">+{p.total + extra} pontos</span>
      <span className="text-muted-foreground">{partes.join(' · ')}{!p.feedback && !feedbackDado ? ' · avalie e ganhe +2' : ''}</span>
    </p>
  );
}
