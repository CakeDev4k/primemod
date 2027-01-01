// Mantém um comentário só em cada pull request, dizendo de quem é a vez e o que fazer. Não há comando para decorar.
//
// Roda com permissão de escrever no pedido. Por isso só executa código do ramo principal: do pull request ele lê os
// arquivos do mod como texto, e nada que venha de lá é rodado, nem vai cru para o comentário.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { conferir, separar } from '../conferir.mjs';
import { PASTA } from '../catalogo.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MARCA = '<!-- primemod-vez -->';
export const ETIQUETAS = { autor: 'vez: autor', robo: 'vez: robô', revisor: 'vez: revisor', pronto: 'aprovado' };
const COR = { autor: 'D93F0B', robo: 'C5DEF5', revisor: '0E8A16', pronto: '5319E7' };
// Mudar isto muda o próprio teste: o verde do robô deixa de provar alguma coisa. O CLAUDE.md e parecidos dão ordens à IA de quem revisa.
const REGRAS = /^(\.github\/|\.claude\/|testes\/|(CLAUDE|AGENTS)(\.local)?\.md$|(conferir|catalogo|novo-mod)\.mjs$|(testar|build)\.ps1$)/;

// Texto que veio do pedido: sem menção, link, HTML nem formatação.
export const limpo = (t) => String(t).replace(/[\r\n]+/g, ' ').replace(/[<>`[\]*_|\\]/g, '').replace(/@/g, '(a)').replace(/:\/\//g, ': ').slice(0, 300);

// robo: 'rodando', 'certo' ou 'falhou'. revisao: a última de quem pode revisar, { estado, desta }; desta: é sobre o último commit.
export function decidir({ rascunho, robo, conferidos = [], revisao = null }) {
  if (rascunho) return 'autor';
  if (conferidos.some((c) => c.erro.length)) return 'autor';
  if (robo === 'falhou') return 'autor';
  if (revisao && revisao.desta && revisao.estado === 'CHANGES_REQUESTED') return 'autor';
  if (robo === 'rodando') return 'robo';
  if (revisao && revisao.desta && revisao.estado === 'APPROVED') return 'pronto';
  return 'revisor';
}
export function comentario(e) {
  const vez = decidir(e), erros = e.conferidos.filter((c) => c.erro.length), s = [MARCA];
  const lista = (cs, campo) => cs.flatMap((c) => c[campo].slice(0, 20).map((t) => `- ${limpo(c.id)}: ${limpo(t)}`).concat(c[campo].length > 20 ? [`- … e mais ${c[campo].length - 20}`] : []));
  if (vez === 'autor') {
    s.push('### Sua vez', '');
    if (e.rascunho) s.push('O pedido está como rascunho. Quando estiver pronto, clique em **Ready for review**.');
    else if (erros.length) s.push('Corrija isto e mande outro commit. A conferência roda de novo sozinha:', '', ...lista(erros, 'erro'));
    else if (e.robo === 'falhou') s.push(`O mod não montou, ou um teste falhou. [Veja o que aconteceu](${e.link}), corrija e mande outro commit.`);
    else s.push('Quem revisou pediu mudanças. Mande outro commit, e o pedido volta para a fila. Se não concorda com algo, explique ali mesmo.');
  } else if (vez === 'robo') s.push('### Vez do robô', '', 'Montando e testando. Leva alguns minutos, e você não precisa fazer nada.', '', 'Na primeira contribuição, alguém do projeto precisa liberar o robô antes.');
  else if (vez === 'revisor') s.push('### Vez de quem revisa', '', 'O robô aprovou. Agora uma pessoa lê o código e testa no Premiere. Você não precisa fazer nada.');
  else s.push('### Aprovado', '', 'O mod entra na próxima versão, com o seu nome. Obrigado!');
  const olhar = lista(e.conferidos, 'olhar');
  if (olhar.length) s.push('', '<details><summary>O que quem revisa vai olhar com calma</summary>', '', ...olhar, '', 'Aparecer aqui não reprova. Explique no pedido por que o mod precisa disso.', '', '</details>');
  const regras = e.fora.filter((f) => REGRAS.test(f)), outros = e.fora.filter((f) => !REGRAS.test(f));
  if (regras.length) s.push('', '**Atenção, quem revisa:** este pedido muda as regras ou os testes do projeto, então o robô sozinho não prova nada aqui:', '', ...regras.slice(0, 10).map((f) => '- ' + limpo(f)));
  if (outros.length && e.conferidos.length) s.push('', 'Também muda arquivos fora da pasta do mod. Explique o motivo:', '', ...outros.slice(0, 10).map((f) => '- ' + limpo(f)));
  return s.join('\n') + '\n';
}

// ---------------------------------------------------------------- GitHub

export const cliente = (repo, chave, pega = fetch) => async function api(metodo, rota, corpo) {
  const r = await pega(`https://api.github.com/repos/${repo}/${rota}`, { method: metodo, headers: { authorization: 'Bearer ' + chave, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' }, body: corpo && JSON.stringify(corpo) });
  if (r.status === 404 && metodo !== 'POST') return null;
  if (!r.ok) throw new Error(`${metodo} ${rota}: ${r.status}`);
  return r.status === 204 ? null : r.json();
};
const todas = async (api, rota) => { const r = []; for (let p = 1; p <= 30; p++) { const l = await api('GET', `${rota}${rota.includes('?') ? '&' : '?'}per_page=100&page=${p}`); r.push(...(l || [])); if (!l || l.length < 100) break; } return r; };

// O evento de um fork não diz o número do pedido: acha pelo commit.
export async function numeroDe(evento, api) {
  if (evento.pull_request) return evento.pull_request.number;
  const w = evento.workflow_run;
  if (!w || !w.head_repository) return 0;
  const ps = await api('GET', `pulls?state=open&per_page=100&head=${encodeURIComponent(w.head_repository.owner.login + ':' + w.head_branch)}`);
  const p = (ps || []).find((x) => x.head.sha === w.head_sha);
  return p ? p.number : 0;
}
// Lê os mods do pedido numa pasta à parte. Sem atalhos: um atalho poderia apontar para fora dela.
function lerMods(n, sha, ids) {
  const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pedido-')), 'p'), git = (...a) => execFileSync('git', ['-C', RAIZ, '-c', 'core.symlinks=false', ...a], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
  git('fetch', '--no-tags', '--depth=1', 'origin', `refs/pull/${n}/head`);
  if (git('rev-parse', 'FETCH_HEAD').trim() !== sha) return null;  // chegou outro commit: o evento dele vem em seguida
  git('worktree', 'add', '--detach', d, sha);
  const outros = {};
  for (const e of fs.readdirSync(PASTA, { withFileTypes: true })) if (e.isDirectory() && !e.name.startsWith('_')) outros[e.name] = Object.fromEntries(fs.readdirSync(path.join(PASTA, e.name)).filter((f) => f.endsWith('.jsx')).map((f) => [f, fs.readFileSync(path.join(PASTA, e.name, f), 'utf8')]));
  return ids.filter((id) => fs.existsSync(path.join(d, 'mods', id))).map((id) => {
    let antes = null;
    try { antes = JSON.parse(fs.readFileSync(path.join(PASTA, id, 'mod.json'), 'utf8')); } catch { /* mod novo */ }
    const { [id]: _, ...resto } = outros;
    return conferir(id, { pasta: path.join(d, 'mods'), antes, outros: resto });
  });
}
export async function atualizar(n, api, ler = lerMods) {
  const p = await api('GET', `pulls/${n}`);
  if (!p || p.state !== 'open') return '';
  const sha = p.head.sha, { mods, fora } = separar((await todas(api, `pulls/${n}/files`)).flatMap((f) => [f.filename, f.previous_filename]).filter(Boolean));
  const conferidos = ler(n, sha, mods);
  if (!conferidos) return '';
  const rodadas = ((await api('GET', `actions/workflows/testar.yml/runs?event=pull_request&head_sha=${sha}&per_page=20`)) || {}).workflow_runs || [], r = rodadas[0];
  const robo = !r || r.status !== 'completed' ? 'rodando' : r.conclusion === 'success' ? 'certo' : ['cancelled', 'action_required', 'stale'].includes(r.conclusion) ? 'rodando' : 'falhou';
  // Só conta a revisão de quem é do projeto, e "comentou" não muda a decisão anterior.
  const rs = (await todas(api, `pulls/${n}/reviews`)).filter((x) => ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(x.author_association) && ['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(x.state)), u = rs.at(-1);
  const estado = { rascunho: p.draft, robo, link: r ? r.html_url : p.html_url + '/checks', conferidos, fora, revisao: u ? { estado: u.state, desta: u.commit_id === sha } : null };
  const vez = decidir(estado), texto = comentario(estado);
  const meu = (await todas(api, `issues/${n}/comments`)).find((c) => c.user && c.user.type === 'Bot' && c.user.login === 'github-actions[bot]' && c.body.startsWith(MARCA));
  if (!meu) await api('POST', `issues/${n}/comments`, { body: texto });
  else if (meu.body.trim() !== texto.trim()) await api('PATCH', `issues/comments/${meu.id}`, { body: texto });
  const tem = p.labels.map((l) => l.name), nova = ETIQUETAS[vez];
  if (!tem.includes(nova)) {
    if (!(await api('GET', `labels/${encodeURIComponent(nova)}`))) await api('POST', 'labels', { name: nova, color: COR[vez] });
    await api('POST', `issues/${n}/labels`, { labels: [nova] });
  }
  for (const l of tem) if (l !== nova && Object.values(ETIQUETAS).includes(l)) await api('DELETE', `issues/${n}/labels/${encodeURIComponent(l)}`);
  return vez;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const api = cliente(process.env.GITHUB_REPOSITORY, process.env.GITHUB_TOKEN), n = await numeroDe(JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')), api);
  console.log(n ? `Pedido ${n}: ${(await atualizar(n, api)) || 'nada a fazer'}` : 'Nenhum pedido aberto com este commit');
}
