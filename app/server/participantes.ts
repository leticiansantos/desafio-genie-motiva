import { diaSP } from '../shared/regras';
import type { ParticipanteAdmin, ParticipantesAdmin } from '../shared/tipos';

/** Display name from the login e-mail: "rosangela.correia@x" -> "Rosangela Correia" (no sign-up: the login is the person). */
export function nomeDoEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  const partes = local.replace(/\d+/g, ' ').split(/[._\-+\s]+/).filter((x) => x.length > 0);
  const nome = partes.map((x) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase()).join(' ');
  return nome || email;
}

export interface AcessoBruto { email: string; nome: string; criado_em: Date; ultimo_acesso: Date | null }
export interface PerguntaBruta { email: string; criada_em: Date }

/**
 * Who accessed the app, split in who asked through the app and who did not, with the questions of December and January
 * (calendar month in São Paulo time). Pure: the routes only read the tables.
 */
export function resumirParticipantes(acessos: AcessoBruto[], perguntas: PerguntaBruta[], pontos: Map<string, { total: number; badges: number }>): ParticipantesAdmin {
  const porEmail = new Map<string, { dez: number; jan: number; total: number; ultima: number }>();
  let dez = 0, jan = 0;
  for (const q of perguntas) {
    const mes = diaSP(q.criada_em).slice(5, 7);
    const c = porEmail.get(q.email) ?? { dez: 0, jan: 0, total: 0, ultima: 0 };
    c.total++; c.ultima = Math.max(c.ultima, q.criada_em.getTime());
    if (mes === '12') { c.dez++; dez++; }
    if (mes === '01') { c.jan++; jan++; }
    porEmail.set(q.email, c);
  }
  const pessoas: ParticipanteAdmin[] = acessos.map((a) => {
    const c = porEmail.get(a.email);
    const pt = pontos.get(a.email);
    return {
      email: a.email, nome: a.nome, primeiroAcesso: a.criado_em.toISOString(), ultimoAcesso: (a.ultimo_acesso ?? a.criado_em).toISOString(),
      perguntas: c?.total ?? 0, perguntasDez: c?.dez ?? 0, perguntasJan: c?.jan ?? 0, ultimaPergunta: c ? new Date(c.ultima).toISOString() : null,
      pontos: pt?.total ?? 0, badges: pt?.badges ?? 0,
    };
  }).sort((x, y) => y.perguntas - x.perguntas || Date.parse(y.ultimoAcesso) - Date.parse(x.ultimoAcesso) || x.nome.localeCompare(y.nome));
  const comPergunta = pessoas.filter((p) => p.perguntas > 0).length;
  // Unique users of a month: only people who asked at least one question in it.
  const usuariosDez = pessoas.filter((p) => p.perguntasDez > 0).length;
  const usuariosJan = pessoas.filter((p) => p.perguntasJan > 0).length;
  return { usuariosApp: pessoas.length, comPergunta, semPergunta: pessoas.length - comPergunta, usuariosDez, usuariosJan, perguntas: perguntas.length, perguntasDez: dez, perguntasJan: jan, pessoas };
}
