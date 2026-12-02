/* Pronóstico por día, como el observatorio pero con el último pronóstico de cada estación (como PHISIS): cada día toma
   el nivel del pronóstico más reciente que lo cubre; si ninguno lo cubre, la estación queda «sin pronóstico ese día». */
import { DiaPronosticado, PronosticoPublico, SeriePronostico } from '../../core/modelo';
import { COLOR_FRANJA } from '../avisos/hidrograma-aviso';
import { Medidas, Umbral, chart } from '../../ui/graficos';
import { PuntoFlotante } from '../../ui/grafico-flotante';
import { NIVELES, esc, fechaLarga, fmt, leerIso, unidad } from '../../ui/util';

const TZ = 'America/Lima';

/** Fecha de hoy en Lima, «2026-12-02». */
export const hoyLima = (ahora = new Date()) => ahora.toLocaleDateString('en-CA', { timeZone: TZ });

/** «Martes 1». */
export function nombreDia(d: string): string {
  const t = leerIso(d).toLocaleDateString('es-PE', { timeZone: TZ, weekday: 'long', day: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** «martes 1 de diciembre». */
export const diaLargo = (d: string) => leerIso(d).toLocaleDateString('es-PE', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });

/** «1 dic.» */
export const diaCorto = (d: string | null | undefined) => d ? leerIso(d).toLocaleDateString('es-PE', { timeZone: TZ, day: 'numeric', month: 'short' }) : '—';

/** Días con algún pronóstico, desde hoy (los días ya pasados de una emisión no se muestran). */
export function diasPronosticados(ps: PronosticoPublico[], hoy: string): string[] {
  return [...new Set(ps.flatMap(p => p.days.map(d => d.date)))].filter(d => d >= hoy).sort();
}

/** Estación en un día: su promedio y su nivel (0 = sin pronóstico ese día). */
export interface FilaDia { p: PronosticoPublico; d: DiaPronosticado | null; n: number; }

export function filasDelDia(ps: PronosticoPublico[], dia: string | null): FilaDia[] {
  return ps.map(p => {
    const d = dia ? p.days.find(x => x.date === dia) ?? null : null;
    return { p, d, n: d ? d.level.code || 1 : 0 };
  });
}

/** «5,890.50 m³/s». */
export const valorDia = (f: FilaDia) => f.d?.mean != null ? `${fmt(f.d.mean)} ${unidad(f.p.unit)}` : null;

/** Texto del estado pronosticado (chip de la ficha). */
export function estadoPronosticado(n: number): string {
  return n >= 2 ? `Alcanza umbral ${NIVELES[n].color.toLowerCase()}` : n === 1 ? 'Sin alcanzar umbrales' : 'Sin pronóstico vigente';
}

const umbralDe = (s: SeriePronostico, n: number) => n === 4 ? s.thresholds?.red : n === 3 ? s.thresholds?.orange : n === 2 ? s.thresholds?.yellow : null;

/** Resumen como el del observatorio: último observado, hacia dónde va, rango y umbral que alcanza. */
export function narrativa(s: SeriePronostico): string {
  const v = s.variable === 'FLOW' ? 'Caudal' : 'Nivel', u = unidad(s.unit);
  const obs = [...s.points].reverse().find(p => p.observed != null);
  const pron = s.points.filter(p => p.mean != null);
  const ult = pron[pron.length - 1];
  if (!ult) return 'La emisión no tiene días pronosticados.';
  const corto = (d: string) => leerIso(d).toLocaleDateString('es-PE', { timeZone: TZ, day: 'numeric', month: 'long' });
  let t = obs ? `${v} observado de ${fmt(obs.observed)} ${u} al ${corto(obs.date)}. ` : '';
  const base = obs?.observed ?? pron[0].mean!;
  const cambio = base ? (ult.mean! - base) / Math.abs(base) : 0;
  const hacia = cambio > .01 ? 'un ascenso' : cambio < -.01 ? 'un descenso' : 'un comportamiento estable';
  t += `Se espera ${hacia} hacia el ${corto(ult.date)}, con ${fmt(ult.mean)} ${u}`;
  if (ult.min != null && ult.max != null) t += ` (rango ${fmt(ult.min)} – ${fmt(ult.max)})`;
  const peor = Math.max(0, ...pron.map(p => p.level ?? 0));
  const umbral = umbralDe(s, peor);
  return t + (peor >= 2 && umbral != null
    ? `, alcanzando el umbral ${NIVELES[peor].color.toLowerCase()} de ${fmt(umbral)} ${u}.`
    : ', sin alcanzar umbrales de aviso.');
}

/** Umbrales del pronóstico como etiquetas (rojo, naranja, amarillo). */
export function chipsUmbral(s: SeriePronostico): { t: string; v: string; n: number }[] {
  const u = s.thresholds;
  if (!u) return [];
  return ([[4, u.red], [3, u.orange], [2, u.yellow]] as const).filter(([, v]) => v != null)
    .map(([n, v]) => ({ n, t: NIVELES[n].color, v: `${fmt(v)} ${unidad(s.unit)}` }));
}

export interface GraficoPronostico { svg: string; medidas: Medidas | undefined; puntos: PuntoFlotante[]; }

/** Observado, pronosticado (punteado, con el valor en cada punto), rango mín–máx y umbrales A, N y R. */
export function graficoPronostico(s: SeriePronostico): GraficoPronostico | null {
  const pts = s.points;
  if (!pts.length) return null;
  const ultObs = pts.map(p => p.observed != null).lastIndexOf(true);
  /* La línea pronosticada arranca en el último observado para que se lea continua. */
  const media = pts.map((p, i) => i === ultObs && p.mean == null ? p.observed : p.mean);
  const u = s.thresholds, un = unidad(s.unit), var_ = s.variable === 'FLOW' ? 'Caudal' : 'Nivel';
  const thr: Umbral[] = !u ? [] : ([[u.yellow, COLOR_FRANJA.yellow, 'A'], [u.orange, COLOR_FRANJA.orange, 'N'], [u.red, COLOR_FRANJA.red, 'R']] as const)
    .filter(([v]) => v != null).map(([v, c, l]) => ({ v: v!, c: c === COLOR_FRANJA.yellow ? '#d4c400' : c, l }));
  let medidas: Medidas | undefined;
  const svg = chart({
    medir: m => (medidas = m),
    ser: [{ v: pts.map(p => p.observed), c: '#1d4ed8', w: 2.4, pts: true }, { v: media, c: '#1d4ed8', dash: true, pts: true, rot: true }],
    /* El rango también nace en el último observado (ancho cero) y se abre hacia el pronóstico, sin corte brusco. */
    band: pts.map((p, i) => p.min != null && p.max != null ? [p.min, p.max] as [number, number]
      : i === ultObs && p.observed != null ? [p.observed, p.observed] as [number, number] : null),
    thr, corte: ultObs >= 0 ? ultObs : null, w: 640, h: 300, ytit: esc(`${var_} (${un})`),
    xl: pts.map((p, i) => [i, leerIso(p.date).toLocaleDateString('es-PE', { timeZone: TZ, day: 'numeric', month: 'short' })] as [number, string]),
    aria: esc(`Pronóstico de ${s.stationName}`),
  });
  const umbrales = chipsUmbral(s).map(c => ({ t: `Umbral ${c.t.toLowerCase()}`, v: c.v, c: NIVELES[c.n].bg }));
  const puntos = pts.flatMap((p, i): PuntoFlotante[] => {
    const v = p.observed ?? p.mean;
    if (v == null) return [];
    const filas = p.observed != null
      ? [{ t: `${var_} observado`, v: `${fmt(p.observed)} ${un}`, fuerte: true }]
      : [{ t: `${var_} pronosticado`, v: `${fmt(p.mean)} ${un}`, fuerte: true },
         ...(p.min != null && p.max != null ? [{ t: 'Rango mín–máx', v: `${fmt(p.min)} – ${fmt(p.max)} ${un}` }] : [])];
    return [{ i, v, fecha: fechaLarga(leerIso(p.date), false), filas: [...filas, ...umbrales] }];
  });
  return { svg, medidas, puntos };
}
