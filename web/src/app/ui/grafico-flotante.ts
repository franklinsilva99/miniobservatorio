import { Component, ElementRef, input, signal, viewChild } from '@angular/core';
import { Medidas } from './graficos';
import { HtmlPipe } from './html.pipe';

/** Dato que muestra el recuadro: posición en la serie (índice del eje X), valor para ubicarlo y filas de texto. */
export interface PuntoFlotante { i: number; v: number; fecha: string; filas: { t: string; v: string; c?: string; fuerte?: boolean }[]; }

/**
 * Gráfico SVG con recuadro flotante como el observatorio: al pasar el cursor (o el dedo) por el gráfico se marca el dato
 * más cercano con una guía vertical y se muestran su fecha, su valor y los umbrales.
 */
@Component({
  selector: 'pc-grafico-flotante',
  imports: [HtmlPipe],
  template: `
    <div class="gf" #caja (pointermove)="mover($event)" (pointerdown)="mover($event)" (pointerleave)="sel.set(null)">
      <div [innerHTML]="svg() | html"></div>
      @if (sel(); as s) {
        <div class="guia" [style.left.%]="s.x" [style.top.%]="arriba()" [style.bottom.%]="abajo()"></div>
        <div class="pto" [style.left.%]="s.x" [style.top.%]="s.y"></div>
        <div class="tip" role="status" [style.top.%]="s.y" [class.izq]="s.x > 50" [class.bajo]="s.y < 40">
          <div class="f">{{ s.p.fecha }}</div>
          @for (r of s.p.filas; track r.t) {
            <div>@if (r.c) {<i [style.background]="r.c"></i>}{{ r.t }}: @if (r.fuerte) {<b>{{ r.v }}</b>} @else {{{ r.v }}}</div>
          }
        </div>
      }
    </div>`,
  styles: `
    .gf { position: relative; touch-action: pan-y; }
    .gf ::ng-deep svg { display: block; }
    .guia { position: absolute; width: 0; border-left: 1px dashed var(--ink-muted); pointer-events: none; }
    .pto { position: absolute; width: 9px; height: 9px; margin: -5px 0 0 -5px; border-radius: 50%; background: #1e3a8a; border: 2px solid #fff; box-shadow: 0 0 0 1px #1e3a8a; pointer-events: none; }
    /* Del lado opuesto al cursor y pegado al borde del gráfico: nunca se sale de la columna. */
    .tip { position: absolute; z-index: 2; right: 4px; transform: translateY(calc(-100% - 8px)); width: max-content; max-width: 280px; padding: 7px 10px; white-space: nowrap; border: 1px solid var(--line);
      border-radius: 4px; background: var(--surface); color: var(--ink); box-shadow: 0 4px 14px rgb(0 0 0 / .18); font-size: 12px; line-height: 1.5; pointer-events: none; }
    .tip.izq { right: auto; left: 4px; }
    .tip.bajo { transform: translateY(10px); }
    .tip .f { margin-bottom: 2px; color: var(--ink); white-space: normal; }
    .tip i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; border: 1px solid rgb(0 0 0 / .2); }
  `,
})
export class GraficoFlotante {
  readonly svg = input.required<string>();
  readonly medidas = input.required<Medidas>();
  readonly puntos = input<PuntoFlotante[]>([]);

  private readonly caja = viewChild.required<ElementRef<HTMLDivElement>>('caja');
  protected readonly sel = signal<{ x: number; y: number; p: PuntoFlotante } | null>(null);

  protected arriba(): number { return this.medidas().top / this.medidas().H * 100; }
  protected abajo(): number { return (1 - this.medidas().bottom / this.medidas().H) * 100; }

  /** El dato más cercano en horizontal al cursor, dentro del área del gráfico. */
  mover(e: PointerEvent): void {
    const m = this.medidas(), ps = this.puntos();
    const svg = this.caja().nativeElement.querySelector('svg');
    if (!svg || !ps.length) return;
    const r = svg.getBoundingClientRect();
    const xv = (e.clientX - r.left) / r.width * m.W;
    let mejor = ps[0];
    for (const p of ps) if (Math.abs(m.X(p.i) - xv) < Math.abs(m.X(mejor.i) - xv)) mejor = p;
    this.sel.set({ x: m.X(mejor.i) / m.W * 100, y: m.Y(mejor.v) / m.H * 100, p: mejor });
  }
}
