"use strict";
// Diagnóstico opt-in; sem retenção de objetos gráficos.
const MediaMonitor = (() => {
  let enabled=false, counters=Object.create(null);
  return Object.freeze({get enabled(){return enabled;}, start(){counters=Object.create(null);enabled=true;}, stop(){enabled=false;return this.snapshot();}, add(key,value=1){if(enabled)counters[key]=(counters[key]||0)+value;}, snapshot(){return {...counters};}});
})();
