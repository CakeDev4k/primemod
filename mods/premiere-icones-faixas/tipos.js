// Que tipo de faixa é esta, pelo que há nela. Só contas: nada de Premiere aqui.
//
// Vídeo: v vídeo, i imagem, t texto, a ajuste, n sequência dentro de outra. Áudio: z voz, u música, e efeito sonoro, o som em geral.
// O Premiere não diz a um script se um som é voz ou música. O nome da faixa, o da pasta e o do arquivo costumam dizer; sem
// eles, a duração. Na dúvida é "o": um ícone neutro engana menos que o errado, e a pessoa pode escolher outro.
'use strict';
(function (raiz) {
  // Entre letras de verdade: "sfx_01" e "SFX 2" valem, "transfixo" não.
  const palavra = (l) => new RegExp('(?:^|[^a-z])(?:' + l + ')(?=$|[^a-z])');
  const NOMES = [
    ['e', palavra('sfxs?|fx|efeitos?|sound ?effects?|sounds?|foley|whoosh(?:es)?|swoosh|risers?|impacts?|impactos?|hits?|transitions?|transicoes|transicao|efectos?|ambi[ae]nces?|ambiente|clicks?|pops?')],
    ['u', palavra('musicas?|music|musics|bgm|trilhas?|soundtracks?|songs?|beats?|instrumental|instrumentais|lo-?fi|banda sonora|canciones|cancion')],
    ['z', palavra('voz|vozes|voice|voices|voice ?overs?|vo|vocals?|vocais|narracao|narracoes|narration|narrador|narracion|locucao|locucion|dialog(?:ue|o|os|s)?|falas?|mic|microfone|podcast|entrevistas?|interviews?|elevenlabs|tts')],
  ];
  const liso = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/_/g, ' ');
  function peloNome(s) { const t = liso(s); const r = NOMES.find(([, re]) => re.test(t)); return r ? r[0] : ''; }
  function som([tipo, , , arquivo, dura]) {
    if (tipo === 'n') return 'n';
    // Do nome do arquivo para cima: a pasta mais perto dele diz mais.
    for (const p of String(arquivo).split('/').reverse()) { const r = peloNome(p); if (r) return r; }
    if (tipo !== 's' || !dura) return 'o';
    if (dura <= 6) return 'e';
    // Um arquivo comprimido do tamanho de uma canção quase sempre é música. WAV desse tamanho também pode ser gravação.
    return dura >= 75 && dura <= 600 && /\.(mp3|m4a|flac|ogg|opus|wma)$/i.test(arquivo) ? 'u' : 'o';
  }
  // f: { nome, clipes: [[tipo, começo, duração, arquivo, duração do arquivo], …] }. '' é faixa vazia, ou que não se sabe.
  function tipo(f, audio) {
    if (!f.clipes.length) return '';
    // O nome que a pessoa deu à faixa vale mais que tudo. O de fábrica ("Audio 1") não diz nada.
    if (audio) { const n = peloNome(f.nome); if (n) return n; }
    const peso = {};
    for (const c of f.clipes) { const t = audio ? som(c) : c[0]; if (t) peso[t] = (peso[t] || 0) + Math.max(c[2], .01); }
    // O tipo que ocupa mais tempo.
    return Object.keys(peso).sort((a, b) => peso[b] - peso[a])[0] || '';
  }

  // ---- O que a pessoa escolheu. Guardado pelo número da faixa; criar ou apagar uma faixa muda os números, e aí o que
  // reconhece cada uma são os clipes dela.
  const marcas = (f) => f.clipes.map((c) => c[1] + '/' + c[2] + '/' + c[0]);
  // g: { faixas: quantas havia, tipos: { número: { t, m } } }. Devolve o mesmo, para as faixas de agora.
  function acertar(g, faixas) {
    const tipos = {};
    for (const [k, { t, m }] of Object.entries(g.tipos)) {
      let n = Number(k);
      if (g.faixas !== faixas.length) {
        const nota = (f) => { const v = new Set(marcas(f)); return m.filter((x) => v.has(x)).length / Math.max(m.length, v.size, 1); };
        const notas = faixas.map(nota), melhor = notas.indexOf(Math.max(...notas));
        if (!(notas[melhor] >= .5)) continue;
        n = melhor;
      }
      if (faixas[n]) tipos[n] = { t, m: marcas(faixas[n]) };
    }
    return { faixas: faixas.length, tipos };
  }
  const api = { tipo, peloNome, acertar, marcas };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.IconesTipos = api;
})(typeof window !== 'undefined' ? window : globalThis);
