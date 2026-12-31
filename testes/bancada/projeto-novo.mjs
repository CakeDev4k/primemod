// Cria um projeto de teste vazio, na versão do Premiere que está aberto, e o abre: node projeto-novo.mjs <caminho/teste-parent-….prproj>
// Um projeto do 2027 não abre no 2020: cada versão precisa do seu. Recusa se houver outro projeto aberto que não seja de teste.
import path from 'node:path';
import { pontes, direto } from './ponte.mjs';
const p = pontes()[0], f = path.resolve(process.argv[2] || '');
if (!p) throw new Error('A ponte de testes não respondeu: o Premiere está aberto?');
if (!/^teste-parent[^\\]*\.prproj$/.test(path.basename(f))) throw new Error('O nome precisa começar com teste-parent');
const esc = (t) => JSON.stringify(t).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
const r = await direto(p, `var i,l=app.projects;for(i=0;l&&i<l.numProjects;i++)if(String(l[i].name)&&String(l[i].name).indexOf("teste-parent")!==0)throw new Error("Outro projeto aberto: "+l[i].name);
var ok=typeof app.newProject==="function"?app.newProject(${esc(f)}):qe.newProject(${esc(f)});return [String(app.version),String(ok),app.project?String(app.project.name):""];`, true);
console.log(r.join(' | '));
process.exit();
