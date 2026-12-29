// node measure.mjs [house.json timetables.json typical.csv hot.csv]: times of the engine in WebAssembly.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const here = new URL('.', import.meta.url).pathname;
const file = `${here}../thbce.wasm`;
const bytes = readFileSync(file);
const [house = `${here}examples/invented-heat-pump.json`, tables = `${here}../../spec/year/scenarios.json`, typical, hot] = process.argv.slice(2);
console.log(`${bytes.length} bytes, ${gzipSync(bytes, { level: 9 }).length} gzipped`);
const text = (p) => readFileSync(p, 'utf8');
async function start() {
  const x = (await WebAssembly.instantiate(bytes, {})).instance.exports;
  const give = (s) => { const b = new TextEncoder().encode(s); const p = x.alloc(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); return [p, b.length]; };
  const read = (n) => { const o = JSON.parse(new TextDecoder().decode(new Uint8Array(x.memory.buffer, x.output(), n))); if (o.refused) throw new Error(o.refused); return o; };
  read(x.timetables(...give(text(tables))));
  read(x.weather(0, ...give(typical ? text(typical) : 'invented')));
  read(x.weather(1, ...give(hot ? text(hot) : 'invented')));
  return { calc: (p, all) => read(x.calculate(all, ...give(JSON.stringify(p)))), forget: () => read(x.forget()) };
}
const clock = (f) => { const t = performance.now(); f(); return performance.now() - t; };
const median = (l) => l.sort((a, b) => a - b)[l.length >> 1];
const p = JSON.parse(text(house));
const w = await start();
console.log(JSON.stringify(w.calc(p, 1)).slice(0, 200));
for (const all of [0, 1]) {
  const first = [], cold = [], insulation = [], size = [], turn = [], hand = [], tank = [];
  for (let i = 0; i < 5; i++) { const s = await start(); first.push(clock(() => s.calc(p, all))); }
  for (let i = 0; i < 30; i++) {
    const q = structuredClone(p);
    w.forget(); cold.push(clock(() => w.calc(q, all)));
    q.walls[0].u = 0.2 + i * 0.001; insulation.push(clock(() => w.calc(q, all)));
    q.windows[1].width *= 1 + i * 0.001; size.push(clock(() => w.calc(q, all)));
    q.windows[1].facing = 10 + i; turn.push(clock(() => w.calc(q, all)));
    q.building.airtightness = 0.3 + 0.01 * i; hand.push(clock(() => w.calc(q, all)));
    if (all && q.hot_water.tank) { q.hot_water.tank.litres = 200 + i; tank.push(clock(() => w.calc(q, all))); }
  }
  const s = (l) => (l.length ? median(l).toFixed(1) : '-');
  console.log(`${all ? 'Bbio, DH and Cep' : 'Bbio'} in ms: first call of a new page ${s(first)}, everything again ${s(cold)}, insulation ${s(insulation)}, window size ${s(size)}, window direction ${s(turn)}, airtightness ${s(hand)}, tank ${s(tank)}`);
}
