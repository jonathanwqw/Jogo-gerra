'use strict';
// V108: florestas em bosques (2x2, 3x2/2x3, 3x3), árvores soltas intactas, desgaste por árvore.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const atlas = fs.readFileSync(path.join(root, 'sprites/floresta/pecas.png'));
assert(atlas.length < 60000, 'peças leves');
const { boot } = require('./interface.cjs'); const app = boot();
const out = app.run(`(() => {
  Image = class { constructor() { this.complete = false; this.naturalWidth = 0; } set src(v) { this._src = v; this.complete = true; this.naturalWidth = 132; this.naturalHeight = 360; this.onload && this.onload(); } get src() { return this._src; } };
  FLORESTA.load();
  const v = village, trees = [...v.nodes.values()].filter(n => n.type === 'madeira');
  const seen = new Set(); let grouped = 0;
  const sizes = {};
  for (const n of trees) {
    const g = FLORESTA.groveFor(v, n); if (!g) continue; grouped++;
    if (seen.has(g)) continue; seen.add(g);
    sizes[g.w + 'x' + g.h] = (sizes[g.w + 'x' + g.h] || 0) + 1;
    assert([4, 6, 9].includes(g.w * g.h), 'formato ' + g.w + 'x' + g.h);
    assert(g.members.length >= (g.w * g.h === 9 ? 8 : g.w * g.h), 'bosque cheio o bastante');
    for (const m of g.members) {
      assert(m.x >= g.x0 && m.x < g.x0 + g.w && m.y >= g.y0 && m.y < g.y0 + g.h, 'árvore dentro do bosque');
      assert.strictEqual(FLORESTA.groveFor(v, m.node), g, 'uma árvore, um bosque');
    }
    assert.strictEqual(g.depth, g.x0 + g.y0 + g.w + g.h - 1, 'profundidade da frente do bosque');
  }
  assert(seen.size > 20, 'florestas viram bosques: ' + seen.size);
  assert(trees.length - grouped > 0, 'árvores soltas continuam soltas');
  assert(Object.keys(sizes).length >= 3, '3 formatos: ' + JSON.stringify(sizes));
  // árvore isolada nunca entra em bosque
  for (const n of trees) {
    let k = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const m = v.nodes.get(indexOfTile(n.x + dx, n.y + dy)); if ((dx || dy) && m && m.type === 'madeira') k++; }
    if (k === 0) assert.strictEqual(FLORESTA.groveFor(v, n), null, 'árvore isolada fica solta');
  }
  // desgaste: cheia -> desbastada -> rala -> toco; a imagem é refeita só quando muda
  const g = [...seen].find(g => g.members.length >= 6), m = g.members[0], ctx = new Proxy({}, { get: () => () => {} });
  const before = FLORESTA.stats.refeitos;
  assert(FLORESTA.draw(ctx, g)); FLORESTA.draw(ctx, g);
  assert.strictEqual(FLORESTA.stats.refeitos, before + 1, 'sem mudança, sem refazer');
  const key0 = g.key; m.node.amount = m.max * .5; FLORESTA.draw(ctx, g);
  assert.notStrictEqual(g.key, key0); assert.strictEqual(g.key[0], '1', 'desbastada');
  m.node.amount = m.max * .2; FLORESTA.draw(ctx, g); assert.strictEqual(g.key[0], '2', 'rala');
  v.nodes.delete(indexOfTile(m.x, m.y)); FLORESTA.draw(ctx, g); assert.strictEqual(g.key[0], '3', 'toco');
  assert(!g.members[0].alive && g.members[1].alive);
  // bosque todo cortado some
  for (const mm of g.members) v.nodes.delete(indexOfTile(mm.x, mm.y));
  assert.strictEqual(FLORESTA.draw(ctx, g), null, 'bosque sem árvores não é desenhado');
  return JSON.stringify({ bosques: seen.size, agrupadas: grouped, soltas: trees.length - grouped, formatos: sizes });
})()`);
console.log('FLORESTA V108 OK', out);
