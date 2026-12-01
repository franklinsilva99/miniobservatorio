/* Hidrograma del aviso como el observatorio: franjas de color por umbral según el sentido (avenida o vaciante), la serie
   guardada al emitirlo y la tabla «Lectura del periodo». */
import { AvisoDetalle, Umbrales } from '../../core/modelo';
import { chart, Franja, marcas } from '../../ui/graficos';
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

/** SVG del hidrograma; null si el aviso no guardó serie. */
export function graficoAviso(d: AvisoDetalle): string | null {
  if (!d.series.length) return null;
  const fechas = d.series.map(p => leerIso(p.date));
  const et = fechas.map(x => x.toLocaleString('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }));
  const u = d.thresholds;
  const var_ = d.variable === 'FLOW' ? 'Caudal' : 'Nivel';
  return chart({
    ser: [{ v: d.series.map(p => p.value), c: '#1e3a8a', w: 2.4, hueco: 12 }],
    franjas: franjas(u, d.direction === 'VACIANTE'),
    thr: !u && d.redThreshold != null ? [{ v: d.redThreshold, c: COLOR_FRANJA.red, l: 'Umbral rojo' }] : [],
    incluir: u ? [u.yellow, u.orange, u.red] : [d.redThreshold],
    xl: marcas(et, 3), w: 360, h: 240, ytit: esc(`${var_} (${unidad(d.unit)})`),
    aria: esc(`${tituloHidrograma(d)}, aviso ${d.number}`),
  });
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
