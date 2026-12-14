/* Variables del monitoreo meteorológico en tiempo real, con las escalas y textos del observatorio
   (observatorio.senamhi.gob.pe/investigadores/tiempo/temperatura, humedad, precipitacion y viento; 2026-12-11). */
import type { FeatureCollection, Position } from 'geojson';
import { ObservacionMeteo, VariableObs } from '../core/modelo-meteo';
import { colorTemp, degradadoTemp, tintaTemp } from './temperatura';
import { esc, fmt } from './util';

export type ClaveVariable = 'temperatura' | 'humedad' | 'precipitacion' | 'viento';

/** Intervalo de la escala: hasta (sin incluir) `hasta`; el último va sin tope. */
export interface Intervalo { hasta: number | null; texto: string; color: string; }

export interface VariableMeteo {
  clave: ClaveVariable;
  campo: VariableObs;
  /** «Temperatura», para títulos («Temperatura a nivel nacional»). */
  nombre: string;
  corto: string;
  unidad: string;
  /** Unidad del eje del gráfico frente a la altitud y de los intervalos. */
  unidadEje: string;
  icono: string;
  decimales: number;
  /** Textos de las listas de la pestaña «Estaciones»: los valores más altos y los más bajos (null: no se lista). */
  altos: string;
  bajos: string | null;
  /** Intervalos del histograma (temperatura: cada 4 °C, con su color). */
  intervalos: (lista: number[]) => Intervalo[];
  color: (v: number | null) => string;
  tinta: (v: number | null) => string;
  /** Leyenda del mapa: degradado y marcas. */
  leyenda: { titulo: string; degradado: string; marcas: string[] };
}

/** Escala por tramos: color del intervalo que contiene al valor. */
const porTramos = (tramos: Intervalo[]) => (v: number | null) =>
  v == null ? '#cbd5e1' : (tramos.find(t => t.hasta == null || v < t.hasta) ?? tramos[tramos.length - 1]).color;
const tintaClara = (oscuros: number) => (tramos: Intervalo[]) => (v: number | null) =>
  v != null && tramos.findIndex(t => t.hasta == null || v < t.hasta) >= oscuros ? '#ffffff' : '#111827';
const degradado = (tramos: Intervalo[]) =>
  `linear-gradient(90deg, ${tramos.map((t, i) => `${t.color} ${(100 * i / tramos.length).toFixed(1)}% ${(100 * (i + 1) / tramos.length).toFixed(1)}%`).join(', ')})`;

const HUMEDAD: Intervalo[] = [
  { hasta: 20, texto: '< 20%', color: '#c7e9b4' }, { hasta: 40, texto: '20–40%', color: '#7fcdbb' },
  { hasta: 60, texto: '40–60%', color: '#41b6c4' }, { hasta: 80, texto: '60–80%', color: '#2c7fb8' },
  { hasta: null, texto: '≥ 80%', color: '#253494' },
];
const LLUVIA: Intervalo[] = [
  { hasta: 0.01, texto: 'Sin lluvia', color: '#e2e8f0' }, { hasta: 2.5, texto: '< 2.5', color: '#9ecae1' },
  { hasta: 7.6, texto: '2.5–7.6', color: '#4292c6' }, { hasta: 15, texto: '7.6–15', color: '#2171b5' },
  { hasta: null, texto: '≥ 15', color: '#08306b' },
];
const VIENTO: Intervalo[] = [
  { hasta: 1, texto: 'Calma', color: '#c6dbef' }, { hasta: 12, texto: 'Débil', color: '#9ecae1' },
  { hasta: 30, texto: 'Moderado', color: '#4292c6' }, { hasta: 50, texto: 'Fuerte', color: '#f2c94c' },
  { hasta: null, texto: 'Muy fuerte', color: '#f2994a' },
];

/** Temperatura: barras cada 4 °C entre la mínima y la máxima de la red. */
function intervalosTemperatura(lista: number[]): Intervalo[] {
  if (!lista.length) return [];
  const desde = Math.floor(Math.min(...lista) / 4) * 4, hasta = Math.floor(Math.max(...lista) / 4) * 4 + 4;
  const r: Intervalo[] = [];
  for (let t = desde; t < hasta; t += 4) r.push({ hasta: t + 4, texto: String(t + 4), color: colorTemp(t + 2) });
  return r;
}

export const VARIABLES: Record<ClaveVariable, VariableMeteo> = {
  temperatura: {
    clave: 'temperatura', campo: 'temperature', nombre: 'Temperatura', corto: 'Temperatura', unidad: '°C', unidadEje: '°C', icono: 'bx-sun', decimales: 1,
    altos: 'Más cálidas', bajos: 'Más frías', intervalos: intervalosTemperatura, color: colorTemp, tinta: tintaTemp,
    leyenda: { titulo: 'Temperatura', degradado: degradadoTemp(-20, 40), marcas: ['-20°', '-10°', '0°', '10°', '20°', '30°', '40°'] },
  },
  humedad: {
    clave: 'humedad', campo: 'humidity', nombre: 'Humedad relativa', corto: 'Humedad', unidad: '%', unidadEje: '%', icono: 'bx-droplet', decimales: 0,
    altos: 'Más húmedas', bajos: 'Más secas', intervalos: () => HUMEDAD, color: porTramos(HUMEDAD), tinta: tintaClara(3)(HUMEDAD),
    leyenda: { titulo: 'Humedad', degradado: degradado(HUMEDAD), marcas: ['0', '20', '40', '60', '80', '100'] },
  },
  precipitacion: {
    clave: 'precipitacion', campo: 'precipitation', nombre: 'Precipitación', corto: 'Precipitación', unidad: 'mm', unidadEje: 'mm/h', icono: 'bx-cloud-rain', decimales: 1,
    altos: 'Más lluviosas', bajos: null, intervalos: () => LLUVIA, color: porTramos(LLUVIA), tinta: tintaClara(2)(LLUVIA),
    leyenda: { titulo: 'Lluvia', degradado: degradado(LLUVIA), marcas: ['0', '2.5', '7.6', '15'] },
  },
  viento: {
    clave: 'viento', campo: 'windSpeed', nombre: 'Viento', corto: 'Velocidad del viento', unidad: 'km/h', unidadEje: 'km/h', icono: 'bx-wind', decimales: 1,
    altos: 'Más ventosas', bajos: null, intervalos: () => VIENTO, color: porTramos(VIENTO), tinta: () => '#111827',
    leyenda: { titulo: 'Viento', degradado: degradado(VIENTO), marcas: ['1', '12', '30', '50'] },
  },
};

export const LISTA_VARIABLES = Object.values(VARIABLES);

export const valorDe = (o: ObservacionMeteo, v: VariableMeteo) => o[v.campo] as number | null;

/** Flecha hacia donde sopla el viento (la dirección indica de dónde viene). */
export function flechaViento(grados: number | null | undefined): string {
  if (grados == null) return '';
  return ['↓', '↙', '←', '↖', '↑', '↗', '→', '↘'][Math.round(((grados % 360) + 360) % 360 / 45) % 8];
}

/** Texto del valor en el mapa y las listas: «29.3°», «84 %», «0.4 mm», «↙ 4.7 km/h». */
export function textoValor(o: ObservacionMeteo, v: VariableMeteo): string {
  const x = valorDe(o, v);
  if (x == null) return '—';
  if (v.clave === 'temperatura') return `${fmt(x, 1)}°`;
  if (v.clave === 'humedad') return `${fmt(x, 0)} %`;
  if (v.clave === 'precipitacion') return `${fmt(x, 1)} mm`;
  return `${flechaViento(o.windDirection)} ${fmt(x, 1)} km/h`.trim();
}

/** Cuántas estaciones caen en cada intervalo. */
export function conteo(valores: number[], tramos: Intervalo[]): number[] {
  const c = tramos.map(() => 0);
  for (const x of valores) {
    const i = tramos.findIndex(t => t.hasta == null || x < t.hasta);
    c[i < 0 ? tramos.length - 1 : i]++;
  }
  return c;
}

/** «Estaciones por intervalo»: barras con el color de su intervalo. */
export function histograma(valores: number[], tramos: Intervalo[], etiquetas: string[], aria: string): string {
  const c = conteo(valores, tramos), W = 240, H = 120, P = { l: 30, r: 6, t: 8, b: 22 };
  const max = Math.max(1, ...c), paso = escalon(max), tope = Math.ceil(max / paso) * paso;
  const ancho = (W - P.l - P.r) / Math.max(1, c.length), Y = (v: number) => P.t + (H - P.t - P.b) * (1 - v / tope);
  let g = '';
  for (let v = 0; v <= tope; v += paso) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" class="g-grid"/><text x="${P.l - 5}" y="${Y(v) + 3}" text-anchor="end" class="g-eje">${v}</text>`;
  c.forEach((n, i) => {
    const x = P.l + i * ancho;
    g += `<rect x="${(x + ancho * .12).toFixed(1)}" y="${Y(n).toFixed(1)}" width="${(ancho * .76).toFixed(1)}" height="${(Y(0) - Y(n)).toFixed(1)}" fill="${tramos[i].color}" rx="1"><title>${esc(etiquetas[i])}: ${n}</title></rect>`;
    g += `<text x="${(x + ancho / 2).toFixed(1)}" y="${H - 7}" text-anchor="middle" class="g-eje">${esc(etiquetas[i])}</text>`;
  });
  return `<svg class="grafico" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(aria)}">${g}</svg>`;
}

/** Valor frente a la altitud de la estación: un punto por estación, con el color de su valor. */
export function dispersion(puntos: { x: number; y: number; c: string }[], aria: string): string {
  const W = 240, H = 140, P = { l: 38, r: 8, t: 8, b: 20 };
  if (!puntos.length) return `<p class="vacio">Sin datos.</p>`;
  const xs = puntos.map(p => p.x), xmin = Math.min(0, ...xs), xmax0 = Math.max(...xs);
  const px = escalon(xmax0 - xmin || 1, 5), xmax = Math.max(xmin + px, Math.ceil(xmax0 / px) * px);
  const ymax = Math.max(1000, Math.ceil(Math.max(...puntos.map(p => p.y)) / 1000) * 1000), py = escalon(ymax, 6);
  const X = (v: number) => P.l + (v - xmin) * (W - P.l - P.r) / (xmax - xmin), Y = (v: number) => P.t + (H - P.t - P.b) * (1 - v / ymax);
  let g = '';
  for (let v = 0; v <= ymax; v += py) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" class="g-grid"/><text x="${P.l - 4}" y="${Y(v) + 3}" text-anchor="end" class="g-eje">${v.toLocaleString('en-US')}</text>`;
  for (let v = xmin; v <= xmax + 1e-9; v += px) g += `<text x="${X(v)}" y="${H - 6}" text-anchor="middle" class="g-eje">${fmt(v, 0)}</text>`;
  for (const p of puntos) g += `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="2.6" fill="${p.c}" fill-opacity=".85"/>`;
  return `<svg class="grafico" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(aria)}">${g}</svg>`;
}

/** Paso «redondo» (1, 2, 5, 10, …) para unas `n` marcas. */
function escalon(rango: number, n = 5): number {
  const bruto = rango / n, p = 10 ** Math.floor(Math.log10(bruto || 1)), k = bruto / p;
  return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10) * p;
}

/** Departamento que contiene el punto (capa departamentos.geojson, propiedad DEPARTAMEN). */
export function departamentoDe(deps: FeatureCollection | null, lat: number, lon: number): string | null {
  for (const f of deps?.features ?? []) {
    if (poligonos(f.geometry).some(a => dentro(a, lat, lon))) return String(f.properties?.['DEPARTAMEN'] ?? '') || null;
  }
  return null;
}

/** Rectángulo [oeste, sur, este, norte] de un departamento. */
export function cajaDe(deps: FeatureCollection | null, nombre: string): [number, number, number, number] | null {
  const f = deps?.features.find(x => x.properties?.['DEPARTAMEN'] === nombre);
  if (!f) return null;
  let o = 180, s = 90, e = -180, n = -90;
  for (const anillos of poligonos(f.geometry)) for (const [x, y] of anillos[0]) { o = Math.min(o, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return [o, s, e, n];
}

const poligonos = (g: FeatureCollection['features'][number]['geometry']): Position[][][] =>
  g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];

function dentro(anillos: Position[][], lat: number, lon: number): boolean {
  let adentro = false;
  for (const anillo of anillos) {
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) adentro = !adentro;
    }
  }
  return adentro;
}
