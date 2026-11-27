import { Component, computed, input } from '@angular/core';
import { Nivel, Tendencia } from '../core/modelo';
import { TENDENCIA, estilo } from './util';

/** Etiqueta de nivel del observatorio: «EXTREMA» en avisos, «ROJO» en monitoreo (modo color). */
@Component({
  selector: 'pc-nivel',
  template: `<span class="lv" [style.--lv-bg]="e().bg" [style.--lv-tx]="e().tx">@if (icono()) {<i class="bx bxs-error"></i>}{{ texto() }}</span>`,
})
export class EtiquetaNivel {
  readonly nivel = input<Nivel | number | null>(null);
  readonly modo = input<'aviso' | 'color'>('aviso');
  readonly icono = input(false);
  protected readonly e = computed(() => estilo(this.nivel()));
  protected readonly texto = computed(() => this.modo() === 'color' ? this.e().color : this.e().nombre);
}

/** Tendencia con flecha y color: ascenso, ligero ascenso, estable, ligero descenso, descenso. */
@Component({
  selector: 'pc-tendencia',
  template: `@if (t(); as t) {<span class="tend" [style.--tc]="t.color" [title]="t.texto"><i class="bx" [class]="t.icono"></i>@if (texto()) {{{ t.texto }}}</span>} @else {<span class="muted">—</span>}`,
})
export class EtiquetaTendencia {
  readonly valor = input<Tendencia | null | undefined>(null);
  readonly texto = input(false);
  protected readonly t = computed(() => { const v = this.valor(); return v ? TENDENCIA[v] : null; });
}
