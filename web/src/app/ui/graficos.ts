/* Gráficos de series e indicador de nivel en SVG propio (sin librerías). Devuelven texto SVG: los números se generan
   aquí y los textos llegan escapados con esc(). */
import { NIVELES, fmt } from './util';

/** rot: escribe el valor sobre cada punto (pronóstico del observatorio). */
export interface SerieSvg { v: (number | null)[]; c: string; w?: number; dash?: boolean; pts?: boolean; hueco?: number; rot?: boolean;
  /** Barras desde cero (lluvia) en lugar de línea; su ancho es `hueco` posiciones. */
  barras?: boolean; }
export interface Umbral { v: number; c: string; l: string; }
/** Escalas del gráfico en unidades del viewBox, para ubicar encima un recuadro flotante (ver hidrograma-aviso). */
export interface Medidas { W: number; H: number; X: (i: number) => number; Y: (v: number) => number; top: number; bottom: number; }
/** Franja de fondo entre dos valores (null = hasta el borde del eje), como las del hidrograma del observatorio. */
export interface Franja { de: number | null; a: number | null; c: string; }

/**
 * Gráfico de líneas con umbrales, banda (mínimo–máximo) y línea vertical de corte (hoy).
 * xl: etiquetas del eje X [índice, texto]; incluir: valores que el eje debe abarcar (umbrales).
 */
export function chart({ ser, thr = [], band = null, corte = null, xl = [], w = 640, h = 230, aria = "", incluir = [], dec = 2, franjas = [], ytit = '', medir, piso = null, techo = null }:
  { ser: SerieSvg[]; thr?: Umbral[]; band?: ([number, number] | null)[] | null; corte?: number | null; xl?: [number, string][];
    w?: number; h?: number; aria?: string; incluir?: (number | null)[]; dec?: number; franjas?: Franja[]; ytit?: string;
    medir?: (m: Medidas) => void; piso?: number | null; techo?: number | null }): string {
  const W = w, H = h, P = { l: ytit ? 62 : 54, r: 14, t: 14, b: 26 };
  const n = Math.max(2, ...ser.map(s => s.v.length));
  const all: number[] = [];
  ser.forEach(s => s.v.forEach(x => x != null && all.push(x)));
  thr.forEach(t => all.push(t.v));
  incluir.forEach(v => v != null && all.push(v));
  band?.forEach(b => b && all.push(b[0], b[1]));
  if (!all.length) return `<p class="vacio">Sin datos para graficar.</p>`;
  let mn = Math.min(...all), mx = Math.max(...all);
  const pad = (mx - mn) * .12 || 1; mn -= pad; mx += pad;
  /* Límites físicos del eje (humedad de 0 a 100, lluvia y viento desde 0). */
  if (piso != null) mn = Math.max(mn, piso);
  if (techo != null) mx = Math.min(mx, techo);
  const X = (i: number) => P.l + i * (W - P.l - P.r) / (n - 1), Y = (v: number) => P.t + (mx - v) * (H - P.t - P.b) / (mx - mn);
  medir?.({ W, H, X, Y, top: P.t, bottom: H - P.b });
  let g = '';
  franjas.forEach(z => {
    const y1 = Y(Math.min(mx, z.a ?? mx)), y2 = Y(Math.max(mn, z.de ?? mn));
    if (y2 > y1) g += `<rect x="${P.l}" y="${y1}" width="${W - P.l - P.r}" height="${y2 - y1}" fill="${z.c}" fill-opacity=".75"/>`;
  });
  if (ytit) g += `<text x="12" y="${(P.t + H - P.b) / 2}" transform="rotate(-90 12 ${(P.t + H - P.b) / 2})" text-anchor="middle" class="g-eje">${ytit}</text>`;
  for (let k = 0; k <= 4; k++) {
    const v = mn + (mx - mn) * k / 4;
    g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" class="g-grid"/><text x="${P.l - 8}" y="${Y(v) + 3.5}" text-anchor="end" class="g-eje">${fmt(v, dec)}</text>`;
  }
  if (band) {
    const idx = band.map((b, i) => b ? i : -1).filter(i => i >= 0);
    if (idx.length) g += `<polygon points="${idx.map(i => `${X(i)},${Y(band[i]![1])}`).join(' ')} ${[...idx].reverse().map(i => `${X(i)},${Y(band[i]![0])}`).join(' ')}" fill="#0049b9" fill-opacity=".14"/>`;
  }
  thr.forEach(t => {
    g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(t.v)}" y2="${Y(t.v)}" stroke="${t.c}" stroke-width="2"/><text x="${W - P.r - 4}" y="${Y(t.v) - 4}" text-anchor="end" class="g-umbral" fill="${t.c}">${t.l}</text>`;
  });
  if (corte != null) g += `<line x1="${X(corte)}" x2="${X(corte)}" y1="${P.t}" y2="${H - P.b}" class="g-corte"/>`;
  ser.forEach(s => {
    if (s.barras) {
      const a = Math.max(1.5, (W - P.l - P.r) / (n - 1) * (s.hueco || 1) * .8), y0 = Y(Math.max(mn, 0));
      s.v.forEach((v, i) => { if (v != null && v > 0) g += `<rect x="${(X(i) - a / 2).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${a.toFixed(1)}" height="${Math.max(.5, y0 - Y(v)).toFixed(1)}" fill="${s.c}"/>`; });
      return;
    }
    /* hueco: hasta cuántas posiciones se unen dos datos; un dato aislado se marca con un punto. */
    const hueco = s.hueco || 1, idx = s.v.map((v, i) => v == null ? -1 : i).filter(i => i >= 0);
    let d = ''; const solo: number[] = [];
    idx.forEach((i, k) => {
      const antes = k > 0 && i - idx[k - 1] <= hueco, despues = k < idx.length - 1 && idx[k + 1] - i <= hueco;
      d += (antes ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(s.v[i]!).toFixed(1);
      if (!antes && !despues) solo.push(i);
    });
    g += `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="${s.w || 2.2}" stroke-linejoin="round" ${s.dash ? 'stroke-dasharray="6 4"' : ''}/>`;
    (s.pts ? idx : solo).forEach(i => { g += `<circle cx="${X(i)}" cy="${Y(s.v[i]!)}" r="2.8" fill="${s.c}"/>`; });
    if (s.rot) idx.forEach(i => {
      const x = Math.min(W - P.r - 4, Math.max(P.l + 4, X(i))), ancla = x < X(i) ? 'end' : x > X(i) ? 'start' : 'middle';
      g += `<text x="${x}" y="${Y(s.v[i]!) - 9}" text-anchor="${ancla}" class="g-rot">${fmt(s.v[i], dec)}</text>`;
    });
  });
  xl.forEach(([i, t]) => g += `<text x="${X(i)}" y="${H - 7}" text-anchor="middle" class="g-eje">${t}</text>`);
  return `<svg class="grafico" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${aria}">${g}</svg>`;
}

/** Líneas de umbral con los colores oficiales (amarillo, naranja, rojo). */
export function lineasUmbral(u: { yellow: number | null; orange: number | null; red: number | null } | null): Umbral[] {
  if (!u) return [];
  return ([[u.yellow, 2], [u.orange, 3], [u.red, 4]] as const).filter(([v]) => v != null)
    .map(([v, n]) => ({ v: v!, c: n === 2 ? '#d4c400' : NIVELES[n].bg, l: NIVELES[n].color }));
}

/** Etiquetas de eje X repartidas: como mucho `max` marcas. */
export function marcas(textos: string[], max = 7): [number, string][] {
  if (!textos.length) return [];
  const paso = Math.max(1, Math.ceil(textos.length / max));
  return textos.map((t, i) => [i, t] as [number, string]).filter(([i]) => i % paso === 0);
}

/** Indicador semicircular del nivel de peligro (como la tarjeta de aviso del observatorio). */
export function gauge(l: number): string {
  const p = (a: number, r: number) => [32 + r * Math.cos(a * Math.PI / 180), 32 - r * Math.sin(a * Math.PI / 180)];
  const arc = (a0: number, a1: number) => { const [x0, y0] = p(a0, 26), [x1, y1] = p(a1, 26); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A26 26 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  const [nx, ny] = p(({ 2: 150, 3: 90, 4: 30 } as Record<number, number>)[l] || 150, 19);
  return `<svg class="gauge" width="64" height="40" viewBox="0 0 64 38" role="img" aria-label="Nivel de peligro ${NIVELES[l]?.nombre}">${[[2, 180, 120], [3, 120, 60], [4, 60, 0]].map(([lv, a0, a1]) => `<path d="${arc(a0, a1)}" stroke="${NIVELES[lv].bg}" stroke-width="8" fill="none"/>`).join('')}<line x1="32" y1="32" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="32" r="4" fill="#1e293b"/></svg>`;
}
