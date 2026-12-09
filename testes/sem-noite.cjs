'use strict';
// V109: o jogo não tem mais noite — nunca escurece, o selo do dia diz sempre "Dia", a contagem de dias continua.
const assert = require('assert');
const { boot } = require('./interface.cjs'); const app = boot();
const out = app.run(`(() => {
  let max = 0;
  for (let t = 0; t <= 3 * 24 * 60; t += 7) { const s = daylightState(t); max = Math.max(max, s.darkness); assert.strictEqual(s.label, 'Dia'); }
  assert.strictEqual(max, 0, 'nunca escurece');
  assert.strictEqual(daylightState(0).day, 1); assert.strictEqual(daylightState(24 * 60 + 5).day, 2);
  return 'ok';
})()`);
console.log('SEM NOITE V109:', out);
