// O solo das faixas de vídeo: guarda como os olhos estavam, apaga as faixas fora da tela e devolve no fim.
//
// Quem responde ao clique é a DLL, que mexe nos olhos à vista na mesma hora. Ela não sabe o número das faixas nem o que
// está rolado para fora: isso é daqui. Pedido: "<n> <liga|muda|sai|nada> <antes> <agora>", com os olhos à vista de cima
// para baixo ('1' é escondida). Resposta em solo-video-<pid>.txt: "<ativo> <n> <faixas à vista> <sequência>".
'use strict';
Agente.mod('premiere-arrastar-faixas', (A) => {
  const fs = require('fs'), path = require('path'), chama = A.script('solo.jsx', 'thresholdSolo');
  // No disco: se o Premiere fechar no meio do solo, dá para voltar ao abrir o projeto de novo.
  const arquivo = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'solo-video.json');
  let antes = {}, n = 0, dito = '', desde = 0, fila = Promise.resolve();
  try { antes = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (e) { /* nenhum solo guardado */ }
  const guardar = () => A.escrever('solo-video.json', JSON.stringify(antes));
  // 0 é "não sei": a DLL não toma isso por outra sequência.
  const numero = (seq) => { if (!seq) return 0; let h = 7; for (const c of String(seq)) h = (h * 31 + c.charCodeAt(0)) % 1000003; return h; };
  const dizer = (ativo, vivas, seq) => { const t = [ativo, n, vivas, numero(seq)].join(' '); if (t !== dito) { dito = t; A.escrever('solo-video-' + A.pid() + '.txt', t); } };
  const naVez = (f) => (fila = fila.then(f, f));
  const vivas = (mudas) => mudas.filter((m) => !m).length;

  async function sair(e) {
    // Faixa criada durante o solo não tem estado guardado: fica visível.
    await chama('por', { seq: e.seq, mudas: e.mudas.map((_, i) => antes[e.seq][i] || 0) });
    delete antes[e.seq]; guardar(); dizer(0, 0, e.seq);
  }
  // Em que faixa começa o que está à vista: o trecho mais parecido com o que a DLL deixou. As fora da tela ainda não foram
  // mexidas, então com faixas à vista lá fora só um trecho serve.
  function trocar(mudas, por, agora, fora) {
    const cima = mudas.slice().reverse(), tem = (k) => [...agora].filter((c, j) => +c === cima[k + j]).length;
    let k = 0;
    for (let i = 1; i + agora.length <= cima.length; i++) if (tem(i) > tem(k)) k = i;
    return cima.map((m, i) => (i >= k && i < k + por.length ? +por[i - k] : fora === undefined ? m : fora)).reverse();
  }
  async function pedir(texto) {
    const p = /^(\d+) (liga|muda|sai|nada) ([01]+) ([01]+)$/.exec(texto.trim());
    if (!p) return;
    const [, num, faz, eram, agora] = p, e = await chama('ler'), por = (mudas) => chama('por', { seq: e.seq, mudas });
    n = Number(num);
    if (faz === 'liga') {
      if (!antes[e.seq]) { antes[e.seq] = trocar(e.mudas, eram, agora); guardar(); }
      desde = Date.now();
      let r;
      try { r = await por(trocar(e.mudas, agora, agora, 1)); } catch (x) { await sair(e); throw x; }
      return dizer(1, vivas(r.mudas), e.seq);
    }
    if (!antes[e.seq]) return dizer(0, 0, e.seq);
    if (faz === 'sai') return sair(e);
    desde = Date.now();
    // Um clique que o Premiere não aceitou: com todas à vista, dá para acertar daqui.
    const r = agora.length === e.mudas.length ? await por([...agora].reverse().map(Number)) : e;
    dizer(1, vivas(r.mudas), e.seq);
  }
  // Troca de aba, e olhos mexidos à mão durante o solo.
  async function conferir() {
    const aberta = (A.parenting && A.parenting.estado().seq) || '';
    // Sem o Parenting (no 2024, ou desligado) não se sabe a sequência daqui: com algum solo guardado, pergunta ao Premiere.
    if (aberta ? !antes[aberta] : !Object.keys(antes).length) return dizer(0, 0, aberta);
    const e = await chama('ler');
    if (!antes[e.seq]) return dizer(0, 0, e.seq);
    if (!vivas(e.mudas) && Date.now() - desde > 4000) return sair(e);  // apagaram a última pelo olho
    if (vivas(e.mudas) === e.mudas.length) { delete antes[e.seq]; guardar(); return dizer(0, 0, e.seq); }
    dizer(1, vivas(e.mudas), e.seq);
  }
  const falhou = (e) => console.log('solo: ' + e.message);
  setInterval(() => { naVez(conferir).catch(falhou); }, 1000);
  dizer(0, 0, '');
  return { 'solo-video': (texto) => naVez(() => pedir(texto)) };
});
