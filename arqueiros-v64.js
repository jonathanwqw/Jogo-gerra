"use strict";
// Visual redesign for the archer tower was reverted.
// Compatibility shim kept so older references do not break.
const ArcheryV64 = (() => {
  const noop = () => Promise.resolve();
  const ready = () => typeof TowerV71 !== "undefined" ? TowerV71.ready("jogador") : false;
  const stage = () => 1;
  const center = b => [b.x + b.size / 2, b.y + b.size / 2];
  const arrowHeight = b => typeof TowerV71 !== "undefined" ? TowerV71.arrowHeight(b) : 66;
  const statusHeight = b => typeof TowerV71 !== "undefined" ? TowerV71.statusHeight(b) : 100;
  const stats = () => typeof TowerV71 !== "undefined" ? TowerV71.stats() : ({ loaded: 0, total: 0, footprint: 2, visualScale: 1 });
  return Object.freeze({ load: noop, ready, stage, center, arrowHeight, statusHeight, stats });
})();
