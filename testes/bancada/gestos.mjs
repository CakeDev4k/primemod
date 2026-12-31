// Os Gestos do mouse no Premiere de verdade, com o mod ja ligado: node gestos.mjs [foto.png]
// Mede tudo pela agulha: o clique diz que tempo esta em cada ponto, e disso saem o zoom e o quanto a timeline andou.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { abrir, noTeste, raiz, dormir } from './ponte.mjs';
const P = abrir(), ps1 = path.join(raiz, 'testes', 'bancada', 'gestos.ps1');
const ps = (...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', ps1, ...a], { encoding: 'utf8', windowsHide: true }); const r = JSON.parse(s.stdout || '{"erro":"mudo"}'); if (r.erro) throw new Error(r.erro + s.stderr); return r; };
const agora = () => P.js('return app.project.activeSequence.getPlayerPosition().seconds;');
const por = (s) => P.js(`app.project.activeSequence.setPlayerPosition("${Math.round(s * 254016000000)}");return 1;`);
const passos = (...l) => ps('-passos', JSON.stringify(l));
const MOVE = 0x200, APERTA = 0x201, SOLTA = 0x202, MEIO = 0x207, MEIOSOLTA = 0x208, RODA = 0x20a, SHIFT = 4;
const giro = (d, k = 0) => (((d & 0xffff) << 16) >>> 0) + k;
let ruim = 0;
// O zoom com a roda é uma opção do mod. Desligada, a roda tem de continuar sendo a do Premiere.
const semZoom = /\bzoom\s+REG_SZ\s+false/.test(spawnSync('reg', ['query', 'HKCU\\Software\\ThresholdMods\\Config\\premiere-gestos-mouse\\Opcoes'], { encoding: 'utf8', windowsHide: true }).stdout || '');
const confere = (nome, ok, n) => { if (!ok) ruim++; console.log(`${ok ? 'ok    ' : 'FALHOU'} ${nome}  ${n}`); };
const perto = (a, b, t) => Math.abs(a - b) <= t;
let antes = 0, minimizado = false;
try {
  await noTeste(P);
  const j = ps('-janela', 'abre');
  minimizado = j.minimizado;
  if (!j.t || !j.m) throw new Error('nao achei a timeline e o monitor na tela');
  antes = await agora();
  await por(0);
  await dormir(500);
  const seq = await P.js('return app.project.activeSequence.sequenceID;');
  const [, w, h] = j.t, y = Math.round(h * 0.25), A = Math.round(w * 0.5); let B = Math.round(w * 0.8);
  const clica = async (x, yy = y) => { passos(['t', MOVE, x, yy, 0], ['t', APERTA, x, yy, 1], ['t', SOLTA, x, yy, 0]); return agora(); };
  const volta = [];
  // Do começo da timeline: o Premiere só rola até um pouco depois do fim da sequência, e a que já estava rolada quase não tinha para onde ir.
  passos(['t', MEIO, A, y, 0x10], ...[1, 2, 3, 4, 5].map((i) => ['t', MOVE, A + Math.round(i * w * 0.09), y, 0x10]), ['t', MEIOSOLTA, A + Math.round(w * 0.45), y, 0]);
  const a0 = await clica(A); let b0 = await clica(B);
  // Na beirada de um clipe o clique é de quem corta, e a agulha fica: conforme o zoom, o ponto B cai em cima de uma.
  if (b0 === a0) { B = Math.round(w * 0.71); b0 = await clica(B); }
  const px0 = (b0 - a0) / (B - A);
  confere('clique leva a agulha', b0 > a0 && a0 >= 0, `${a0.toFixed(2)} s e ${b0.toFixed(2)} s`);

  passos(['t', RODA, A, y, giro(120)]); volta.push(['t', RODA, A, y, giro(-120)]);
  const a1 = await clica(A), b1 = await clica(B), px1 = (b1 - a1) / (B - A);
  if (semZoom) confere('zoom com a roda desligado nas opções: o mod não mexe', perto(px1, px0, px0 * 0.01), `${(px0 / px1).toFixed(2)}x`);
  else confere('roda da zoom', px1 < px0 * 0.95, `${(px0 / px1).toFixed(2)}x`);
  confere('zoom fica sob o mouse', perto(a1, a0, px0 * 6 + 0.05), `${a0.toFixed(2)} e ${a1.toFixed(2)} s, ${((a1 - a0) / px0).toFixed(1)} pontos`);
  passos(...volta);

  const a2 = await clica(A), passo = Math.round(w * 0.03), anda = -5 * passo;
  passos(['t', MEIO, B, y, 0x10], ...[1, 2, 3, 4, 5].map((i) => ['t', MOVE, B - i * passo, y, 0x10]), ['t', MEIOSOLTA, B + anda, y, 0]);
  const a3 = await clica(A), foi = -(a3 - a2) / px0;
  confere('botao do meio puxa a timeline', perto(foi, anda, w * 0.05), `mao ${anda}, timeline ${foi.toFixed(0)} pontos`);
  passos(['t', MEIO, A, y, 0x10], ...[1, 2, 3, 4, 5].map((i) => ['t', MOVE, A + i * passo, y, 0x10]), ['t', MEIOSOLTA, A - anda, y, 0]);
  const a4 = await clica(A);
  confere('e puxa de volta', perto(a4, a2, px0 * w * 0.05), `${((a4 - a2) / px0).toFixed(0)} pontos`);

  const quadro = await P.js('return Number(app.project.activeSequence.timebase)/254016000000;');
  await por(quadro * 10);
  const x = Math.round(j.m[1] / 2), my = Math.round(j.m[2] * 0.4);
  const q0 = await agora();
  passos(['m', RODA, x, my, giro(-120, SHIFT)]);
  const q1 = await agora();
  passos(['m', RODA, x, my, giro(120, SHIFT)]);
  const q2 = await agora();
  confere('Shift + roda no monitor', perto(Math.abs(q1 - q0), quadro, 1e-4) && perto(q2, q0, 1e-4), `${((q1 - q0) / quadro).toFixed(2)} e ${((q2 - q1) / quadro).toFixed(2)} quadros`);
  // Por ultimo: o Premiere olha o mouse de verdade, que esta longe, e rola a timeline sozinho durante um arrasto simulado.
  const b5 = await clica(B);
  passos(['t', APERTA, A, y, 1], ['t', MOVE, A + 40, y + 30, 1], ['t', SOLTA, A + 40, y + 30, 0]);
  confere('arrastar nao leva a agulha', (await agora()) === b5, '');
  if ((await P.js('return app.project.activeSequence.sequenceID;')) !== seq) throw new Error('a sequencia ativa mudou no meio: alguem mais esta usando o Premiere');
  if (process.argv[2]) ps('-foto', path.resolve(process.argv[2]));
} catch (e) { ruim++; console.log('FALHOU ' + e.message); }
try { await por(antes); if (minimizado) spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', ps1, '-janela', 'fecha'], { windowsHide: true }); } catch { /* o Premiere se foi */ }
console.log(ruim ? 'COM FALHA' : 'TUDO CERTO');
P.fechar();
process.exit(ruim ? 1 : 0);
