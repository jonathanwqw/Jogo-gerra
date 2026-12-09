"use strict";
// V126: ingredientes separados dos estoques e da economia de construção.
const ALQUIMIA = {
  slots:3, carga:5, ritmo:.5, raio:18,
  materiais:{
    casca:{nome:"Casca",fonte:"madeira",icone:"ingCasca",cor:"#b69a74",reserva:60},
    ervas:{nome:"Ervas",fonte:"madeira",icone:"ingErvas",cor:"#91b77b",reserva:60},
    poOuro:{nome:"Pó de ouro",fonte:"ouro",icone:"ingOuro",cor:"#d6bd70",reserva:120},
    fungo:{nome:"Fungo de pedras",fonte:"pedra",icone:"ingFungo",cor:"#a4a1c0",reserva:120}
  },
  postos:{
    coletoraCasca:{nome:"Coletora de casca",material:"casca",arte:"madeireira",icone:"lumbercamp"},
    coletoraErvas:{nome:"Coletora de ervas",material:"ervas",arte:"madeireira",icone:"wheat"},
    garimpeiraOuro:{nome:"Garimpeira de pó de ouro",material:"poOuro",arte:"mina",icone:"mine"},
    garimpeiraFungo:{nome:"Garimpeira de fungo",material:"fungo",arte:"pedreira",icone:"quarry"}
  },
  receitas:{cura:{ervas:6,fungo:3},furia:{casca:6,poOuro:3},celeridade:{ervas:4,casca:3,poOuro:2},redemoinho:{casca:12,ervas:10,fungo:8,poOuro:8},raio:{poOuro:10,fungo:8,casca:4},raizes:{ervas:12,casca:8,fungo:4},areia:{fungo:10,poOuro:6,ervas:6,casca:4},nevoa:{ervas:8,fungo:6,casca:4},gelo:{poOuro:8,fungo:8,ervas:4},veneno:{fungo:12,ervas:8,casca:2},rebeliao:{poOuro:14,fungo:10,ervas:8,casca:8}}
};
for(const [kind,s] of Object.entries(ALQUIMIA.postos))BUILDINGS[kind]={name:s.nome,cost:{madeira:80,pedra:20},time:30,hp:1000,pop:0,size:2,minLevel:2,alchemy:s.material,message:s.nome+" pronta. Os coletores do Comandante trabalham aqui."};
function alquimiaLiberada(v){return Boolean(v.alquimiaPvP||v.jornada?.gnomosDesbloqueados||(typeof GnomosJornada!=="undefined"&&GnomosJornada.liberados()));}
// V163: tropas mágicas — treinadas no Santuário Arcano com o valor normal + os coletáveis da vila do Comandante.
// Quantias grandes de propósito (uma poção grande gasta ~38): cada esquadrão custa de 75 a 135 ingredientes.
ALQUIMIA.tropas={
  raiozeiros:{poOuro:40,fungo:25,casca:15},
  geleiros:{fungo:35,ervas:25,poOuro:15},
  druidas:{ervas:40,casca:30,fungo:15},
  aguadeiros:{ervas:35,fungo:30,casca:15},
  lancachamas:{casca:40,poOuro:30,ervas:15},
  compressores:{fungo:50,poOuro:45,casca:20,ervas:20}
};
BUILDINGS.santuario.trains=Object.keys(ALQUIMIA.tropas);
POCOES.pack=1;
BUILDINGS.santuario.message="Santuário Arcano pronto! Prepare poções com os ingredientes comprados do Comandante.";
