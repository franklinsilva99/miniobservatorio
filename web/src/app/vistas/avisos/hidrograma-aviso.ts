/* Hidrograma del aviso como el observatorio: franjas de color por umbral según el sentido (avenida o vaciante), la serie
   guardada al emitirlo y la tabla «Lectura del periodo». */
import { AvisoDetalle, Umbrales } from '../../core/modelo';
import { chart, Franja, marcas, Medidas } from '../../ui/graficos';
import { PuntoFlotante } from '../../ui/grafico-flotante';
import { esc, fmt, leerIso, titulo, unidad } from '../../ui/util';

/** Colores de las franjas y de la leyenda (amarillo, naranja y rojo oficiales). */
export const COLOR_FRANJA = { yellow: '#ffff00', orange: '#ffa500', red: '#ff0000' } as const;

/** Avenida: el peligro crece hacia arriba; vaciante: hacia abajo (el rojo es el umbral más bajo). */
export function franjas(u: Umbrales | null, vaciante: boolean): Franja[] {
  if (!u || u.yellow == null || u.orange == null || u.red == null) return [];
  return vaciante
    ? [{ de: u.orange, a: u.yellow, c: COLOR_FRANJA.yellow }, { de: u.red, a: u.orange, c: COLOR_FRANJA.orange },
       { de: null, a: u.red, c: COLOR_FRANJA.red }]
    : [{ de: u.yellow, a: u.orange, c: COLOR_FRANJA.yellow }, { de: u.orange, a: u.red, c: COLOR_FRANJA.orange },
       { de: u.red, a: null, c: COLOR_FRANJA.red }];
}

export function tituloHidrograma(d: AvisoDetalle): string {
  return `Hidrograma de ${d.variable === 'FLOW' ? 'caudal' : 'nivel'} del ${titulo(d.waterBody)}`;
}

const HORA = 3_600_000;
const TZ = 'America/Lima';

/**
 * Serie en una rejilla horaria real, como el eje de tiempo de PHISIS: cada dato cae en su hora, el eje llega hasta el fin
 * de eje del aviso (aunque no haya datos nuevos) y los datos se unen aunque haya horas sin lectura (estaciones
 * convencionales con un dato al día).
 */
export function rejillaHoraria(d: AvisoDetalle): { v: (number | null)[]; xl: [number, string][]; ultimo: number; t0: number } | null {
  const pts = d.series.map(p => ({ t: leerIso(p.date).getTime(), v: p.value })).filter(p => Number.isFinite(p.t));
  if (!pts.length) return null;
  const t0 = Math.min(...pts.map(p => p.t));
  const tDatos = Math.max(...pts.map(p => p.t));
  const tFin = Math.max(tDatos, d.axisEnd ? leerIso(d.axisEnd).getTime() : tDatos);
  const n = Math.round((tFin - t0) / HORA) + 1;
  const v: (number | null)[] = Array(n).fill(null);
  pts.forEach(p => { if (p.v != null) v[Math.round((p.t - t0) / HORA)] = p.v; });
  const hora = (i: number) => new Date(t0 + i * HORA);
  const dias = v.map((_, i) => i).filter(i => hora(i).toLocaleString('es-PE', { timeZone: TZ, hour: '2-digit', hour12: false }) === '00');
  const xl: [number, string][] = dias.length >= 2
    ? marcas(dias.map(i => hora(i).toLocaleDateString('es-PE', { timeZone: TZ, day: '2-digit', month: 'short' })), 6).map(([k, t]) => [dias[k], t])
    : marcas(v.map((_, i) => hora(i).toLocaleString('es-PE', { timeZone: TZ, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })), 4);
  return { v, xl, ultimo: Math.round((tDatos - t0) / HORA), t0 };
}

/** Hidrograma listo para el recuadro flotante: SVG, escalas y, por cada dato, fecha, valor y umbrales. */
export interface HidrogramaSvg { svg: string; medidas: Medidas; puntos: PuntoFlotante[]; }

/** «domingo, 29 de noviembre de 2026, 3:00 p. m.», como el observatorio. */
const fechaLarga = (t: number) => new Date(t).toLocaleString('es-PE', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long',
  year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

/** null si el aviso no guardó serie. */
export function graficoAviso(d: AvisoDetalle): HidrogramaSvg | null {
  const r = rejillaHoraria(d);
  if (!r) return null;
  const u = d.thresholds;
  const var_ = d.variable === 'FLOW' ? 'Caudal' : 'Nivel';
  let medidas: Medidas | undefined;
  const svg = chart({
    medir: m => (medidas = m),
    ser: [{ v: r.v, c: '#1e3a8a', w: 2.4, hueco: Infinity, pts: true }],
    franjas: franjas(u, d.direction === 'VACIANTE'),
    thr: !u && d.redThreshold != null ? [{ v: d.redThreshold, c: COLOR_FRANJA.red, l: 'Umbral rojo' }] : [],
    incluir: u ? [u.yellow, u.orange, u.red] : [d.redThreshold],
    corte: r.ultimo < r.v.length - 1 ? r.ultimo : null,
    xl: r.xl, w: 360, h: 240, ytit: esc(`${var_} (${unidad(d.unit)})`),
    aria: esc(`${tituloHidrograma(d)}, aviso ${d.number}`),
  });
  if (!medidas) return null;
  const un = unidad(d.unit);
  const umbrales = u ? [{ t: 'Umbral amarillo', v: `${fmt(u.yellow)} ${un}`, c: COLOR_FRANJA.yellow },
    { t: 'Umbral naranja', v: `${fmt(u.orange)} ${un}`, c: COLOR_FRANJA.orange },
    { t: 'Umbral rojo', v: `${fmt(u.red)} ${un}`, c: COLOR_FRANJA.red }] : [];
  const puntos = r.v.flatMap((v, i): PuntoFlotante[] => v == null ? [] : [{ i, v, fecha: fechaLarga(r.t0 + i * HORA),
    filas: [{ t: var_, v: `${fmt(v)} ${un}`, fuerte: true }, ...umbrales] }]);
  return { svg, medidas, puntos };
}

export interface FilaLectura { t: string; v: string; c?: string; }

/** Resumen de la serie del aviso: lecturas, periodo, extremos, variación, distancia al rojo y umbrales. */
export function lecturaPeriodo(d: AvisoDetalle): FilaLectura[] {
  const con = d.series.filter(p => p.value != null) as { date: string; value: number }[];
  if (!con.length) return [];
  const u = unidad(d.unit), vals = con.map(p => p.value);
  const fecha = (t: string) => leerIso(t).toLocaleString('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).replace(',', '');
  const ultimo = vals[vals.length - 1], rojo = d.thresholds?.red ?? d.redThreshold;
  const vaciante = d.direction === 'VACIANTE';
  const filas: FilaLectura[] = [
    { t: 'Lecturas del periodo', v: String(con.length) },
    { t: 'Periodo cubierto', v: `${fecha(con[0].date)} — ${fecha(con[con.length - 1].date)}` },
    { t: `${d.variable === 'FLOW' ? 'Caudal' : 'Nivel'} máximo`, v: `${fmt(Math.max(...vals))} ${u}` },
    { t: `${d.variable === 'FLOW' ? 'Caudal' : 'Nivel'} mínimo`, v: `${fmt(Math.min(...vals))} ${u}` },
    { t: 'Variación en el periodo', v: `${ultimo - vals[0] >= 0 ? '+' : '−'}${fmt(Math.abs(ultimo - vals[0]))} ${u}` },
  ];
  if (rojo != null) {
    const pasa = vaciante ? rojo - ultimo : ultimo - rojo;
    filas.push({ t: pasa >= 0 ? (vaciante ? 'Por debajo del umbral rojo' : 'Por encima del umbral rojo')
      : (vaciante ? 'Por encima del umbral rojo' : 'Por debajo del umbral rojo'), v: `${fmt(Math.abs(pasa))} ${u}` });
  }
  if (d.thresholds) {
    filas.push({ t: 'Umbral amarillo', v: `${fmt(d.thresholds.yellow)} ${u}`, c: COLOR_FRANJA.yellow },
      { t: 'Umbral naranja', v: `${fmt(d.thresholds.orange)} ${u}`, c: COLOR_FRANJA.orange },
      { t: 'Umbral rojo', v: `${fmt(d.thresholds.red)} ${u}`, c: COLOR_FRANJA.red });
  }
  return filas;
}

/** «2026-11-27 06:00» → «27/11/2026 · 06:00 horas». */
export function registro(t: string | null | undefined): string {
  const m = t?.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]} · ${m[4]} horas` : '—';
}
