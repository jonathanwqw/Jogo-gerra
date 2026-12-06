// V102 (item 7): junta os scripts do jogo num arquivo só (aldeia.js) e gera o index.html.
// Fonte da verdade: index-dev.html (scripts separados, é nele que se edita).
// Gerados: aldeia.js (scripts na mesma ordem) e index.html (uma linha de script só).
// Todos os scripts já são "use strict" e compartilham o mesmo escopo global, então juntar
// na mesma ordem é equivalente — só que 1 download em vez de 93.
// Roda junto com testes/gerar-catalogo.cjs; testes/verificar-catalogo.cjs confere se está em dia.
const fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, "..");
const DEV = "index-dev.html", OUT_HTML = "index.html", OUT_JS = "aldeia.js";
// carregados à parte (workers e o que eles importam): continuam soltos no cache offline
const SOLTOS = new Set(["coast-worker.js", "coast-frame.js", "sprite-worker.js", "sprite-kernel.js"]);
// fora do pacote: o catálogo guarda a impressão digital do próprio pacote (seria circular);
// ele só define uma tabela, então vem antes, num script separado
const FORA = new Set(["resource-catalog.js"]);

function sources(html) {
  const list = [];
  for (const m of html.matchAll(/<script\s+src="([^"]+)"[^>]*><\/script>/g)) if (!FORA.has(m[1])) list.push(m[1]);
  return list;
}
function build() {
  const html = fs.readFileSync(path.join(root, DEV), "utf8"), list = sources(html);
  let js = '"use strict";\n// Aldeia CC — pacote gerado por testes/montar-pacote.cjs a partir de ' + DEV + ". NÃO EDITE: edite os arquivos de origem.\n";
  for (const f of list) js += "\n// ===== " + f + " =====\n" + fs.readFileSync(path.join(root, f), "utf8").replace(/\s*$/, "") + "\n";
  let first = true;
  const out = html.replace(/[ \t]*<script\s+src="[^"]+"[^>]*><\/script>[ \t]*\n?/g, () => {
    if (!first) return ""; first = false;
    return [...FORA].map(f => '  <script src="' + f + '" defer></script>\n').join("") + '  <script src="' + OUT_JS + '" defer></script>\n';
  }).replace("<!-- DEV -->", "<!-- gerado de " + DEV + " por testes/montar-pacote.cjs -->");
  return { js, html: out, list };
}
function write() {
  const { js, html, list } = build();
  fs.writeFileSync(path.join(root, OUT_JS), js);
  fs.writeFileSync(path.join(root, OUT_HTML), html);
  // cache offline: o pacote entra; os scripts juntados saem (menos download na instalação)
  const swPath = path.join(root, "sw.js"); let sw = fs.readFileSync(swPath, "utf8");
  for (const f of list) if (!SOLTOS.has(f)) sw = sw.replace(new RegExp('"' + f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '",\\s*', "g"), "").split(', "' + f + '"').join("");
  for (const f of [OUT_JS, ...FORA]) if (!sw.includes('"' + f + '"')) sw = sw.replace('"index.html", ', '"index.html", "' + f + '", ');
  fs.writeFileSync(swPath, sw);
  return list.length;
}
function check() {
  const { js, html } = build();
  const cur = f => { try { return fs.readFileSync(path.join(root, f), "utf8"); } catch (e) { return null; } };
  if (cur(OUT_JS) !== js) throw new Error(OUT_JS + " desatualizado: rode node testes/gerar-catalogo.cjs");
  if (cur(OUT_HTML) !== html) throw new Error(OUT_HTML + " desatualizado: rode node testes/gerar-catalogo.cjs");
}
if (require.main === module) console.log("pacote: " + write() + " scripts em " + OUT_JS);
module.exports = { write, check, build };
