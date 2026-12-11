// Genera public/geo/peru-miniatura.svg: silueta liviana del Perú por departamentos para las miniaturas de los días
// de un aviso meteorológico. Usa la misma proyección que src/app/ui/miniatura-dia.ts (mantener iguales).
// Uso: node tools/miniatura-peru.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const LON0 = -81.4, LAT0 = 0.1, K = 10;            // esquina noroeste y escala (10 unidades por grado)
const W = 128, H = 185;                              // lienzo: lon -81.4…-68.6, lat 0.1…-18.4
const x = lon => (lon - LON0) * K, y = lat => (LAT0 - lat) * K;

/** Douglas-Peucker en unidades del lienzo. */
function simplificar(ps, tol) {
  if (ps.length < 4) return ps;
  const marca = new Uint8Array(ps.length); marca[0] = marca[ps.length - 1] = 1;
  const pila = [[0, ps.length - 1]];
  while (pila.length) {
    const [a, b] = pila.pop(); const [ax, ay] = ps[a], [bx, by] = ps[b];
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1;
    let max = 0, i = -1;
    for (let k = a + 1; k < b; k++) {
      const d = Math.abs(dy * ps[k][0] - dx * ps[k][1] + bx * ay - by * ax) / l;
      if (d > max) { max = d; i = k; }
    }
    if (max > tol) { marca[i] = 1; pila.push([a, i], [i, b]); }
  }
  return ps.filter((_, k) => marca[k]);
}

/** Anillo cerrado: se parte en el punto más lejano del inicio para que Douglas-Peucker no lo colapse. */
const anillo = r => {
  const q = r.map(([lon, lat]) => [x(lon), y(lat)]);
  let m = 0, dm = -1;
  q.forEach(([a, b], i) => { const d = (a - q[0][0]) ** 2 + (b - q[0][1]) ** 2; if (d > dm) { dm = d; m = i; } });
  const ps = [...simplificar(q.slice(0, m + 1), 0.6), ...simplificar(q.slice(m), 0.6).slice(1)];
  return ps.length < 3 ? '' : 'M' + ps.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L') + 'Z';
};
const geo = JSON.parse(readFileSync(new URL('../public/geo/departamentos.geojson', import.meta.url), 'utf8'));
const d = geo.features.map(f => {
  const g = f.geometry, pols = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return pols.map(p => p.map(anillo).join('')).join('');
}).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><path d="${d}" fill="#eef2f6" stroke="#94a3b8" stroke-width=".35" stroke-linejoin="round"/></svg>\n`;
writeFileSync(new URL('../public/geo/peru-miniatura.svg', import.meta.url), svg);
console.log('peru-miniatura.svg', (svg.length / 1024).toFixed(1), 'KB');
