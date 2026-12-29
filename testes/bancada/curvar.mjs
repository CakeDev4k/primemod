import { P } from './base.mjs';
// Movimento com alças de verdade. k: { prop: [[segundo, valor, curva até o próximo]…] }
export const curvar = (id, k) => P.js(`if(!$.thresholdMods.curvas.pronta())throw new Error("motor de curvas desligado");var K=${JSON.stringify(k)},s=app.project.activeSequence,t,i,j,n,c,p,z,a,D,T,x,al,ks,cs;
for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];if(String(c.nodeId)!==${JSON.stringify(id)})continue;
cs=c.components;for(j=0;j<cs.numItems;j++)if(cs[j].matchName==="AE.ADBE Motion")for(n in K)if(K.hasOwnProperty(n)){p=cs[j].properties[Number(n)];ks=K[n];p.setTimeVarying(false);
if(ks.length===1){p.setValue(ks[0][1],true);continue;}p.setTimeVarying(true);al=[];for(a=0;a<ks.length;a++)al.push([0,1/6,0,1/6]);
for(a=0;a+1<ks.length;a++){x=ks[a][2];if(!x)continue;T=ks[a+1][0]-ks[a][0];D=typeof ks[a][1]==="number"?ks[a+1][1]-ks[a][1]:Math.sqrt(Math.pow(ks[a+1][1][0]-ks[a][1][0],2)+Math.pow(ks[a+1][1][1]-ks[a][1][1],2));
al[a][2]=D*x[1]/x[0]/T;al[a][3]=x[0];al[a+1][0]=D*(1-x[3])/(1-x[2])/T;al[a+1][1]=1-x[2];}
for(a=0;a<ks.length;a++){z=new Time();z.seconds=c.inPoint.seconds+ks[a][0];p.addKey(z);p.setValueAtKey(z,ks[a][1],true);}
for(a=0;a<ks.length;a++){z=new Time();z.seconds=c.inPoint.seconds+ks[a][0];if(ks[a][2]||(a&&ks[a-1][2]))$.thresholdMods.curvas.gravar(p,z,5,al[a],true);}}
c.name=c.name;}return 1;`);
