/* Gráficos del resumen del pronóstico meteorológico, como el observatorio: evolución nacional y zonas por máxima. */
import { PronosticoMeteo } from '../../core/modelo-meteo';
import { colorTemp, grados } from '../../ui/temperatura';

export interface PuntoSerie { x: number; y: number; v: number; }

/** Promedio nacional de máximas y mínimas por día, con coordenadas para un SVG de 240 × 110. */
export function evolucion(zonas: PronosticoMeteo[], dias: string[], etiqueta: (d: string) => string) {
  const prom = (d: string, campo: 'n_tem_max' | 'n_tem_min') => {
    const v = zonas.map(z => grados(z.pronostico.find(x => x.d_fec_diapron === d)?.[campo])).filter((x): x is number => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const max = dias.map(d => prom(d, 'n_tem_max')), min = dias.map(d => prom(d, 'n_tem_min'));
  const todos = [...max, ...min].filter((x): x is number => x != null);
  if (!todos.length) return null;
  const bajo = Math.floor((Math.min(...todos) - 2) / 2) * 2, alto = Math.ceil((Math.max(...todos) + 2) / 2) * 2;
  const W = 240, H = 110, izq = 34, der = 26, arr = 6, aba = 18;
  const X = (i: number) => dias.length < 2 ? (izq + W - der) / 2 : izq + i * (W - izq - der) / (dias.length - 1);
  const Y = (v: number) => arr + (H - arr - aba) * (1 - (v - bajo) / (alto - bajo));
  const serie = (vs: (number | null)[]): PuntoSerie[] => vs.flatMap((v, i) => v == null ? [] : [{ x: X(i), y: Y(v), v }]);
  const paso = Math.max(2, Math.ceil((alto - bajo) / 7 / 2) * 2);
  const ejes = [] as { y: number; t: number }[];
  for (let t = bajo; t <= alto; t += paso) ejes.push({ y: Y(t), t });
  return {
    W, H, izq, der, ejes,
    max: serie(max), min: serie(min),
    linea: (ps: PuntoSerie[]) => ps.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    etiquetas: dias.map((d, i) => ({ x: X(i), t: etiqueta(d) })),
  };
}

/** Zonas por máxima del día en rangos de 4 °C (≤16, 16–20 … 32–36, >36), con la altura relativa de cada barra. */
export function histograma(maximas: (number | null)[]) {
  const cortes = [16, 20, 24, 28, 32, 36];
  const barras = [...cortes.map((c, i) => ({ t: String(c), desde: i ? cortes[i - 1] : -Infinity, hasta: c })),
    { t: '>36', desde: 36, hasta: Infinity }]
    .map(b => ({ ...b, c: maximas.filter(v => v != null && v > b.desde && v <= b.hasta).length, color: colorTemp(Number.isFinite(b.hasta) ? b.hasta - 2 : 38) }));
  const tope = Math.max(1, ...barras.map(b => b.c));
  return barras.map(b => ({ ...b, h: 100 * b.c / tope }));
}
