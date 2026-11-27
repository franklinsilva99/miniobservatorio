import { Component, ElementRef, computed, effect, input, output, signal, untracked, viewChild } from '@angular/core';
import { DEPS, PERU, proj } from '../geo/peru';
import { norm } from './util';

/** Marcador: punto de monitoreo (círculo), aviso (círculo con anillo) o pronóstico (cuadrado). */
export interface Marcador {
  id: string;
  lat: number;
  lon: number;
  forma: 'punto' | 'aviso' | 'pronostico';
  fondo: string;
  titulo: string;
  valor?: string;
  apagado?: boolean;
}

const BASE = { x: -6, y: -6, w: PERU.w + 12, h: PERU.h + 12 };

/** Mapa departamental propio (sin teselas ni internet) con zoom, desplazamiento y selección. */
@Component({
  selector: 'pc-mapa',
  templateUrl: './mapa.html',
  styleUrl: './mapa.scss',
})
export class Mapa {
  readonly marcadores = input<Marcador[]>([]);
  /** Color por departamento (clave normalizada), p. ej. el del aviso elegido. */
  readonly departamentos = input<Record<string, string>>({});
  readonly seleccion = input<string | null>(null);
  readonly valores = input(false);
  readonly etiqueta = input('Mapa del Perú');
  readonly elegir = output<string>();

  protected readonly DEPS = DEPS;
  protected readonly norm = norm;
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  protected readonly vb = signal({ ...BASE });
  protected readonly vbTexto = computed(() => { const v = this.vb(); return `${v.x} ${v.y} ${v.w} ${v.h}`; });
  /** Escala para que marcadores y textos mantengan su tamaño en pantalla al hacer zoom. */
  protected readonly k = computed(() => this.vb().w / BASE.w);
  protected readonly puntos = computed(() => this.marcadores().map(m => {
    const [x, y] = proj(m.lat, m.lon);
    return { ...m, x, y };
  }).sort((a, b) => (a.id === this.seleccion() ? 1 : 0) - (b.id === this.seleccion() ? 1 : 0)));
  protected readonly elegido = computed(() => this.puntos().find(p => p.id === this.seleccion()) ?? null);

  private arrastre: { x: number; y: number; vb: { x: number; y: number; w: number; h: number }; movido: boolean } | null = null;

  constructor() {
    /* Al elegir un marcador fuera de la vista o con poco zoom, se centra y acerca. */
    effect(() => {
      const p = this.elegido();
      if (!p) return;
      const v = untracked(this.vb);
      const w = Math.min(v.w, BASE.w / 2);
      this.vb.set({ x: p.x - w / 2, y: p.y - (w * BASE.h / BASE.w) / 2, w, h: w * BASE.h / BASE.w });
    });
  }

  zoom(f: number, cx?: number, cy?: number): void {
    const v = this.vb();
    const w = Math.min(BASE.w * 1.2, Math.max(BASE.w / 20, v.w * f)), h = w * v.h / v.w;
    const px = cx ?? v.x + v.w / 2, py = cy ?? v.y + v.h / 2;
    this.vb.set({ x: px - (px - v.x) * (w / v.w), y: py - (py - v.y) * (h / v.h), w, h });
  }

  reiniciar(): void {
    this.vb.set({ ...BASE });
  }

  rueda(e: WheelEvent): void {
    e.preventDefault();
    const p = this.aSvg(e.clientX, e.clientY);
    this.zoom(e.deltaY > 0 ? 1.2 : 1 / 1.2, p.x, p.y);
  }

  bajar(e: PointerEvent): void {
    this.arrastre = { x: e.clientX, y: e.clientY, vb: this.vb(), movido: false };
  }

  mover(e: PointerEvent): void {
    const a = this.arrastre;
    if (!a) return;
    const dx = e.clientX - a.x, dy = e.clientY - a.y;
    if (!a.movido && Math.hypot(dx, dy) < 4) return;
    if (!a.movido) (e.currentTarget as Element).setPointerCapture(e.pointerId);
    a.movido = true;
    const r = this.svg().nativeElement.getBoundingClientRect(), s = Math.min(r.width / a.vb.w, r.height / a.vb.h);
    this.vb.set({ ...a.vb, x: a.vb.x - dx / s, y: a.vb.y - dy / s });
  }

  soltar(e: PointerEvent): void {
    const movido = this.arrastre?.movido;
    this.arrastre = null;
    if (movido) return;
    const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id');
    if (id) this.elegir.emit(id);
  }

  private aSvg(cx: number, cy: number): DOMPoint {
    const svg = this.svg().nativeElement, ctm = svg.getScreenCTM();
    const p = svg.createSVGPoint();
    p.x = cx; p.y = cy;
    return ctm ? p.matrixTransform(ctm.inverse()) : p;
  }
}
