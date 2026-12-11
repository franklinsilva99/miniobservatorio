import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PoligonosAviso } from '../core/modelo-meteo';

/* Misma proyección que tools/miniatura-peru.mjs (silueta de fondo): mantener iguales. */
const LON0 = -81.4, LAT0 = 0.1, K = 10;
const COLOR: Record<number, string> = { 1: '#22c55e', 2: '#ffff00', 3: '#ffa500', 4: '#ff0000' };

type Anillo = number[][];

/** Anillo proyectado al lienzo de la silueta, sin puntos repetidos a la resolución de la miniatura (0.5 unidades). */
function anillo(r: Anillo): string {
  let s = '', px = NaN, py = NaN, n = 0;
  for (const [lon, lat] of r) {
    const x = Math.round((lon - LON0) * K * 2) / 2, y = Math.round((LAT0 - lat) * K * 2) / 2;
    if (x === px && y === py) continue;
    s += (n++ ? 'L' : 'M') + x + ' ' + y;
    px = x; py = y;
  }
  return n > 2 ? s + 'Z' : '';
}

/**
 * Miniatura de un día de aviso: silueta del Perú (archivo estático, en caché) y los polígonos del día por nivel.
 * Dibujo vectorial liviano: sin mapas extra; los polígonos son los mismos que usa el mapa grande.
 */
@Component({
  selector: 'pc-miniatura-dia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 128 185" aria-hidden="true">
      <image href="geo/peru-miniatura.svg" width="128" height="185" />
      @for (p of trazos(); track $index) { <path [attr.d]="p.d" [attr.fill]="p.color" /> }
    </svg>
    @if (poligonos() === undefined) { <span class="cargando"></span> }
  `,
  styles: `
    :host { position: relative; display: block; }
    svg { display: block; width: 100%; height: 100%; }
    path { fill-rule: evenodd; fill-opacity: .9; stroke: rgb(0 0 0 / .45); stroke-width: .4; stroke-linejoin: round; }
    .cargando { position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgb(255 255 255 / .5), transparent);
      background-size: 200% 100%; animation: brillo 1.2s linear infinite; }
    @keyframes brillo { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (prefers-reduced-motion: reduce) { .cargando { animation: none; } }
  `,
})
export class MiniaturaDia {
  /** undefined: cargando; null: no se pudo cargar (queda solo la silueta). */
  readonly poligonos = input<PoligonosAviso | null | undefined>(undefined);

  /** Un trazo por polígono, ordenado por nivel para que el más grave quede encima. */
  protected readonly trazos = computed(() => (this.poligonos()?.features ?? [])
    .map(f => {
      const g = f.geometry as { type: string; coordinates: unknown } | null;
      const pols = (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []) as Anillo[][];
      const n = Number(f.properties?.['n']) || 0;
      return { n, color: COLOR[n] ?? '#94a3b8', d: pols.map(p => p.map(anillo).join('')).join('') };
    })
    .filter(t => t.d)
    .sort((a, b) => a.n - b.n));
}
