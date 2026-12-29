// Põe o host.jsx do disco no Premiere de teste, duas vezes: o motor precisa continuar lá.
import { abrir, raiz } from './ponte.mjs';
const P = abrir(), f = (process.argv[3] || raiz).replace(/\\/g, '/') + '/jsx/host.jsx', pid = process.argv[2], dll = process.env.LOCALAPPDATA + '\\ThresholdMods\\exec\\motor-' + pid + '.dll';
const esc = (t) => JSON.stringify(t).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
console.log(await P.js(`$.evalFile(new File(${esc(f)}));$.thresholdMods.motor(${esc({ dll })});$.evalFile(new File(${esc(f)}));if(!$.thresholdMods.curvas.pronta())$.thresholdMods.motor(${esc({ dll })});return {curvas:$.thresholdMods.curvas.pronta()};`)); P.fechar(); process.exit();
