// Gerado por efeitos/texto/ferramentas/presets.mjs. Não mexa aqui: mude o presets.js.
#pragma once
struct Previa { const char* nome; float dura; txt::Ajustes a; };
inline std::vector<Previa> previas() { std::vector<Previa> r; txt::Ajustes a;
a = {}; a.y=float(60);a.opacidade=float(0); r.push_back({"Surgir", float(0.9), a});
a = {}; a.por=2;a.y=float(60);a.opacidade=float(0); r.push_back({"Surgir por palavra", float(0.9), a});
a = {}; a.escala=float(0);a.curva=3;a.opacidade=float(0);a.ancora=2;a.atraso=float(75); r.push_back({"Pulo", float(1), a});
a = {}; a.escala=float(0);a.giro=float(-25);a.curva=5;a.atraso=float(60); r.push_back({"Elástico", float(1.5), a});
a = {}; a.y=float(-260);a.curva=4;a.opacidade=float(0);a.atraso=float(65); r.push_back({"Queda com quique", float(1.4), a});
a = {}; a.y=float(130);a.mascara=true;a.curva=6;a.atraso=float(65); r.push_back({"Máscara de baixo", float(0.9), a});
a = {}; a.por=2;a.y=float(-130);a.mascara=true;a.curva=6;a.atraso=float(60); r.push_back({"Máscara de cima, por palavra", float(0.9), a});
a = {}; a.desfoque=float(45);a.opacidade=float(0);a.escala=float(130);a.atraso=float(70); r.push_back({"Desfoque", float(1.1), a});
a = {}; a.desfoque=float(30);a.opacidade=float(0);a.espaco=float(45);a.atraso=float(0); r.push_back({"Foco de cinema", float(1.6), a});
a = {}; a.atraso=float(100);a.curva=2; r.push_back({"Máquina de escrever", float(1.4), a});
a = {}; a.por=2;a.escala=float(420);a.opacidade=float(0);a.desfoque=float(18);a.curva=6;a.atraso=float(80); r.push_back({"Impacto", float(0.8), a});
a = {}; a.giroY=float(95);a.opacidade=float(0);a.ancora=4;a.atraso=float(75); r.push_back({"Cartas 3D", float(1.1), a});
a = {}; a.giroX=float(-95);a.ancora=2;a.curva=3;a.atraso=float(75); r.push_back({"Dominó", float(1.1), a});
a = {}; a.x=float(220);a.redemoinho=float(220);a.giro=float(180);a.escala=float(20);a.opacidade=float(0);a.atraso=float(70); r.push_back({"Redemoinho", float(1.3), a});
a = {}; a.x=float(500);a.y=float(350);a.giro=float(160);a.escala=float(30);a.opacidade=float(0);a.sorteio=float(100);a.atraso=float(20);a.curva=6;a.rastro=5; r.push_back({"Explosão", float(1.2), a});
a = {}; a.y=float(-180);a.opacidade=float(0);a.ordem=5;a.atraso=float(80);a.rastro=6; r.push_back({"Chuva sorteada", float(1.3), a});
a = {}; a.escala=float(0);a.ordem=3;a.curva=3;a.atraso=float(70); r.push_back({"Do meio para fora", float(1), a});
a = {}; a.x=float(-450);a.opacidade=float(0);a.curva=6;a.rastro=10;a.atraso=float(60); r.push_back({"Cometa", float(1.1), a});
a = {}; a.y=float(40);a.opacidade=float(0);a.desfoque=float(12);a.tinta=float(100);a.cor[2]=float(1);a.cor[1]=float(0.35);a.cor[0]=float(0.05);a.atraso=float(75); r.push_back({"Brasa", float(1.3), a});
a = {}; a.escalaX=float(500);a.opacidade=float(0);a.curva=6;a.atraso=float(70); r.push_back({"Esticado", float(1), a});
a = {}; a.por=3;a.x=float(-300);a.opacidade=float(0);a.sorteio=float(0);a.curva=6;a.atraso=float(50); r.push_back({"Linha por linha", float(1), a});
a = {}; a.ondaY=float(18);a.ritmo=float(0.8);a.onda=float(35); r.push_back({"Onda", float(0), a});
a = {}; a.ondaGiro=float(9);a.ritmo=float(0.9);a.onda=float(60); r.push_back({"Gangorra", float(0), a});
a = {}; a.por=4;a.ondaEscala=float(6);a.ritmo=float(0.5); r.push_back({"Respirar", float(0), a});
a = {}; a.por=2;a.ondaEscala=float(12);a.ritmo=float(1.6);a.onda=float(50); r.push_back({"Batida", float(0), a});
a = {}; a.tremor=float(7);a.ritmo=float(1); r.push_back({"Tremor", float(0), a});
a = {}; a.y=float(60);a.opacidade=float(0);a.quique=float(12);a.quiqueRitmo=float(2.5);a.quiqueCai=float(7);a.quiquePulo=float(5); r.push_back({"Leve", float(0.9), a});
a = {}; a.y=float(60);a.opacidade=float(0);a.quique=float(22);a.quiqueRitmo=float(2.5);a.quiqueCai=float(5);a.quiquePulo=float(10); r.push_back({"Médio", float(0.9), a});
a = {}; a.y=float(60);a.opacidade=float(0);a.quique=float(40);a.quiqueRitmo=float(2.8);a.quiqueCai=float(4);a.quiquePulo=float(18); r.push_back({"Forte", float(0.9), a});
a = {}; a.y=float(60);a.opacidade=float(0);a.quique=float(30);a.quiqueRitmo=float(4);a.quiqueCai=float(3);a.quiquePulo=float(10);a.quiqueAmassa=float(18); r.push_back({"Borracha", float(0.9), a});
a = {}; a.y=float(60);a.opacidade=float(0);a.quique=float(8);a.quiqueRitmo=float(3);a.quiqueCai=float(3);a.quiqueAmassa=float(35); r.push_back({"Gelatina", float(0.9), a});
a = {}; a.y=float(60);a.opacidade=float(0);a.quiqueTipo=2;a.quiqueRitmo=float(2.2);a.quiqueCai=float(3.5);a.quiquePulo=float(45);a.quiqueAmassa=float(15); r.push_back({"Bola", float(0.9), a});
a = {}; a.y=float(60);a.opacidade=float(0); r.push_back({"Sem bounce", float(0.9), a});
return r; }
