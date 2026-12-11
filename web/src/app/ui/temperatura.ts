/* Escala de temperatura del observatorio (leyenda «Temperatura mínima y máxima», -20 °C a 40 °C). */

/** Paradas de la escala: °C → color. */
const PARADAS: [number, [number, number, number]][] = [
  [-20, [139, 92, 246]], [-10, [59, 130, 246]], [0, [6, 182, 212]], [10, [34, 197, 94]],
  [17, [163, 230, 53]], [21, [250, 204, 21]], [26, [249, 115, 22]], [32, [239, 68, 68]], [40, [185, 28, 28]],
];

/** Color de fondo para una temperatura (interpolado entre las paradas). */
export function colorTemp(t: number | null | undefined): string {
  if (t == null || !Number.isFinite(t)) return '#cbd5e1';
  const [r, g, b] = rgb(t);
  return `rgb(${r} ${g} ${b})`;
}

/** Texto legible sobre colorTemp: oscuro sobre amarillos y verdes, blanco sobre rojos y azules. */
export function tintaTemp(t: number | null | undefined): string {
  if (t == null || !Number.isFinite(t)) return '#1f2937';
  const [r, g, b] = rgb(t);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111827' : '#ffffff';
}

/** Degradado CSS de la escala entre dos temperaturas (barra de la ficha y de la leyenda). */
export function degradadoTemp(desde = -20, hasta = 40): string {
  const pasos = PARADAS.filter(([t]) => t > desde && t < hasta).map(([t]) => t);
  const puntos = [desde, ...pasos, hasta].map(t => `${colorTemp(t)} ${(100 * (t - desde) / (hasta - desde)).toFixed(1)}%`);
  return `linear-gradient(90deg, ${puntos.join(', ')})`;
}

/** Posición (0 a 100 %) de una temperatura dentro de un rango. */
export const posicion = (t: number, desde: number, hasta: number) =>
  hasta === desde ? 50 : Math.min(100, Math.max(0, 100 * (t - desde) / (hasta - desde)));

/** «25» → 25; vacío o no numérico → null (la API envía las temperaturas como texto). */
export const grados = (v: string | number | null | undefined): number | null => {
  const n = v == null || v === '' ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};

function rgb(t: number): [number, number, number] {
  if (t <= PARADAS[0][0]) return PARADAS[0][1];
  for (let i = 1; i < PARADAS.length; i++) {
    const [t1, c1] = PARADAS[i];
    if (t <= t1) {
      const [t0, c0] = PARADAS[i - 1];
      const k = (t - t0) / (t1 - t0);
      return [0, 1, 2].map(j => Math.round(c0[j] + k * (c1[j] - c0[j]))) as [number, number, number];
    }
  }
  return PARADAS[PARADAS.length - 1][1];
}
