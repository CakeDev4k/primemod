// Prova da alça no Premiere real. Corpo de função (Ponte Claude > executar_script).
// SÓ em projeto vazio de teste: exige sequência chamada "TESTE ALCA" com 1 clipe em V1.
var seq = app.project.activeSequence;
if (!seq || seq.name !== 'TESTE ALCA') return { erro: 'abra a sequência TESTE ALCA' };
var lib = new ExternalObject('lib:D:\\rust-cache\\mods-premiere\\prova\\alcas1.dll');
var clipe = seq.videoTracks[0].clips[0], mov = null, i;
for (i = 0; i < clipe.components.numItems; i++) if (clipe.components[i].matchName === 'AE.ADBE Motion') mov = clipe.components[i];
function tempo(s) { var t = new Time(); t.seconds = s; return t; }
function ler(p, t) { var a = lib.thAlcas('ler'); if (a !== '{}') return a; p.getValueAtKey(t); return lib.thAlcas('fim'); }
function gravar(p, t, v) { var a = lib.thAlcas('gravar ' + v.join(' ')); if (a !== '{}') return a; p.setInterpolationTypeAtKey(t, 5, true); return lib.thAlcas('fim'); }
var p = mov.properties[1], a = tempo(clipe.inPoint.seconds), b = tempo(clipe.inPoint.seconds + 2), saida = {};
p.setTimeVarying(true); p.addKey(a); p.addKey(b);
p.setValueAtKey(a, 50, true); p.setValueAtKey(b, 150, true);
saida.antes = [ler(p, a), ler(p, b)];
saida.reta = p.getValueAtTime(tempo(a.seconds + 0.5));
return saida;
