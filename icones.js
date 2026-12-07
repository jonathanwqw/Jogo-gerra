"use strict";

// Ícones desenhados para a Aldeia CC.
// "emblemas" são ilustrações coloridas (preenchidas, com sombra e brilho);
// "glifos" são traços simples para controles (pausa, fechar, zoom...).
const OUT = 'stroke="#140d07" stroke-opacity=".6" stroke-width="1" stroke-linejoin="round"';
const SH = 'fill="#000" fill-opacity=".26"';
const HI = 'fill="#fff" fill-opacity=".4"';
const SHINE = 'fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1" stroke-linecap="round"';

const personShape =
  '<path d="M5 22v-3.5C5 15 8 13 12 13s7 2 7 5.5V22z" fill="currentColor" ' + OUT + '/>' +
  '<path d="M12 13c4 0 7 2 7 5.5V22h-7z" ' + SH + '/>' +
  '<path d="M5.4 18.3h13.2" stroke="#3a2a1a" stroke-opacity=".7" stroke-width="1.4"/>' +
  '<circle cx="12" cy="8.6" r="3.6" fill="#e8b98a" ' + OUT + '/>' +
  '<path d="M8.6 6.2c.3-2.3 1.6-3.6 3.4-3.6s3.1 1.3 3.4 3.6" fill="#d9c08a" ' + OUT + '/>' +
  '<path d="M5.3 6.6c2-.8 4.3-1.2 6.7-1.2s4.7.4 6.7 1.2c-1.7.8-3.9 1.1-6.7 1.1s-5-.3-6.7-1.1z" fill="#e6cf98" ' + OUT + '/>';

const EMBLEMS = {
  hall:
    '<path d="M2.5 21.5V11L5 9.5V6h2.5v2L12 5l4.5 3V6H19v3.5l2.5 1.5v10.5z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M12 5l4.5 3V6H19v3.5l2.5 1.5v10.5H12z" ' + SH + '/>' +
    '<path d="M9.5 21.5V17a2.5 2.5 0 0 1 5 0v4.5z" fill="#1d130b" fill-opacity=".8"/>' +
    '<path d="M4.6 13h2v2.6h-2zm12.8 0h2v2.6h-2z" fill="#1d130b" fill-opacity=".65"/>' +
    '<path d="M12 5V1.4" stroke="#3a2a1a" stroke-width="1.2"/><path d="M12.3 1.5l4 1.3-4 1.3z" fill="#d9533b"/>' +
    '<path d="M3 11.2 5 10m2.5-1.8L12 5.6" ' + SHINE + '/>',
  comida:
    '<path d="M12.4 7.6c.4-3.5 3.5-5.1 7.6-4.6-.5 3.7-3.6 5.3-7.6 4.6z" fill="#86b35a" ' + OUT + '/>' +
    '<path d="M11.8 8.6 10.8 5" stroke="#5b4426" stroke-width="1.3"/>' +
    '<circle cx="8" cy="14" r="4.3" fill="currentColor" ' + OUT + '/>' +
    '<circle cx="15.6" cy="13.2" r="4.3" fill="currentColor" ' + OUT + '/>' +
    '<circle cx="11.8" cy="18.6" r="4" fill="currentColor" ' + OUT + '/>' +
    '<path d="M15.6 8.9a4.3 4.3 0 0 1 0 8.6 4.3 4.3 0 0 0 0-8.6z" ' + SH + '/>' +
    '<circle cx="6.5" cy="12.5" r="1.2" ' + HI + '/><circle cx="14.1" cy="11.7" r="1.2" ' + HI + '/><circle cx="10.4" cy="17.2" r="1.1" ' + HI + '/>',
  madeira:
    '<path d="M10.9 18.5h2.2v4h-2.2z" fill="#7a5a36" ' + OUT + '/>' +
    '<path d="M12 1.5 6.5 9H9l-4 5.5h3l-4.5 5h17l-4.5-5h3L15 9h2.5z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M12 1.5 17.5 9H15l4 5.5h-3l4.5 5H12z" ' + SH + '/>' +
    '<path d="M11.6 2.4 7.4 8.2m1-0.2-3 4.2" ' + SHINE + '/>',
  ouro:
    '<path d="M2.5 15v3.5C2.5 19.9 5.2 21 8.5 21s6-1.1 6-2.5V15" fill="currentColor" ' + OUT + '/>' +
    '<ellipse cx="8.5" cy="15" rx="6" ry="2.5" fill="currentColor" ' + OUT + '/>' +
    '<path d="M2.5 11.5V15c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-3.5" fill="currentColor" ' + OUT + '/>' +
    '<ellipse cx="8.5" cy="11.5" rx="6" ry="2.5" fill="currentColor" ' + OUT + '/>' +
    '<ellipse cx="8" cy="11.2" rx="3.4" ry="1.2" ' + HI + '/>' +
    '<circle cx="17" cy="8.5" r="5" fill="currentColor" ' + OUT + '/>' +
    '<circle cx="17" cy="8.5" r="3.2" fill="none" stroke="#000" stroke-opacity=".3"/>' +
    '<path d="M15.2 6.4a3 3 0 0 1 3-.6" ' + SHINE + '/>',
  pedra:
    '<path d="M2.5 20.5 4 13l6-1.5 1.5 9z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M11.5 20.5 10.5 11l6.5-2 4.5 3.5-.5 8.5z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M17 9l4.5 3.5-.5 8z" ' + SH + '/>' +
    '<path d="M6 11.4 7.5 5 13 3.5l3.5 4-1 2.4-5.5 1.6z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M13 3.5l3.5 4-1 2.4-3-.9z" ' + SH + '/>' +
    '<path d="M4.3 13 9.8 11.7M7.8 5.3l4.9-1.4M10.8 11.1l6-1.8" ' + SHINE + '/>',
  person: personShape,
  people:
    '<g transform="translate(-3.6 -.5) scale(.86)" opacity=".85">' + personShape + '</g>' +
    '<g transform="translate(5 2.2) scale(.82)">' + personShape + '</g>',
  house:
    '<path d="M15.8 8V3.8h2.6v6.4" fill="#8a7a66" ' + OUT + '/>' +
    '<path d="M4.5 11v10.5h15V11" fill="#e0c18c" ' + OUT + '/>' +
    '<path d="M12 11h7.5v10.5H12z" ' + SH + '/>' +
    '<path d="M1.5 12.2 12 3.5l10.5 8.7-1.7 1.6L12 6.6l-8.8 7.2z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M9.8 21.5v-4.8a2.2 2.2 0 0 1 4.4 0v4.8z" fill="#5a3d24" ' + OUT + '/>' +
    '<path d="M15.5 13.5h2.4v2.4h-2.4z" fill="#3a2a1a" fill-opacity=".7"/>' +
    '<path d="M2.8 12.4 12 4.8" ' + SHINE + '/>',
  hammer:
    '<path d="M13.6 9.4 4 19a1.8 1.8 0 0 0 2.5 2.5l9.6-9.6z" fill="#9a7148" ' + OUT + '/>' +
    '<path d="M11 6.5 15 2.5l3.5 1 3 3-1.5 1.5-2-1-1.5 1.5 1 1-3 3-5-5z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M15.2 3l3 .9" ' + SHINE + '/>',
  heart:
    '<path d="M12 21s-8.5-5.2-8.5-11A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 3c0 5.8-8.5 11-8.5 11z" fill="#d9614c" ' + OUT + '/>' +
    '<path d="M12 7a4.6 4.6 0 0 1 8.5 3c0 5.8-8.5 11-8.5 11z" ' + SH + '/>' +
    '<path d="M7.3 8.3a2.7 2.7 0 0 0-2 2.6" ' + SHINE + '/>',
  chest:
    '<path d="M3 11h18v10H3z" fill="#8a5d34" ' + OUT + '/>' +
    '<path d="M3 11V9a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v2z" fill="#a8743f" ' + OUT + '/>' +
    '<path d="M3 11h18M7 5.2v15.8M17 5.2v15.8" stroke="currentColor" stroke-width="1.6"/>' +
    '<rect x="10.3" y="10" width="3.4" height="4.2" rx=".6" fill="currentColor" ' + OUT + '/>',
  sack:
    '<path d="M9 6.5h6L14 8c3.5 1.5 6 5 6 8.5 0 3-2.5 5-8 5s-8-2-8-5c0-3.5 2.5-7 6-8.5z" fill="#c9a774" ' + OUT + '/>' +
    '<path d="M9 6.5 7.5 3.5h9L15 6.5" fill="#b18f5c" ' + OUT + '/>' +
    '<path d="M12 9c4 1.5 6.5 4.5 6.5 7.5 0 2.2-2 3.8-6.5 4.2z" ' + SH + '/>' +
    '<path d="M9.3 7.9h5.4" stroke="currentColor" stroke-width="1.8"/>',
  boot:
    '<path d="M7 2.5h7v10l6 3.5c1 .6 1.5 1.5 1.5 2.5v2h-17v-3l2.5-2z" fill="#9b6a3e" ' + OUT + '/>' +
    '<path d="M4.5 18.5h17v2h-17z" fill="#4a3220"/>' +
    '<path d="M7 6h7" stroke="currentColor" stroke-width="1.6"/>',
  hourglass:
    '<path d="M7.5 3.5h9c0 4-4.5 6-4.5 8.5s4.5 4.5 4.5 8.5h-9c0-4 4.5-6 4.5-8.5S7.5 7.5 7.5 3.5z" fill="#e9dcb8" fill-opacity=".3" ' + OUT + '/>' +
    '<path d="M9.6 7.5h4.8L12 10.8zM8.8 19.6c.6-2 2.2-3 3.2-3.5 1 .5 2.6 1.5 3.2 3.5z" fill="currentColor"/>' +
    '<path d="M6 2.6h12M6 21.4h12" stroke="#a37b45" stroke-width="2.2" stroke-linecap="round"/>',
  flag:
    '<path d="M5.5 22V2.5" stroke="#5a4028" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M6.5 3.5h12l-3 4 3 4h-12z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M6.5 7.5h9l3 4h-12z" ' + SH + '/>',
  pointer:
    '<path d="M5 2.5 19.5 13l-6.5 1 3.5 6.8-2.6 1.3-3.4-6.9L5.5 19z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M12.2 14.8 10.5 15.2 14 22.1l1.3-.6z" ' + SH + '/>',
  chart:
    '<rect x="4.5" y="13" width="4" height="7.5" fill="currentColor" ' + OUT + '/>' +
    '<rect x="10" y="8" width="4" height="12.5" fill="currentColor" ' + OUT + '/>' +
    '<rect x="15.5" y="4" width="4" height="16.5" fill="currentColor" ' + OUT + '/>' +
    '<path d="M6.5 13h2v7.5h-2zM12 8h2v12.5h-2zM17.5 4h2v16.5h-2z" ' + SH + '/>' +
    '<path d="M2.5 21h19" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  trash:
    '<path d="M6 7.5h12l-1 14H7z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M12 7.5h6l-1 14h-5z" ' + SH + '/>' +
    '<path d="M4 6.2h16M9.5 6V3.5h5V6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
    '<path d="M10 10.5v8m4-8v8" stroke="#000" stroke-opacity=".35" stroke-width="1.4"/>',
  lock:
    '<path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.2"/>' +
    '<rect x="5" y="10.5" width="14" height="11" rx="1.5" fill="currentColor" ' + OUT + '/>' +
    '<circle cx="12" cy="15.2" r="1.6" fill="#000" fill-opacity=".5"/>' +
    '<path d="M12 16v2.6" stroke="#000" stroke-opacity=".5" stroke-width="1.5"/>',
  stop:
    '<path d="M8 2.5h8L21.5 8v8L16 21.5H8L2.5 16V8z" fill="#c8513d" ' + OUT + '/>' +
    '<path d="M7.5 9.5h9v5h-9z" fill="#f4e8c8"/>',
  windmill:
    '<path d="M9.5 21.5 10.6 11h2.8l1.1 10.5z" fill="#c9a774" ' + OUT + '/>' +
    '<g fill="currentColor" ' + OUT + '>' +
    [45, 135, 225, 315].map(a => '<rect x="10.8" y="2" width="2.4" height="8.5" transform="rotate(' + a + ' 12 10.5)"/>').join("") +
    '</g><circle cx="12" cy="10.5" r="1.6" fill="#5a3d24"/>' +
    '<path d="M11 21.5v-3a1 1 0 0 1 2 0v3z" fill="#3a2a1a"/>',
  axe:
    '<path d="M15 3.5 5 21" stroke="#9a7148" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M12.8 4.2c3-2.2 7-2 9.2.6-2 .6-3.8 2.2-4.3 5.6-1.9-.5-3.7-1.6-4.9-3z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M14 5c2-1.3 4.5-1.5 6.5-.5" ' + SHINE + '/>',
  pickaxe:
    '<path d="M5 21 15.5 7.5" stroke="#9a7148" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M3.5 7.5c4.5-4.8 11.5-5.6 17.5-2.4-3.1-.3-6.6.4-9.6 2.1l1.4 1.6-1.8 1.6-1.5-1.6C7.5 8.7 5.4 8.2 3.5 7.5z" fill="currentColor" ' + OUT + '/>',
  sword:
    '<path d="M19.5 2.5 21.5 4.5 10 16l-2-2z" fill="#dfe3e6" ' + OUT + '/>' +
    '<path d="M19.5 2.5 21.5 4.5 10 16z" ' + SH + '/>' +
    '<path d="M5.5 12.5l6 6M6.6 18.8l-3 3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M4.5 19.5l-2 2" stroke="#7a5432" stroke-width="2.6" stroke-linecap="round"/>' +
    '<path d="M11.4 8.6l5.6-5.6" ' + SHINE + '/>',
  bow:
    '<path d="M3 12h15.5" stroke="#c9a46b" stroke-width="1.5"/>' +
    '<path d="M18 9.6 22 12l-4 2.4z" fill="#cfd4d8" ' + OUT + '/>' +
    '<path d="M3 12l-1.5-2M3 12l-1.5 2M5 12l-1.5-2M5 12l-1.5 2" stroke="#f1e7cf" stroke-width="1.1"/>' +
    '<path d="M8.5 2c7.5 3.2 7.5 16.8 0 20" fill="none" stroke="#8a6238" stroke-width="2.6" stroke-linecap="round"/>' +
    '<path d="M8.5 2c7.5 3.2 7.5 16.8 0 20" fill="none" stroke="#c99a5b" stroke-width=".9" stroke-linecap="round"/>' +
    '<path d="M8.5 2v20" stroke="#efe3c4" stroke-width=".9"/>',
  spear:
    '<path d="M3.5 20.5 18.5 5.5" stroke="#8a6238" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M17 4.5 22 2l-2.5 5z" fill="#dfe3e6" ' + OUT + '/>' +
    '<path d="M16 8.5l1.5-3.5 2 2z" fill="currentColor"/>' +
    '<circle cx="8" cy="15.5" r="4.6" fill="currentColor" ' + OUT + '/><circle cx="8" cy="15.5" r="1.4" fill="#e8c27a"/>',
  javelin:
    '<path d="M2.5 19 19.5 6" stroke="#9a7148" stroke-width="1.7" stroke-linecap="round"/>' +
    '<path d="M19 4.6 22.5 3.8 21 7.2z" fill="#dfe3e6" ' + OUT + '/>' +
    '<path d="M4.5 21.5 17.5 11" stroke="#9a7148" stroke-width="1.7" stroke-linecap="round"/>' +
    '<path d="M17 9.6l3.4-.8-1.4 3.4z" fill="currentColor" ' + OUT + '/>',
  cubo: // V162: Quinteto do Cubo — cubo de cristal com a esfera de luz dentro
    '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z" fill="#bfe8ff" fill-opacity=".28" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z" fill="none" stroke="#dff6ff" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M3.5 7 12 11.5 20.5 7M12 11.5v10" stroke="#9fe8ff" stroke-width=".9"/>' +
    '<path d="M4.6 7.6 12 3.6" stroke="#ff8ae0" stroke-width=".6" stroke-opacity=".8"/>' +
    '<circle cx="12" cy="12" r="4.2" fill="#7fe0ff" fill-opacity=".45"/><circle cx="12" cy="12" r="2.6" fill="#ffffff"/>' +
    '<circle cx="12" cy="12" r="1.1" fill="#050407"/><path d="M8.6 12.8c1.6.9 5.2.9 6.8-.2" stroke="#8c62bc" stroke-width=".8" fill="none"/>',
  trovao: // V164: Fúria de Thor — o martelo com o raio
    '<circle cx="12" cy="10" r="8.8" fill="#7fd8ff" fill-opacity=".22"/><path d="M3.2 6.5 1.6 9.2l2 .4-1.2 2.6M20.8 6.5l1.6 2.7-2 .4 1.2 2.6" stroke="#bff3ff" stroke-width="1" fill="none" stroke-linejoin="round"/><path d="M10.7 11.5h2.6v8.2h-2.6z" fill="#7a4a26" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M10.7 11.5h2.6v8.2h-2.6z" fill="#8a5a30"/><path d="M10.7 13.4l2.6 1.2M10.7 15.8l2.6 1.2M10.7 18.2l2.6 1.1" stroke="#4a2c14" stroke-width=".7"/><circle cx="12" cy="21" r="1.5" fill="#c9a24a" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="12" cy="21" r="1.5" fill="#e3bc5c"/><path d="M4.6 4.2h14.8l.8 1v5.4l-.8 1H4.6l-.8-1V5.2z" fill="#7d8a99" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M4.6 4.2h14.8l.8 1v5.4l-.8 1H4.6l-.8-1V5.2z" fill="#8f9cab"/><path d="M4.4 5h15.2v1.4H4.4z" fill="#c3ccd6"/><path d="M4.4 9.6h15.2v1.2H4.4z" fill="#5f6b78"/><path d="M13.2 4.6 10.4 8.4h2.4l-1.6 3.4 4.3-4.9h-2.5l1.6-2.3z" fill="#fff6a8" stroke="#ffd23a" stroke-width=".5" stroke-linejoin="round"/>',
  geada: // V164: Guarda de Niflheim — o cristal de gelo
    '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z" fill="#bfe8ff" fill-opacity=".22"/><g stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M12 6.2 9.8 4.4M12 6.2l2.2-1.8M12 17.8l-2.2 1.8M12 17.8l2.2 1.8M6.9 9l-.5-2.8M6.9 9l-2.7 1M17.1 15l.5 2.8M17.1 15l2.7-1M6.9 15l-2.7-1M6.9 15l-.5 2.8M17.1 9l2.7 1M17.1 9l.5-2.8"/></g><g stroke="#e6fbff" stroke-width="1.1" fill="none" stroke-linecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M12 6.2 9.8 4.4M12 6.2l2.2-1.8M12 17.8l-2.2 1.8M12 17.8l2.2 1.8M6.9 9l-.5-2.8M6.9 9l-2.7 1M17.1 15l.5 2.8M17.1 15l2.7-1M6.9 15l-2.7-1M6.9 15l-.5 2.8M17.1 9l2.7 1M17.1 9l.5-2.8"/></g><path d="M12 8.6 15 10.3v3.4L12 15.4 9 13.7v-3.4z" fill="#7fe0ff" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M12 8.6 15 10.3v3.4L12 15.4 9 13.7v-3.4z" fill="#8fe6ff"/><path d="M12 8.6 15 10.3 12 12 9 10.3z" fill="#e8fbff"/><path d="M12 12v3.4" stroke="#4fb6e6" stroke-width=".6"/>',
  arvore: // V164: Völvas de Yggdrasil — a árvore do mundo e suas raízes
    '<circle cx="12" cy="11" r="9" fill="#8cff9a" fill-opacity=".16"/><path d="M10.6 12.5c0 3-1 5.2-3.6 6.6M13.4 12.5c0 3 1 5.2 3.6 6.6M11.3 15c-.4 2.6-2.4 4.5-5.5 4.9M12.7 15c.4 2.6 2.4 4.5 5.5 4.9M12 14v7" stroke="#1a1410" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M10.6 12.5c0 3-1 5.2-3.6 6.6M13.4 12.5c0 3 1 5.2 3.6 6.6M11.3 15c-.4 2.6-2.4 4.5-5.5 4.9M12.7 15c.4 2.6 2.4 4.5 5.5 4.9M12 14v7" stroke="#9a6a3a" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M10.2 9h3.6l-.4 6h-2.8z" fill="#8a5a30" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M10.2 9h3.6l-.4 6h-2.8z" fill="#8a5a30"/><path d="M12.6 9.5v5" stroke="#5c3a1c" stroke-width=".6"/><path d="M12 2.2c2.4 0 3.9 1.3 4.4 2.8 2 .2 3.4 1.6 3.4 3.4 0 1.9-1.6 3.3-3.6 3.3H7.8c-2 0-3.6-1.4-3.6-3.3 0-1.8 1.4-3.2 3.4-3.4.5-1.5 2-2.8 4.4-2.8z" fill="#3f9a48" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M12 2.2c2.4 0 3.9 1.3 4.4 2.8 2 .2 3.4 1.6 3.4 3.4 0 1.9-1.6 3.3-3.6 3.3H7.8c-2 0-3.6-1.4-3.6-3.3 0-1.8 1.4-3.2 3.4-3.4.5-1.5 2-2.8 4.4-2.8z" fill="#3f9a48"/><path d="M7.4 6.4c.6-1.6 2.4-2.8 4.6-2.8 1.6 0 2.8.6 3.5 1.6" stroke="#9cea7a" stroke-width="1" fill="none" stroke-linecap="round"/><circle cx="9" cy="8.6" r=".9" fill="#c8ff9a"/><circle cx="15.4" cy="8.2" r=".9" fill="#c8ff9a"/><circle cx="12.2" cy="6.4" r=".8" fill="#e8ffc8"/><circle cx="6.2" cy="19.6" r=".8" fill="#b6ff8a"/><circle cx="17.8" cy="19.6" r=".8" fill="#b6ff8a"/><circle cx="12" cy="21" r=".8" fill="#b6ff8a"/>',
  mare: // V164: Ondas de Ægir — a onda que arrasta
    '<circle cx="12" cy="12" r="9" fill="#5fc8ff" fill-opacity=".18"/><path d="M2.5 19.5c2.2-7.5 6.2-14 12.4-14 3.6 0 5.8 2.4 5.8 5 0 2.4-1.8 3.8-3.7 3.8-1.6 0-2.7-1.1-2.7-2.4 0-1.2.9-1.9 1.9-1.9-1.6-1.2-5 .2-6.6 4.6-.8 2.2-1.2 3.6-1.6 4.9z" fill="#2a7fd0" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M2.5 19.5c2.2-7.5 6.2-14 12.4-14 3.6 0 5.8 2.4 5.8 5 0 2.4-1.8 3.8-3.7 3.8-1.6 0-2.7-1.1-2.7-2.4 0-1.2.9-1.9 1.9-1.9-1.6-1.2-5 .2-6.6 4.6-.8 2.2-1.2 3.6-1.6 4.9z" fill="#2a7fd0"/><path d="M5.2 17.6c1.6-5.6 4.6-10.2 9.4-10.6" stroke="#6fc8ff" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M14.9 5.5c3.6 0 5.8 2.4 5.8 5 0 2.4-1.8 3.8-3.7 3.8" stroke="#eafaff" stroke-width="1.3" fill="none" stroke-linecap="round"/><circle cx="19.6" cy="15.6" r=".9" fill="#eafaff"/><circle cx="21" cy="13.6" r=".6" fill="#eafaff"/><path d="M1.8 21.2c1.6-1 3-1 4.6 0s3 1 4.6 0 3-1 4.6 0 3 1 4.6 0 1.6-.5 2-.2" stroke="#1a1410" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M1.8 21.2c1.6-1 3-1 4.6 0s3 1 4.6 0 3-1 4.6 0 3 1 4.6 0 1.6-.5 2-.2" stroke="#9fe0ff" stroke-width="1.1" fill="none" stroke-linecap="round"/>',
  chama: // V164: Chamas de Surtr — a espada de fogo
    '<circle cx="12.5" cy="11" r="9" fill="#ff9a3a" fill-opacity=".2"/><path d="M16.8 2.2c.6 2.2 3.4 3 2.6 6 1-.3 1.6-1.2 1.6-1.2.8 2.6-.4 5.4-2.8 6.6 1.2-2-.2-3.4-.8-4.2-.2 1.6-1.4 2.4-2.4 2.8.8-2-.4-3.6.2-5.6.4-1.6 1.6-2.6 1.6-4.4z" fill="#ff6a1a" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M16.8 2.2c.6 2.2 3.4 3 2.6 6 1-.3 1.6-1.2 1.6-1.2.8 2.6-.4 5.4-2.8 6.6 1.2-2-.2-3.4-.8-4.2-.2 1.6-1.4 2.4-2.4 2.8.8-2-.4-3.6.2-5.6.4-1.6 1.6-2.6 1.6-4.4z" fill="#ff6a1a"/><path d="M17.4 6.4c.4 1.4 1.6 2 1.2 3.8-.6-.8-1.2-1-1.6-1.2 0 1-.6 1.6-1.2 2 .2-1.6-.2-2.4.4-3.6z" fill="#ffd23a"/><path d="M6.2 17.8 17.6 6.4l1 .1.1 1L7.3 18.9z" fill="#ffcf5a" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M6.2 17.8 17.6 6.4l1 .1.1 1L7.3 18.9z" fill="#ffb03a"/><path d="M6.6 18.2 18.1 6.7" stroke="#fff3b0" stroke-width=".8"/><path d="M4.2 15.4l4.6 4.6" stroke="#1a1410" stroke-width="3" stroke-linecap="round"/><path d="M4.2 15.4l4.6 4.6" stroke="#6a6f78" stroke-width="1.4" stroke-linecap="round"/><path d="M5.4 19l-2.6 2.6" stroke="#1a1410" stroke-width="3.2" stroke-linecap="round"/><path d="M5.4 19l-2.6 2.6" stroke="#7a4a26" stroke-width="1.6" stroke-linecap="round"/><circle cx="2.4" cy="22" r="1.1" fill="#e3bc5c" stroke="#1a1410" stroke-width=".9"/><circle cx="9.6" cy="11.6" r=".7" fill="#ffd23a"/><circle cx="12.6" cy="16.2" r=".6" fill="#ffd23a"/><circle cx="8" cy="13.6" r=".5" fill="#ff8a2a"/>',
  ingCasca: // V164: ingrediente do Comandante — casca de árvore enrolada
    '<circle cx="12" cy="12" r="9" fill="#e0b070" fill-opacity=".14"/><path d="M4 8.5c2.6-3 9.6-4.4 15-2.2 1.4.6 1.6 2.2.4 3L18 10.3l1.2 2c.8 1.4 0 2.8-1.6 3.2-5 1.4-10.6.8-13.4-1.6-1.4-1.2-1.4-3.6-.2-5.4z" fill="#8a5a30" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M4 8.5c2.6-3 9.6-4.4 15-2.2 1.4.6 1.6 2.2.4 3L18 10.3l1.2 2c.8 1.4 0 2.8-1.6 3.2-5 1.4-10.6.8-13.4-1.6-1.4-1.2-1.4-3.6-.2-5.4z" fill="#8a5a30"/><path d="M5.6 9.6c3.6-1.8 8.6-2.2 12.2-1.2" stroke="#b98250" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M5.2 12.6c3.8 1.2 8.4 1.2 12 .2" stroke="#5a3418" stroke-width="1" fill="none" stroke-linecap="round"/><path d="M8 10.4l.8 2M11.6 9.8l.6 2.4M15 9.6l.4 2.2" stroke="#5a3418" stroke-width=".8" stroke-linecap="round"/><path d="M3.6 14.4c-.6 2.2.6 3.8 2.6 4.2 1.4.2 2.4-.6 2.4-1.8 0-1-.8-1.6-1.8-1.4" fill="#c08a54" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M3.6 14.4c-.6 2.2.6 3.8 2.6 4.2 1.4.2 2.4-.6 2.4-1.8 0-1-.8-1.6-1.8-1.4" fill="#c08a54"/><path d="M5 16.4c.4.8 1.4 1 2 .6" stroke="#6a4020" stroke-width=".8" fill="none" stroke-linecap="round"/><circle cx="16.6" cy="7.4" r="1.3" fill="#7fc24a" stroke="#1a1410" stroke-width=".8"/><circle cx="18.4" cy="8.4" r=".9" fill="#a6e06a" stroke="#1a1410" stroke-width=".7"/>',
  ingErvas: // V164: ingrediente do Comandante — maço de ervas
    '<circle cx="12" cy="12" r="9" fill="#9cff8a" fill-opacity=".14"/><path d="M12 21V11M12 21l-3.4-9M12 21l3.4-9" stroke="#1a1410" stroke-width="2.6" stroke-linecap="round"/><path d="M12 21V11M12 21l-3.4-9M12 21l3.4-9" stroke="#5e8a32" stroke-width="1.1" stroke-linecap="round"/><path d="M12 2.6c2 1.8 2.6 4.4 0 8.6-2.6-4.2-2-6.8 0-8.6z" fill="#4fa83e" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M12 2.6c2 1.8 2.6 4.4 0 8.6-2.6-4.2-2-6.8 0-8.6z" fill="#4fa83e"/><path d="M12 4.2v6" stroke="#9ce06a" stroke-width=".8" stroke-linecap="round"/><path d="M5.2 4.8c2.6.6 4.2 2.8 3.4 7.6-3.4-2.6-4-5-3.4-7.6z" fill="#3f9a48" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M5.2 4.8c2.6.6 4.2 2.8 3.4 7.6-3.4-2.6-4-5-3.4-7.6z" fill="#3f9a48"/><path d="M6.2 6.2l2 5" stroke="#9ce06a" stroke-width=".8" stroke-linecap="round"/><path d="M18.8 4.8c-2.6.6-4.2 2.8-3.4 7.6 3.4-2.6 4-5 3.4-7.6z" fill="#3f9a48" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M18.8 4.8c-2.6.6-4.2 2.8-3.4 7.6 3.4-2.6 4-5 3.4-7.6z" fill="#3f9a48"/><path d="M17.8 6.2l-2 5" stroke="#9ce06a" stroke-width=".8" stroke-linecap="round"/><path d="M3.2 10.4c2.2-.6 4.4.4 5.4 3.4-2.8.4-4.6-.6-5.4-3.4z" fill="#5cb84a" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M3.2 10.4c2.2-.6 4.4.4 5.4 3.4-2.8.4-4.6-.6-5.4-3.4z" fill="#5cb84a"/><path d="M20.8 10.4c-2.2-.6-4.4.4-5.4 3.4 2.8.4 4.6-.6 5.4-3.4z" fill="#5cb84a" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M20.8 10.4c-2.2-.6-4.4.4-5.4 3.4 2.8.4 4.6-.6 5.4-3.4z" fill="#5cb84a"/><circle cx="12" cy="3.2" r=".9" fill="#f0f08a"/><circle cx="5.4" cy="5" r=".7" fill="#f6b6e8"/><circle cx="18.6" cy="5" r=".7" fill="#f6b6e8"/><path d="M9.8 15.2h4.4l-.4 2.4H10.2z" fill="#c99a52" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M9.8 15.2h4.4l-.4 2.4H10.2z" fill="#c99a52"/><path d="M10 16.4h4" stroke="#8a6230" stroke-width=".6"/>',
  ingOuro: // V164: ingrediente do Comandante — saquinho e monte de pó de ouro
    '<circle cx="12" cy="13" r="9" fill="#ffd86a" fill-opacity=".16"/><path d="M5.6 9.4c0-2 1.6-3.6 3.2-4.4l-.8-1.6c1.2-.6 3.6-.6 4.8 0L12 5c1.6.8 3.2 2.4 3.2 4.4 0 2.4-2.2 3.8-4.8 3.8S5.6 11.8 5.6 9.4z" fill="#a8743c" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M5.6 9.4c0-2 1.6-3.6 3.2-4.4l-.8-1.6c1.2-.6 3.6-.6 4.8 0L12 5c1.6.8 3.2 2.4 3.2 4.4 0 2.4-2.2 3.8-4.8 3.8S5.6 11.8 5.6 9.4z" fill="#a8743c"/><path d="M8 5.2c1.4.6 3.4.6 4.8 0" stroke="#5a3418" stroke-width=".9" fill="none"/><path d="M7.4 8.2c.4-1.2 1.2-2 2.2-2.4" stroke="#d8a868" stroke-width=".9" fill="none" stroke-linecap="round"/><path d="M3.4 20.2c1.6-4.4 5.4-7.6 9.6-7.6s8 3.2 9.6 7.6z" fill="#e0a830" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M3.4 20.2c1.6-4.4 5.4-7.6 9.6-7.6s8 3.2 9.6 7.6z" fill="#e0a830"/><path d="M7.2 18.4c1.4-2.6 3.6-4.2 6-4.4" stroke="#fff0a0" stroke-width="1.1" fill="none" stroke-linecap="round"/><circle cx="10" cy="17.6" r=".7" fill="#fff6c8"/><circle cx="14.6" cy="16.6" r=".6" fill="#fff6c8"/><circle cx="17.4" cy="18.8" r=".6" fill="#fff6c8"/><circle cx="12.4" cy="19.2" r=".5" fill="#a87a1a"/><path d="M19 6.2v3.2M17.4 7.8h3.2" stroke="#fff3a0" stroke-width="1" stroke-linecap="round"/><path d="M21 11.4v1.8M20.1 12.3h1.8" stroke="#fff3a0" stroke-width=".8" stroke-linecap="round"/>',
  ingFungo: // V164: ingrediente do Comandante — cogumelos que brilham na pedra
    '<circle cx="12" cy="12" r="9" fill="#c8b8ff" fill-opacity=".16"/><path d="M2.8 20.6c.4-2.6 2.4-4.4 5-4.6 1.6-1.6 4.4-2 6.6-1.4 2.6-.4 5.4 1.4 6.8 4.2l.2 1.8z" fill="#7c7a8a" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M2.8 20.6c.4-2.6 2.4-4.4 5-4.6 1.6-1.6 4.4-2 6.6-1.4 2.6-.4 5.4 1.4 6.8 4.2l.2 1.8z" fill="#7c7a8a"/><path d="M5 18.4c1-.8 2.2-1.2 3.4-1.2M13.6 16.2c1.2-.2 2.4 0 3.6.8" stroke="#a8a6b8" stroke-width=".9" fill="none" stroke-linecap="round"/><path d="M9.4 16V11.6M15.6 15.4V13" stroke="#1a1410" stroke-width="3.2" stroke-linecap="round"/><path d="M9.4 16V11.6M15.6 15.4V13" stroke="#e8e0f4" stroke-width="1.6" stroke-linecap="round"/><path d="M3.8 11.8c0-4 2.6-7.2 5.6-7.2s5.6 3.2 5.6 7.2c-1.6.6-3.6.8-5.6.8s-4-.2-5.6-.8z" fill="#8e6ad8" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M3.8 11.8c0-4 2.6-7.2 5.6-7.2s5.6 3.2 5.6 7.2c-1.6.6-3.6.8-5.6.8s-4-.2-5.6-.8z" fill="#8e6ad8"/><path d="M5.6 9.4c.6-2 1.8-3.4 3.4-3.8" stroke="#c8b0ff" stroke-width="1" fill="none" stroke-linecap="round"/><circle cx="7.4" cy="8.8" r=".9" fill="#e8dcff"/><circle cx="11.2" cy="7.6" r=".8" fill="#e8dcff"/><circle cx="10.4" cy="10.6" r=".6" fill="#e8dcff"/><path d="M12.8 13.4c0-2.4 1.2-4.2 2.8-4.2s2.8 1.8 2.8 4.2c-.8.4-1.8.5-2.8.5s-2-.1-2.8-.5z" fill="#5ec8d8" stroke="#1a1410" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M12.8 13.4c0-2.4 1.2-4.2 2.8-4.2s2.8 1.8 2.8 4.2c-.8.4-1.8.5-2.8.5s-2-.1-2.8-.5z" fill="#5ec8d8"/><circle cx="15" cy="11" r=".6" fill="#e0fbff"/><circle cx="16.6" cy="12.2" r=".5" fill="#e0fbff"/><circle cx="19.4" cy="7.2" r=".7" fill="#d8c8ff"/><circle cx="20.6" cy="10.2" r=".5" fill="#9ef0ff"/><circle cx="3.2" cy="6.4" r=".5" fill="#d8c8ff"/>',
  horse:
    '<path d="M4 21v-5.5c0-3 1.5-5 4-6l3-1L14.5 3l1.2 2.5 3.3 3.8 1.5 3.7-2 1.3-3-2-1.5 2.2V21h-2.5v-4.5H8.5V21z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M14.5 3l1.2 2.5L13 9l-2-.5z" fill="#2a1d14" fill-opacity=".6"/>' +
    '<circle cx="16.4" cy="8" r=".8" fill="#1a120b"/>',
  knight:
    '<path d="M6 22v-3.5C6 15.5 8.5 14 12 14s6 1.5 6 4.5V22z" fill="#9da3a8" ' + OUT + '/>' +
    '<path d="M7 3.5h10v9.5H7z" fill="#b9bfc4" ' + OUT + '/>' +
    '<path d="M7 8h10" stroke="#2a2d30" stroke-width="1.6"/><path d="M12 8v5" stroke="#2a2d30" stroke-width=".9"/>' +
    '<path d="M10 3.5 12 .8l2 2.7z" fill="currentColor"/>' +
    '<path d="M6 18h12" stroke="currentColor" stroke-width="2.2"/>',
  cannon:
    '<path d="M3 16 18.5 8.5l2 4L5 19z" fill="#b07a3a" ' + OUT + '/>' +
    '<path d="M3 16 18.5 8.5l.7 1.4L3.7 17.4z" fill="#e0a95a"/>' +
    '<ellipse cx="19.8" cy="10.5" rx="1.4" ry="2.4" transform="rotate(-25 19.8 10.5)" fill="#1a120b"/>' +
    '<circle cx="9" cy="18" r="4" fill="#7a5432" ' + OUT + '/><circle cx="9" cy="18" r="1.2" fill="#8d9196"/>' +
    '<circle cx="21" cy="20" r="1.8" fill="#1c1a18"/>',
  tower:
    '<path d="M7 22V8h10v14z" fill="#a39c88" ' + OUT + '/>' +
    '<path d="M12 8h5v14h-5z" ' + SH + '/>' +
    '<path d="M5 8V4h2.5v1.8h2.2V4h4.6v1.8h2.2V4H19v4z" fill="#8a6a42" ' + OUT + '/>' +
    '<path d="M11 13h2v4h-2z" fill="#1e1a14"/><path d="M7 13h10M7 18h10" stroke="#5e594c" stroke-opacity=".6"/>' +
    '<path d="M12 4V.8" stroke="#4a3420" stroke-width="1.1"/><path d="M12.2 1h3.6l-1 1.2 1 1.2h-3.6z" fill="currentColor"/>',
  stable:
    '<path d="M2.5 21.5V11h19v10.5z" fill="#b08a5a" ' + OUT + '/>' +
    '<path d="M12 11h9.5v10.5H12z" ' + SH + '/>' +
    '<path d="M1.5 11.5 6 5.5h12l4.5 6z" fill="#d1ad5e" ' + OUT + '/>' +
    '<path d="M5 21.5v-6h5v6zM14 21.5v-6h5v6z" fill="#5a3e24" ' + OUT + '/>' +
    '<path d="M5 15.5l5 6M10 15.5l-5 6M14 15.5l5 6M19 15.5l-5 6" stroke="#8a6a42" stroke-width=".8"/>' +
    '<path d="M9.5 8.6a2.5 2.5 0 0 1 5 0" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  foundry:
    '<path d="M16 9V2.5h3.5V11" fill="#7a6e60" ' + OUT + '/>' +
    '<path d="M2.5 21.5V11h19v10.5z" fill="#8d877a" ' + OUT + '/>' +
    '<path d="M12 11h9.5v10.5H12z" ' + SH + '/>' +
    '<path d="M1.5 11.5 5.5 7h13l4 4.5z" fill="#5a4a3e" ' + OUT + '/>' +
    '<path d="M6 21.5v-5h5v5z" fill="#2a1a10"/><path d="M7 21.5v-2.5h3v2.5z" fill="#ff9a3a"/>' +
    '<circle cx="16.5" cy="17.5" r="2.2" fill="currentColor" ' + OUT + '/>' +
    '<path d="M17.7 2c-1.5-1 .5-1.6-.5-2.5" stroke="#bbb" stroke-opacity=".6" fill="none"/>',
  wheat:
    '<path d="M12 22V9" stroke="#a8822f" stroke-width="1.4"/><path d="M7 22l3-8M17 22l-3-8" stroke="#a8822f" stroke-width="1.2"/>' +
    [[12, 3.5], [12, 7], [12, 10.5]].map(([x, y]) => '<ellipse cx="' + (x - 1.8) + '" cy="' + y + '" rx="1.7" ry="2.6" transform="rotate(-25 ' + (x - 1.8) + ' ' + y + ')" fill="currentColor" ' + OUT + '/>' +
      '<ellipse cx="' + (x + 1.8) + '" cy="' + y + '" rx="1.7" ry="2.6" transform="rotate(25 ' + (x + 1.8) + ' ' + y + ')" fill="currentColor" ' + OUT + '/>').join("") +
    '<path d="M12 1.2v2.2" stroke="currentColor" stroke-width="1.2"/>' +
    '<ellipse cx="7.5" cy="12.5" rx="1.4" ry="2.2" transform="rotate(-20 7.5 12.5)" fill="currentColor" ' + OUT + '/>' +
    '<ellipse cx="16.5" cy="12.5" rx="1.4" ry="2.2" transform="rotate(20 16.5 12.5)" fill="currentColor" ' + OUT + '/>',
  palisade:
    [3, 7.5, 12, 16.5].map((x, i) => '<path d="M' + x + ' 22V' + (7 + (i % 2) * 2) + 'l2.25-3.5 2.25 3.5V22z" fill="' + ["#9a7148", "#8a6238", "#a87d52", "#7a5432"][i] + '" ' + OUT + '/>').join("") +
    '<path d="M2 14h20" stroke="#4a3420" stroke-width="1.5"/>',
  wall:
    '<path d="M2 22V9h4V6h3v3h6V6h3v3h4v13z" fill="#a8a08a" ' + OUT + '/>' +
    '<path d="M12 9h3V6h3v3h4v13H12z" ' + SH + '/>' +
    '<path d="M2 13.5h20M2 18h20M7 9v4.5M17 9v4.5M12 13.5V18M7 18v4M17 18v4" stroke="#5e594c" stroke-opacity=".75" stroke-width=".9"/>',
  catapult:
    '<path d="M3 18.5h18l-1.5-3h-15z" fill="#7a5432" ' + OUT + '/>' +
    '<path d="M11 15.5 8 10M13 15.5l3-5.5" stroke="#5a3d24" stroke-width="1.6"/>' +
    '<path d="M12 12 19.5 3" stroke="#8a6238" stroke-width="2" stroke-linecap="round"/>' +
    '<circle cx="20" cy="3.6" r="2.2" fill="currentColor" ' + OUT + '/>' +
    '<circle cx="7" cy="19.5" r="2.6" fill="#6e4a2a" ' + OUT + '/><circle cx="17" cy="19.5" r="2.6" fill="#6e4a2a" ' + OUT + '/>',
  lumbercamp:
    '<path d="M2.5 9.5 12 4l9.5 5.5-1 1.5L12 6.5 3.5 11z" fill="#9a6a3e" ' + OUT + '/>' +
    '<path d="M4 10.5v8M20 10.5v8" stroke="#5e4329" stroke-width="1.8"/>' +
    [[7.5, 17.5], [12, 17.5], [16.5, 17.5], [9.75, 13.6], [14.25, 13.6]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="2.3" fill="#d9b27a" ' + OUT + '/><circle cx="' + x + '" cy="' + y + '" r="1" fill="none" stroke="#a8834e" stroke-width=".7"/>').join("") +
    '<path d="M2 21h20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  quarry:
    '<path d="M2.5 9.5 12 4l9.5 5.5-1 1.5L12 6.5 3.5 11z" fill="#6e7680" ' + OUT + '/>' +
    '<path d="M4 10.5v8M20 10.5v8" stroke="#5e4329" stroke-width="1.8"/>' +
    '<path d="M6 19.5v-4h5v4zM11.5 19.5v-4h5v4zM8.7 15.3v-3.8h5v3.8z" fill="#b7b3a6" ' + OUT + '/>' +
    '<path d="M11.5 15.5h5v1.2h-5zM6 15.5h5v1.2H6z" fill="#fff" fill-opacity=".3"/>' +
    '<path d="M2 21h20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  sanctuary:
    '<path d="M4 21V11h6v10z" fill="#9a9488" ' + OUT + '/>' +
    '<path d="M3 11.5 7 4l4 7.5z" fill="#7b4fc2" ' + OUT + '/>' +
    '<circle cx="7" cy="3.4" r="1.4" fill="#ffe27a" ' + OUT + '/>' +
    '<path d="M10 21v-7h10v7z" fill="#c9c0ae" ' + OUT + '/>' +
    '<path d="M9 14.5 15 10l6 4.5z" fill="#3f9a55" ' + OUT + '/>' +
    '<path d="M14.2 15.5h1.6v1.6h1.6v1.6h-1.6v1.6h-1.6v-1.6h-1.6v-1.6h1.6z" fill="#fff"/>' +
    '<path d="M2 21h20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  mine:
    '<path d="M3 20c1-6 4.5-10 9-10s8 4 9 10z" fill="#7d6646" ' + OUT + '/>' +
    '<path d="M8.5 20v-6.5h7V20z" fill="#1b1410"/>' +
    '<path d="M7.5 20v-7.5M16.5 20v-7.5" stroke="#6b4a2a" stroke-width="1.8"/><path d="M6 12.5h12" stroke="#8a6238" stroke-width="2"/>' +
    '<circle cx="5.5" cy="18.5" r="1.6" fill="#f3cf5a" ' + OUT + '/><circle cx="19" cy="18.8" r="1.4" fill="#f3cf5a" ' + OUT + '/>' +
    '<path d="M2 21h20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  shield:
    '<path d="M12 2.5 20 5.5v6c0 5-3.4 8.7-8 10-4.6-1.3-8-5-8-10v-6z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M12 2.5 20 5.5v6c0 5-3.4 8.7-8 10z" ' + SH + '/>' +
    '<path d="M12 5.5v13M7 10.5h10" stroke="#e8c27a" stroke-width="1.6" stroke-linecap="round"/>' +
    '<path d="M6 6.8 12 4.6" ' + SHINE + '/>',
  barracks:
    '<path d="M2.5 21.5V11h19v10.5z" fill="#9a7448" ' + OUT + '/>' +
    '<path d="M12 11h9.5v10.5H12z" ' + SH + '/>' +
    '<path d="M1.5 11.5 5 6h14l3.5 5.5z" fill="#6e7680" ' + OUT + '/>' +
    '<path d="M9.5 21.5v-5a2.5 2.5 0 0 1 5 0v5z" fill="#3f2c1c" ' + OUT + '/>' +
    '<path d="M18 6V1.5" stroke="#4a3420" stroke-width="1.3"/><path d="M18.3 1.6h4.2l-1 1.5 1 1.5h-4.2z" fill="currentColor"/>' +
    '<circle cx="5.8" cy="15.5" r="1.9" fill="currentColor" ' + OUT + '/><circle cx="18.2" cy="15.5" r="1.9" fill="currentColor" ' + OUT + '/>',
  wolf:
    '<path d="M3 20.5 5 12l3-3 1-5.5 3 3.5h3l3-3.5 1 5.5 3 3 1.5 4-4 1.5-2 3.5z" fill="#8a8c8d" ' + OUT + '/>' +
    '<path d="M12 7h3l3-3.5 1 5.5 3 3 1.5 4-4 1.5-2 3.5H12z" ' + SH + '/>' +
    '<path d="M9.5 11.5l1.8.8M16.8 11.5l-1.8.8" stroke="#f2c94c" stroke-width="1.4" stroke-linecap="round"/>' +
    '<path d="M11.8 15.5h2.6l-1.3 1.6z" fill="#1a1a1a"/>',
  sheep:
    '<path d="M18.5 15.5v4.5M15.5 16v4.5M8 16v4.5M5 15.5v4.5" stroke="#3b3330" stroke-width="1.8" stroke-linecap="round"/>' +
    '<path d="M4 13.5c-1.6-.4-2.2-2.4-1-3.6-.6-1.8 1-3.4 2.7-2.8.6-1.7 3-2.2 4.2-.8 1.2-1.3 3.4-1 4.2.6 1.8-.5 3.4 1 3 2.8 1.4.8 1.4 3-.1 3.7.2 1.7-1.5 3-3.1 2.5-1 1.3-3 1.4-4.1.2-1.2 1.2-3.3 1-4.1-.4-1.5.3-2.8-.7-1.7-2.2z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M5 9.5c.8-1 2-1.4 3-1M11 7.8c1-.6 2.2-.6 3 0" ' + SHINE + '/>' +
    '<ellipse cx="19.6" cy="9.6" rx="3" ry="2.3" transform="rotate(20 19.6 9.6)" fill="#3b3330" ' + OUT + '/>' +
    '<ellipse cx="18.3" cy="7.4" rx="1.4" ry=".7" fill="#4a403b"/><circle cx="20.6" cy="9.1" r=".55" fill="#f3ead6"/>',
  crown:
    '<path d="M3 18.5 2 7l5.5 4.5L12 4l4.5 7.5L22 7l-1 11.5z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M3 18.5h18v2.5H3z" fill="currentColor" ' + OUT + '/>' +
    '<path d="M12 4l4.5 7.5L22 7l-1 11.5h-9z" ' + SH + '/>' +
    '<circle cx="12" cy="14.5" r="1.6" fill="#d9533b"/>',
  scroll:
    '<path d="M5 4.5h12.5a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2z" fill="#e9d8ac" ' + OUT + '/>' +
    '<path d="M5 4.5a2 2 0 0 0-2 2v1.5h4V6.5a2 2 0 0 0-2-2zM7 19.5a2 2 0 0 0 2-2v-1.5h12v1.5a2 2 0 0 1-2 2z" fill="#c9b07a" ' + OUT + '/>' +
    '<path d="M9 8.5h7M9 11.5h7M9 14.5h4.5" stroke="#6b4f2a" stroke-width="1.2" stroke-linecap="round"/>'
};

const GLYPHS = {
  pause: '<path d="M8 5v14m8-14v14" stroke-width="2.8"/>',
  play: '<path d="M8 4.5 19 12 8 19.5z" fill="currentColor" stroke-width="1.2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 4.1 2c-1.3 1-1.6 1.5-1.6 2.7m0 3.3h.01" stroke-width="2"/>',
  minus: '<path d="M5 12h14" stroke-width="2.4"/>',
  plus: '<path d="M5 12h14M12 5v14" stroke-width="2.4"/>',
  hand: '<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6a6 6 0 0 1-6 6h-2c-3 0-5-2-6-4l-2-4a1.5 1.5 0 0 1 2.5-1.6L8 14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18" stroke-width="2.2"/>',
  speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke-width="1.2"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" stroke-width="1.8"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke-width="1.2"/><path d="m16 9.5 5 5m0-5-5 5" stroke-width="2"/>'
};

// V122: arte PNG dos menus, cabeçalhos e custos. Os glifos simples mantêm o fallback SVG.
const ICONES_PNG = (() => {
  const mapa = Object.create(null);
  const predios = ["house","lumbercamp","quarry","mine","tower","barracks","stable","foundry","windmill","wheat","boat","sheep","palisade","wall","sanctuary","hall"];
  const comandos = ["sword","spear","bow","javelin","horse","knight","cannon","catapult","stop","hammer","shield","flag","comida","madeira","pedra","ouro"];
  for(const [arquivo,nomes] of [["predios-v138.png",predios],["comandos-v138.png",comandos]])
    nomes.forEach((nome,i)=>{mapa[nome]={arquivo:"sprites/ui/"+arquivo,celula:i};});
  mapa.cubo={arquivo:"sprites/ui/cubo-v162.png",celula:0}; // V162: Quinteto do Cubo
  ["trovao","geada","arvore","mare","chama"].forEach((nome,i)=>{mapa[nome]={arquivo:"sprites/ui/magicas-v164.png",celula:i};}); // V164: tropas mágicas
  ["ingCasca","ingErvas","ingOuro","ingFungo"].forEach((nome,i)=>{mapa[nome]={arquivo:"sprites/ui/ingredientes-v164.png",celula:i};}); // V164: ingredientes do Comandante
  return Object.freeze(mapa);
})();
const RECORTES_PNG = {"cubo-v162.png":{"width":128,"height":128,"rects":[[0,0,128,128]]},"ingredientes-v164.png":{"width":512,"height":128,"rects":[[0,0,128,128],[128,0,256,128],[256,0,384,128],[384,0,512,128]]},"magicas-v164.png":{"width":640,"height":128,"rects":[[0,0,128,128],[128,0,256,128],[256,0,384,128],[384,0,512,128],[512,0,640,128]]},"predios-v138.png":{"width":512,"height":512,"rects":[[0,0,128,128],[128,0,256,128],[256,0,384,128],[384,0,512,128],[0,128,128,256],[128,128,256,256],[256,128,384,256],[384,128,512,256],[0,256,128,384],[128,256,256,384],[256,256,384,384],[384,256,512,384],[0,384,128,512],[128,384,256,512],[256,384,384,512],[384,384,512,512]]},"comandos-v138.png":{"width":512,"height":512,"rects":[[0,0,128,128],[128,0,256,128],[256,0,384,128],[384,0,512,128],[0,128,128,256],[128,128,256,256],[256,128,384,256],[384,128,512,256],[0,256,128,384],[128,256,256,384],[256,256,384,384],[384,256,512,384],[0,384,128,512],[128,384,256,512],[256,384,384,512],[384,384,512,512]]}}; // V138: células de 128x128 (arte 64x64 dobrada), reduzidas com suavização no navegador
const iconePNG = name => {
  const p=ICONES_PNG[name];if(p.markup)return p.markup;
  const atlas=RECORTES_PNG[p.arquivo.split('/').pop()],r=atlas.rects[p.celula];
  const x=r[0],y=r[1],w=r[2]-x,h=r[3]-y,m=Math.max(w,h),pc=n=>Number(n.toFixed(5));
  return p.markup='<span class="panel-png" data-png-icon="'+name+'" aria-hidden="true"><span class="panel-png-frame" style="width:'+pc(w/m*100)+'%;height:'+pc(h/m*100)+'%;left:'+pc((1-w/m)*50)+'%;top:'+pc((1-h/m)*50)+'%"><img src="'+p.arquivo+'" alt="" draggable="false" decoding="async" style="width:'+pc(atlas.width/w*100)+'%;height:'+pc(atlas.height/h*100)+'%;left:-'+pc(x/w*100)+'%;top:-'+pc(y/h*100)+'%"></span></span>';
};
const icon = name => ICONES_PNG[name] ? iconePNG(name) : EMBLEMS[name]
  ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round" aria-hidden="true">' + EMBLEMS[name] + '</svg>'
  : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (GLYPHS[name] || "") + '</svg>';
const iconIn = name => '<span data-icon="' + name + '" aria-hidden="true">' + icon(name) + '</span>';

GLYPHS.fish='<path d="M5 12C9 4 17 5 22 12c-5 7-13 8-17 0L1 7v10z"/><circle cx="17" cy="11" r="1" fill="currentColor"/><path d="m10 8 3-4 3 3M10 16l4 4 2-4"/>';
GLYPHS.boat='<path d="m2 14 4 6h12l4-6H2zm5-1V8h8v5M11 8V2m0 0 7 4h-7M3 23q3-3 6 0 3-3 6 0 3-3 6 0"/>';
GLYPHS.selectBox='<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/><path d="m9 9 8 3-4 2-1 4z"/>';
GLYPHS.letter='<rect x="3" y="5.5" width="18" height="13" rx="1.4"/><path d="m3.6 6.4 8.4 6.6 8.4-6.6M3.6 17.8l6.2-5.6m10.6 5.6-6.2-5.6"/><circle cx="12" cy="13.2" r="2.1" fill="currentColor" stroke="none"/>';
