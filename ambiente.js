"use strict";

let activeVisualView = null;
const architectureSprites = new Map();
const environmentSprites = new Map();

function hullShape(points) {
  const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const lower = [], upper = [];
  for (const p of sorted) { while (lower.length > 1 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop(); lower.push(p); }
  for (const p of sorted.slice().reverse()) { while (upper.length > 1 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop(); upper.push(p); }
  lower.pop(); upper.pop(); return lower.concat(upper);
}
function architecturalRoof(ctx, x, y, width, height, z, peak, colors) {
  const edge = diamond(x, y, width, height, z);
  const ridge = [project(x + .08, y + height / 2, peak), project(x + width - .08, y + height / 2, peak)];
  polygon(ctx, [edge[0], edge[1], ridge[1], ridge[0]], colors[1], "#34342b", 1.3);
  polygon(ctx, [edge[1], edge[2], ridge[1]], colors[2], "#34342b", 1.3);
  polygon(ctx, [edge[3], edge[2], ridge[1], ridge[0]], colors[0], "#34342b", 1.3);
  line(ctx, ridge, "#d0b690", 1.8);
  for (let row = 1; row < 5; row++) {
    const t = row / 5, yy = y + height - t * height / 2, zz = z + t * (peak - z);
    line(ctx, [project(x + .05, yy, zz), project(x + width - .05, yy, zz)], "#30302a66", .8);
  }
  return edge.concat(ridge);
}
function masonry(ctx, x, y, size, from, to) {
  for (let z = from + 7; z < to; z += 9) {
    line(ctx, [project(x, y + size, z), project(x + size, y + size, z), project(x + size, y, z)], "#554e4466", .75);
    for (let n = 0; n < Math.ceil(size * 3); n++) {
      const off = (n + (Math.floor(z / 9) % 2) * .5) / 3;
      if (off > size) continue;
      line(ctx, [project(x + off, y + size, z - 6), project(x + off, y + size, z)], "#554e4455", .65);
      line(ctx, [project(x + size, y + off, z - 6), project(x + size, y + off, z)], "#554e4455", .65);
    }
  }
}
function buildingWindow(ctx, x, y, z, width = .32, side = false, fill = "#393c35", height = 9) {
  const p = side ? [project(x, y, z), project(x, y + width, z), project(x, y + width, z + height), project(x, y, z + height)]
    : [project(x, y, z), project(x + width, y, z), project(x + width, y, z + height), project(x, y, z + height)];
  polygon(ctx, p, fill, "#998566", 1);
  const a = side ? project(x, y + width / 2, z) : project(x + width / 2, y, z);
  const b = side ? project(x, y + width / 2, z + height) : project(x + width / 2, y, z + height);
  line(ctx, [a, b], "#79684c", .8);
}
function banner(ctx, x, y, z, team, long = false) {
  const [px, py] = project(x, y, z), color = team === "rival" ? "#b63d35" : "#ddb968";
  if (long) {
    polygon(ctx, [[px - 5, py], [px + 5, py], [px + 5, py + 22], [px, py + 27], [px - 5, py + 22]], color, "#594031", 1);
    line(ctx, [[px, py + 4], [px, py + 18]], "#f7dd9c", 1.6);
  } else {
    line(ctx, [[px, py], [px, py - 26]], "#61513b", 2);
    polygon(ctx, [[px + 1, py - 25], [px + 24, py - 20], [px + 16, py - 13], [px + 1, py - 15]], color, "#63452c", 1);
  }
}
function crenellatedTower(ctx, x, y, size, height, team) {
  prism(ctx, x, y, size, size, 6, height, ["#b2aa91", "#857e6a", "#d0c6a9"], "#504b3f");
  masonry(ctx, x, y, size, 9, height);
  prism(ctx, x - .06, y - .06, size + .12, size + .12, height - 9, height - 3, ["#c4bda5", "#8e8772", "#ddd1b2"]);
  for (let i = 0; i < 3; i++) {
    const off = i * size / 3;
    prism(ctx, x + off, y, size / 6, size / 5, height, height + 9, ["#bdb69e", "#8c846e", "#ddd1b4"]);
    prism(ctx, x + size - size / 5, y + off, size / 5, size / 6, height, height + 9, ["#bdb69e", "#8c846e", "#ddd1b4"]);
    prism(ctx, x + off, y + size - size / 5, size / 6, size / 5, height, height + 9, ["#bdb69e", "#8c846e", "#ddd1b4"]);
  }
  buildingWindow(ctx, x + size, y + size * .35, height - 29, .15, true);
  banner(ctx, x + size / 2, y + size, height - 13, team, true);
}
function drawAdvancedHall(ctx, stage, team) {
  const shapes = [];
  oval(ctx, 12, 79, 129, 44, "#28312166");
  prism(ctx, .02, .02, 3.96, 3.96, 0, 11, ["#90866d", "#685f4d", "#c6b699"]);
  if (stage === 2) {
    prism(ctx, .28, .28, 3.44, 3.44, 11, 37, ["#c2b69a", "#9b8c72", "#d6ccb2"]);
    masonry(ctx, .28, .28, 3.44, 11, 37);
    prism(ctx, .5, .5, 3, 3, 37, 65, ["#e2d2aa", "#b8a382", "#f0dfb9"]);
    for (const off of [.53, 1.5, 2.5, 3.47]) {
      line(ctx, [project(off, 3.5, 37), project(off, 3.5, 65)], "#6b4a32", 3);
      line(ctx, [project(3.5, off, 37), project(3.5, off, 65)], "#6b4a32", 3);
    }
    line(ctx, [project(.5, 3.5, 51), project(3.5, 3.5, 51), project(3.5, .5, 51)], "#705139", 2);
    shapes.push(...architecturalRoof(ctx, .18, .18, 3.64, 3.64, 67, 102, ["#b47451", "#8c533b", "#663d2f"]));
    architecturalRoof(ctx, 1.35, 3.15, 1.3, .8, 27, 36, ["#ad6b49", "#89503a", "#603b2c"]);
    banner(ctx, 2, 2, 103, team);
    buildingWindow(ctx, .85, 3.51, 43); buildingWindow(ctx, 2.8, 3.51, 43);
  } else if (stage === 3) {
    crenellatedTower(ctx, .1, .1, .85, 89, team);
    crenellatedTower(ctx, 3.05, .1, .85, 89, team);
    prism(ctx, .62, .65, 2.76, 2.85, 11, 71, ["#c5bea7", "#99927e", "#e2d6ba"]);
    masonry(ctx, .62, .65, 2.76, 11, 71);
    shapes.push(...architecturalRoof(ctx, .48, .48, 3.04, 3.13, 73, 113, ["#4f686c", "#3f535a", "#2d3f47"]));
    banner(ctx, 2, 2, 114, team);
    banner(ctx, .92, 3.42, 62, team, true); banner(ctx, 3.0, 3.42, 62, team, true);
    buildingWindow(ctx, 1.25, 3.51, 49); buildingWindow(ctx, 2.45, 3.51, 49);
    prism(ctx, .1, 3.12, .72, .72, 11, 31, ["#bcb398", "#918971", "#d1c4a5"]);
    prism(ctx, 3.18, 3.12, .72, .72, 11, 31, ["#bcb398", "#918971", "#d1c4a5"]);
  } else {
    crenellatedTower(ctx, .07, .07, .94, 103, team);
    crenellatedTower(ctx, 2.99, .07, .94, 103, team);
    prism(ctx, .84, .75, 2.32, 2.5, 11, 103, ["#bdb8a4", "#8d897b", "#ddd4bb"]);
    masonry(ctx, .84, .75, 2.32, 11, 103);
    prism(ctx, .72, .62, 2.56, 2.76, 100, 108, ["#c8c0a8", "#9f9680", "#e5d7b7"]);
    shapes.push(...architecturalRoof(ctx, .72, .62, 2.56, 2.76, 110, 143, ["#405c67", "#334b56", "#243943"]));
    banner(ctx, 2, 2, 144, team);
    buildingWindow(ctx, 1.22, 3.26, 79); buildingWindow(ctx, 2.42, 3.26, 79);
    prism(ctx, .25, 3.1, 3.5, .65, 11, 48, ["#b5ae96", "#8f856e", "#d3c6a7"]);
    masonry(ctx, .25, 3.1, 3.5, 11, 48);
    for (let n = 0; n < 8; n++) prism(ctx, .25 + n * .44, 3.52, .23, .23, 48, 57, ["#bbb29b", "#897f69", "#ddd0b0"]);
    crenellatedTower(ctx, .07, 2.99, .94, 76, team);
    crenellatedTower(ctx, 2.99, 2.99, .94, 76, team);
    banner(ctx, 1.36, 3.77, 45, team, true); banner(ctx, 2.62, 3.77, 45, team, true);
  }
  // Portal e escadaria, comuns às três construções novas.
  const front = stage === 2 ? 3.74 : stage === 3 ? 3.52 : 3.77;
  polygon(ctx, [project(1.68, front, 11), project(2.32, front, 11), project(2.32, front, 31), project(2, front, 37), project(1.68, front, 31)], "#302d28", "#d6c39e", 2.2);
  for (let n = 0; n < 4; n++) line(ctx, [project(1.74 + n * .15, front, 12), project(1.74 + n * .15, front, 30)], "#6c6658", 1.3);
  prism(ctx, 1.5, 3.76, 1, .23, 0, 5, ["#a99a7c", "#7d715b", "#d1c09a"]);
  shapes.push(...diamond(0, 0, 4), ...diamond(0, 0, 4, 4, stage === 4 ? 112 : 92), project(2, 2, stage === 4 ? 170 : 139));
  return hullShape(shapes);
}
function drawAdvancedHouse(ctx, stage, team) {
  oval(ctx, 6, 40, 65, 23, "#30352566");
  prism(ctx, .06, .06, 1.88, 1.88, 0, 6, ["#a89b7e", "#7a705c", "#c5b693"]);
  const wall = stage === 2 ? 30 : 46;
  prism(ctx, .2, .2, 1.6, 1.6, 6, wall, stage === 2 ? ["#e5d6b0", "#bca783", "#eee0b9"] : ["#c9c0a5", "#a1957b", "#e1d3b4"]);
  if (stage === 2) {
    for (const off of [.23, 1, 1.77]) {
      line(ctx, [project(off, 1.81, 6), project(off, 1.81, wall)], "#745239", 2.7);
      line(ctx, [project(1.81, off, 6), project(1.81, off, wall)], "#745239", 2.7);
    }
    line(ctx, [project(.2, 1.81, 20), project(1.81, 1.81, 20), project(1.81, .2, 20)], "#745239", 2);
  } else {
    masonry(ctx, .2, .2, 1.6, 6, wall);
    prism(ctx, .14, .14, 1.72, 1.72, 24, 28, ["#a38a65", "#79684f", "#ddc39a"]);
    buildingWindow(ctx, .36, 1.81, 31, .3); buildingWindow(ctx, 1.3, 1.81, 31, .3);
    banner(ctx, 1, 1.82, 43, team, true);
  }
  const roof = architecturalRoof(ctx, .02, .02, 1.96, 1.96, wall + 2, wall + 25,
    stage === 2 ? ["#b27350", "#8d533a", "#6d3e2e"] : ["#516e6a", "#3b5655", "#293e40"]);
  prism(ctx, 1.35, .55, .25, .25, wall + 9, wall + 27, ["#9b8e78", "#726856", "#c4b495"]);
  polygon(ctx, [project(.79, 1.81, 6), project(1.19, 1.81, 6), project(1.19, 1.81, 20), project(.99, 1.81, 24), project(.79, 1.81, 20)], "#59412f", "#b4a07b", 1.4);
  buildingWindow(ctx, 1.81, .65, stage === 2 ? 15 : 32, .32, true);
  return hullShape([...diamond(0, 0, 2), ...roof]);
}
function architectureSprite(kind, stage, team) {
  const key = kind + stage + team;
  if (architectureSprites.has(key)) return architectureSprites.get(key);
  const hall = kind === "hall", width = hall ? 340 : 190, height = hall ? 330 : 190;
  const sprite = makeSprite(width, height, width / 2, hall ? 180 : 110, (ctx, ax, ay) => {
    ctx.save(); ctx.translate(ax, ay);
    const shape = hall ? drawAdvancedHall(ctx, stage, team) : drawAdvancedHouse(ctx, stage, team);
    ctx.restore(); return shape.map(([x, y]) => [x + ax, y + ay]);
  });
  architectureSprites.set(key, sprite); return sprite;
}
function paintArchitecture(ctx, sprite, x, y) {
  const [px, py] = project(x, y);
  ctx.drawImage(sprite.canvas, px - sprite.ax, py - sprite.ay, sprite.w, sprite.h);
  return sprite.shape.map(([sx, sy]) => [sx + px, sy + py]);
}

(() => {
  const hall = drawHall, house = drawHouse, worker = drawWorker;
  drawHall = function (ctx, village) {
    const stage = Math.min(4, village.hall.level);
    const shape = stage === 1 ? hall(ctx, village) : paintArchitecture(ctx, architectureSprite("hall", stage, village.team || "jogador"), village.hall.x, village.hall.y);
    drawBuildingEmission(ctx, village.hall, village.hall.level);
    return shape;
  };
  drawHouse = function (ctx, b, ghost = null) {
    const owner = b.owner || activeVisualView?.village;
    const stage = Math.min(3, owner?.hall.level || 1);
    if (ghost && stage > 1) {
      polygon(ctx, diamond(b.x,b.y,2), ghost === "ok" ? "#9fe08a55" : "#ff7a6655", ghost === "ok" ? "#c9f7a8" : "#ff9c88", 2);
      ctx.save();ctx.globalAlpha=.62;
      const shape=paintArchitecture(ctx,architectureSprite("house",stage,b.team||"jogador"),b.x,b.y);
      ctx.restore();return shape;
    }
    if (!b.done || ghost) return house(ctx, b, ghost);
    const shape = stage === 1 ? house(ctx, b) : paintArchitecture(ctx, architectureSprite("house", stage, b.team || "jogador"), b.x, b.y);
    drawBuildingEmission(ctx, b, owner?.hall.level || 1);
    return shape;
  };
  drawWorker = function (ctx, w, time, selected, outlineOnly = false) {
    worker(ctx, w, time, selected, outlineOnly);
    if (outlineOnly) return;
    const scale = activeVisualView?.scale || 1;
    if (w.team !== "rival" && w.team !== "gnomos") {
      const [x, y] = project(w.x, w.y), radius = Math.max(15, 22 / scale);
      ctx.save(); ctx.lineWidth = (selected ? 1.8 : .9) / scale;
      ctx.setLineDash(selected ? [] : [3 / scale, 4 / scale]);
      oval(ctx, x, y + 1, radius, radius * .47, selected ? "#efcb6a1c" : "#e9d5860c", selected ? "#ffe3a5" : "#d5e9ad90", ctx.lineWidth);
      ctx.restore();
    }
    if (daylightState(time).darkness > .04) {
      const [x, y] = project(w.x, w.y), sway = Math.sin(time * 7 + w.id) * (w.route.length ? 2 : .4);
      line(ctx, [[x - 5, y - 17], [x - 10, y - 10 + sway]], "#cba778", 1.7);
      drawLantern(ctx, x - 10, y - 7 + sway);
    }
  };
  Ganchos.camada(globalThis, "spriteFor", "ambiente:recursos-porte", resource => function (node) {
    if (!node.resourceConfigured || node.porte === 1) return resource(node);
    const grade = node.porte, wood = node.type === "madeira", gold = node.type === "ouro";
    const key = "resource-" + node.type + grade + Math.floor(hash(node.x, node.y) * 3);
    if (environmentSprites.has(key)) return environmentSprites.get(key);
    const width = wood ? (grade ? 104 : 56) : (grade ? 93 : 53), height = wood ? (grade ? 124 : 71) : (grade ? 83 : 51);
    const sprite = makeSprite(width, height, width / 2, height - 12, (ctx, x, y) => {
      if (wood) {
        if (grade === 0) {
          oval(ctx, x + 2, y, 15, 5, "#34442b66");
          line(ctx, [[x, y], [x, y - 39]], "#775436", 4);
          for (const [yy, w] of [[-18, 21], [-29, 17], [-39, 12]]) {
            polygon(ctx, [[x - w, y + yy + 10], [x + 1, y + yy - 18], [x + w, y + yy + 10], [x, y + yy + 6]], "#597342", "#354d30", .8);
            polygon(ctx, [[x + 1, y + yy - 18], [x + w, y + yy + 10], [x, y + yy + 6]], "#3d5935");
          }
        } else {
          oval(ctx, x + 4, y + 1, 35, 11, "#34442b77");
          line(ctx, [[x, y], [x + 1, y - 62]], "#65462f", 10);
          line(ctx, [[x, y - 21], [x - 20, y - 57]], "#6f5134", 6);
          line(ctx, [[x + 1, y - 31], [x + 24, y - 67]], "#6f5134", 5);
          for (const [xx, yy, rx, ry] of [[-23,-58,26,19],[24,-65,25,20],[0,-86,27,22],[-10,-72,29,21],[7,-56,30,20]]) {
            oval(ctx, x + xx, y + yy, rx, ry, "#354c31", "#2b4029", 1);
            oval(ctx, x + xx - 4, y + yy - 5, rx * .82, ry * .75, "#617a43");
            oval(ctx, x + xx - 8, y + yy - 9, rx * .52, ry * .4, "#82945299");
          }
        }
      } else {
        const palette = gold ? ["#9d763a", "#745a32", "#c9a359"] : ["#92978c", "#626c65", "#bdc1b0"];
        oval(ctx, x + 2, y + 1, grade ? 36 : 22, grade ? 11 : 7, "#34402e66");
        const coords = grade ? [[-35,0],[-29,-28],[-11,-49],[14,-55],[33,-28],[38,-1],[10,7],[-13,5]] : [[-20,0],[-19,-12],[-7,-24],[10,-22],[23,-8],[18,5],[-3,7]];
        polygon(ctx, coords.map(([xx,yy])=>[x+xx,y+yy]), palette[0], "#4d574b", 1.2);
        polygon(ctx, grade ? [[x-29,y-28],[x-11,y-49],[x+14,y-55],[x+6,y-21],[x-8,y-9]] : [[x-19,y-12],[x-7,y-24],[x+10,y-22],[x+3,y-4]], palette[2], "#5e675b", .8);
        polygon(ctx, grade ? [[x+14,y-55],[x+33,y-28],[x+38,y-1],[x+10,y+7],[x+6,y-21]] : [[x+10,y-22],[x+23,y-8],[x+18,y+5],[x+3,y-4]], palette[1]);
        if (grade) { line(ctx, [[x-23,y-11],[x-8,y-27],[x+6,y-21],[x+15,y-4]], "#424e4677", 1.3); }
        if (gold) for (let i=0;i<(grade?12:5);i++) {
          const xx=x+(hash(i+node.x,9)-.5)*(grade?48:28), yy=y-5-hash(i+node.y,17)*(grade?32:13);
          polygon(ctx, [[xx-2,yy],[xx,yy-4],[xx+4,yy-2],[xx+2,yy+2]], i%2?"#e6c564":"#c99b3f", "#97713b", .5);
        }
      }
      return [[x-width/2+2,y+8],[x-width/2+2,y-height+14],[x+width/2-2,y-height+14],[x+width/2-2,y+8]];
    });
    environmentSprites.set(key, sprite); return sprite;
  });
})();

function drawLantern(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = "#403a2f"; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(x, y - 4, 2.7, Math.PI, 0); ctx.stroke();
  polygon(ctx, [[x-3,y-4],[x+3,y-4],[x+3,y+4],[x-3,y+4]], "#bd873d", "#3c352c", 1);
  polygon(ctx, [[x-1.7,y-2.8],[x+1.7,y-2.8],[x+1.7,y+2.5],[x-1.7,y+2.5]], "#ffe6a0");
  ctx.restore();
}
// V74: nuvens da ilha (casas do mapa, tamanho relativo, velocidade em casas/s)
const ISLAND_CLOUDS = [
  { x: 10, y: 30, size: 1, speed: .09 }, { x: 46, y: 12, size: .8, speed: .11 }, { x: 70, y: 58, size: 1.9, speed: .07 },
  { x: 28, y: 84, size: 1.2, speed: .1 }, { x: 92, y: 36, size: .9, speed: .12 }, { x: 58, y: 96, size: 1.4, speed: .08 },
  { x: 100, y: 78, size: .75, speed: .1 }
];
function environmentTexture(name) {
  if (environmentSprites.has(name)) return environmentSprites.get(name);
  const canvas = document.createElement("canvas");
  canvas.width = name === "cloud" ? 512 : 128; canvas.height = name === "cloud" ? 256 : 128;
  const ctx = canvas.getContext("2d");
  if (name === "cloud") {
    for (const [x,y,r] of [[105,128,98],[202,114,114],[300,118,103],[392,140,89]]) {
      const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,"#14241c55");g.addColorStop(.55,"#14241c32");g.addColorStop(1,"#14241c00");ctx.fillStyle=g;ctx.fillRect(0,0,512,256);
    }
  } else {
    const g=ctx.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,name==="warm"?"#ffd47d8f":"#ffffffee");g.addColorStop(.28,name==="warm"?"#f9b9554d":"#ffffffad");g.addColorStop(1,"#ffffff00");ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  }
  environmentSprites.set(name,canvas);return canvas;
}
const buildingWindowCache=new WeakMap();
function buildingWindows(building,level){
  const cached=buildingWindowCache.get(building),stage=Math.min(building.isHall?4:3,level);
  if(cached&&cached.x===building.x&&cached.y===building.y&&cached.hall===Boolean(building.isHall)&&cached.stage===stage)return cached.windows;
  const windows=makeBuildingWindows(building,level);
  for(const light of windows){const p=project(light.side?light.x:light.x+light.width/2,light.side?light.y+light.width/2:light.y,light.z);light.px=p[0];light.py=p[1];}
  buildingWindowCache.set(building,{x:building.x,y:building.y,hall:Boolean(building.isHall),stage,windows});return windows;
}
function makeBuildingWindows(building, level) {
  const b=building;
  if (b.isHall) {
    const stage=Math.min(4,level);
    const positions=stage===1?[[.92,3.5,26.5],[2.64,3.5,26.5]]:stage===2?[[.85,3.51,47.5],[2.8,3.51,47.5]]:stage===3?[[1.25,3.51,53.5],[2.45,3.51,53.5]]:[[1.22,3.26,83.5],[2.42,3.26,83.5]];
    return positions.map(([x,y,z])=>({x:b.x+x,y:b.y+y,z,r:88,width:.3,height:9,side:false}));
  }
  const stage=Math.min(3,level),windows=[];
  if(stage===1)windows.push({x:b.x+1.78,y:b.y+.62,z:11.5,r:63,width:.36,height:5,side:true});
  else windows.push({x:b.x+1.81,y:b.y+.65,z:stage===2?19.5:36.5,r:63,width:.32,height:9,side:true});
  if(stage===3)for(const x of [.36,1.3])windows.push({x:b.x+x,y:b.y+1.81,z:35.5,r:55,width:.3,height:9,side:false});
  return windows;
}
function drawBuildingEmission(ctx, building, level) {
  if (!activeVisualView) return;
  const night=daylightState(activeVisualView.village.time).darkness;
  if(night<.005)return;
  ctx.save();ctx.globalAlpha=night;
  for(const light of buildingWindows(building,level))buildingWindow(ctx,light.x,light.y,light.z-light.height/2,light.width,light.side,"#ffd78b",light.height);
  ctx.restore();
}
function lightSources(view) {
  const world=view.village,lights=view.lightList||(view.lightList=[]),pool=view.lightPool||(view.lightPool=[]);lights.length=0;
  const append=(x,y,r,kind)=>{const item=pool[lights.length]||(pool[lights.length]={});item.x=x;item.y=y;item.r=r;item.kind=kind;lights.push(item);};
  const add=light=>{
    const {x,y,z,r,side,width}=light;
    if (!view.visibleAt(x,y)) return;
    append(view.rect.x+(light.px-view.camera.x)*view.scale,view.rect.y+(light.py-view.camera.y)*view.scale,r*view.scale,"window");
  };
  for(const owner of [world,world.rival].filter(Boolean)) {
    if(!owner.hall.dead)for(const light of buildingWindows(owner.hall,owner.hall.level))add(light);
    for(const b of owner.buildings)if(b.kind==="casa"&&b.done&&!b.dead)for(const light of buildingWindows(b,owner.hall.level))add(light);
    for(const w of owner.workers)if(!w.dead&&view.visibleAt(w.x,w.y)){
      const [px,py]=project(w.x,w.y),sway=Math.sin(world.time*7+w.id)*(w.route.length?2:.4);
      append(view.rect.x+(px-10-view.camera.x)*view.scale,view.rect.y+(py-7+sway-view.camera.y)*view.scale,46*view.scale*(.96+.04*Math.sin(world.time*7+w.id*2)),"lantern");
    }
  }
  return lights;
}
function drawEnvironment(view) {
  const ctx=view.ctx,world=view.village,{darkness}=daylightState(world.time),scale=view.scale;
  // Sombras são texturas pequenas reutilizadas, recortadas pelo canvas do mapa.
  ctx.save();
  ctx.translate(view.rect.x-view.camera.x*scale,view.rect.y-view.camera.y*scale);ctx.scale(scale,scale);
  // V74: poucas nuvens com coordenadas próprias, só sobre a ilha (antes: uma grade repetida
  // pela tela toda, inclusive no mar). Cada uma anda devagar e some perto da praia.
  const cloud=environmentTexture("cloud");
  const left=view.camera.x-view.rect.x/scale,top=view.camera.y-view.rect.y/scale;
  const right=view.camera.x+view.rect.x/scale,bottom=view.camera.y+view.rect.y/scale;
  const base=.55*(1-darkness*.7),span=SIZE-16;
  for(const c of ISLAND_CLOUDS){
    // posição em casas do mapa: deriva na diagonal e volta pelo outro lado da ilha
    const cx=8+((c.x+world.time*c.speed)%span+span)%span,cy=8+((c.y+world.time*c.speed*.35)%span+span)%span;
    const edge=Math.min(cx,cy,SIZE-cx,SIZE-cy),fade=Math.max(0,Math.min(1,(edge-8)/14));
    if(fade<=0)continue;
    const [x,y]=project(cx,cy),w=512*c.size,h=256*c.size;
    if(x+w/2<left||x-w/2>right||y+h/2<top||y-h/2>bottom)continue;
    ctx.globalAlpha=base*fade;ctx.drawImage(cloud,x-w/2,y-h/2,w,h);
  }
  ctx.restore();
  if(darkness<.005)return;
  if(!view.nightMask){view.nightMask=document.createElement("canvas");view.nightCtx=view.nightMask.getContext("2d");}
  const mask=view.nightMask,mctx=view.nightCtx,mw=Math.ceil(view.width*.5),mh=Math.ceil(view.height*.5);
  if(mask.width!==mw||mask.height!==mh){mask.width=mw;mask.height=mh;}
  const sx=mw/view.width,sy=mh/view.height,lights=lightSources(view);
  const stamp=view.nightInputs||(view.nightInputs=[]);
  const values=view.nightValues||(view.nightValues=[]);values.length=0;
  values.push(mw,mh,view.width,view.height,darkness);
  for(const light of lights)values.push(light.x,light.y,light.r);
  let changed=stamp.length!==values.length;for(let i=0;i<values.length;i++)if(stamp[i]!==values[i]){changed=true;break;}
  const hole=environmentTexture("light"),warm=environmentTexture("warm");
  if(changed){
    mctx.setTransform(1,0,0,1,0,0);mctx.globalCompositeOperation="source-over";mctx.clearRect(0,0,mw,mh);
    mctx.fillStyle="rgba(8,17,38,"+(.72*darkness)+")";mctx.fillRect(0,0,mw,mh);
    mctx.globalCompositeOperation="destination-out";
    for(const light of lights){const r=Math.max(5,light.r);mctx.drawImage(hole,(light.x-r)*sx,(light.y-r)*sy,r*2*sx,r*2*sy);}
    mctx.globalCompositeOperation="source-over";
    stamp.length=values.length;for(let i=0;i<values.length;i++)stamp[i]=values[i];view.nightMaskBuilds=(view.nightMaskBuilds||0)+1;
  }
  ctx.drawImage(mask,0,0,view.width,view.height);
  ctx.save();ctx.globalAlpha=darkness;
  for(const light of lights){const r=Math.max(5,light.r)*.55;ctx.drawImage(warm,light.x-r,light.y-r,r*2,r*2);}
  ctx.restore();
}
