/* Formato, fechas (hora de Lima), niveles y tendencias con las convenciones del observatorio. */
import { Nivel, Tendencia } from '../core/modelo';

export const esc = (v: unknown) => v == null ? '' : String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Números como el observatorio: 16,906.45 (null → «—»). */
export function fmt(v: number | null | undefined, d = 2): string {
  if (v == null || !Number.isFinite(+v)) return '—';
  return (+v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
export const unidad = (u: string | null | undefined) => u === 'm3/s' ? 'm³/s' : u ?? '';
export const norm = (s: string) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** «RÍO HUALLAGA» → «Río Huallaga». */
export const titulo = (t: string | null | undefined) =>
  t ? t.toLowerCase().replace(/(^|[\s(/.-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : '';
/** «RÍO NAPO» o «NAPO» → «Río Napo». */
export const rio = (t: string | null | undefined) => { const x = titulo(t); return /^r[ií]o /i.test(x) ? x : 'Río ' + x; };

/* ---------- fechas: siempre en hora de Lima ---------- */
const TZ = { timeZone: 'America/Lima' } as const;
export const hm = (d: Date) => d.toLocaleTimeString('es-PE', { ...TZ, hour: '2-digit', minute: '2-digit', hour12: false });
/** «26 nov.» */
export const diaMes = (d: Date) => d.toLocaleDateString('es-PE', { ...TZ, day: 'numeric', month: 'short' });
/** «26 nov. · 15:54 h» */
export const momento = (d: Date | null) => d ? `${diaMes(d)} · ${hm(d)} h` : '—';
/** «26 de noviembre» */
export const diaLargo = (d: Date) => d.toLocaleDateString('es-PE', { ...TZ, day: 'numeric', month: 'long' });
/** «domingo, 29 de noviembre de 2026, 3:00 p. m.» (recuadro flotante, como el observatorio); sin hora: «domingo, 29 de noviembre de 2026». */
export const fechaLarga = (d: Date, conHora = true) => d.toLocaleString('es-PE', { ...TZ, weekday: 'long', day: 'numeric', month: 'long',
  year: 'numeric', ...(conHora ? { hour: 'numeric', minute: '2-digit', hour12: true } : {}) });
export function relativo(x: Date, ahora = Date.now()): string {
  const m = Math.round((ahora - x.getTime()) / 60000);
  if (m < 1) return 'hace instantes';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`;
}
/** «26/11/2026 06:00 horas» → Date. */
export function leerFecha(t: string | null | undefined): Date | null {
  const m = t?.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/);
  return m ? new Date(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:00-05:00`) : null;
}
/** ISO local de Lima «2026-11-26T08:00» o «2026-11-26» → Date. */
export const leerIso = (t: string) => new Date(t.length === 10 ? `${t}T12:00:00-05:00` : `${t}:00-05:00`);
/** «26/11/2026 06:00 horas» → «26/11 06:00». */
export const corta = (t: string | null | undefined) => t ? t.replace(/^(\d{2}\/\d{2})\/\d{4} (\d{2}:\d{2}).*$/, '$1 $2') : '—';

/* ---------- niveles: nombres de aviso (Moderada…) y de monitoreo por color (Amarillo…) ---------- */
export interface Estilo { bg: string; tx: string; nombre: string; color: string; }
export const NIVELES: Record<number, Estilo> = {
  0: { bg: 'transparent', tx: 'var(--ink-muted)', nombre: 'Sin dato', color: 'Sin dato' },
  1: { bg: '#ffffff', tx: '#334155', nombre: 'Normal', color: 'Normal' },
  2: { bg: '#ffff00', tx: '#000000', nombre: 'Moderada', color: 'Amarillo' },
  3: { bg: '#ffa500', tx: '#ffffff', nombre: 'Fuerte', color: 'Naranja' },
  4: { bg: '#ff0000', tx: '#ffffff', nombre: 'Extrema', color: 'Rojo' },
};
export const estilo = (n: Nivel | number | null | undefined) => NIVELES[typeof n === 'number' ? n : n?.code ?? 0] ?? NIVELES[0];

export const TENDENCIA: Record<Tendencia, { texto: string; icono: string; color: string }> = {
  RISING: { texto: 'Ascenso', icono: 'bx-up-arrow-alt', color: '#dc2626' },
  SLIGHT_RISE: { texto: 'Ligero ascenso', icono: 'bx-trending-up', color: '#ea580c' },
  STABLE: { texto: 'Estable', icono: 'bx-right-arrow-alt', color: '#0049b9' },
  SLIGHT_FALL: { texto: 'Ligero descenso', icono: 'bx-trending-down', color: '#0891b2' },
  FALLING: { texto: 'Descenso', icono: 'bx-down-arrow-alt', color: '#0e7490' },
};
