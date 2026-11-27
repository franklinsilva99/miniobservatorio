import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { HidroService } from '../../core/hidro.service';
import { marcadorAviso, sinNulos } from '../../core/marcadores';
import { AvisoDetalle, AvisoPublico } from '../../core/modelo';
import { EtiquetaNivel, EtiquetaTendencia } from '../../ui/etiquetas';
import { chart, marcas } from '../../ui/graficos';
import { HtmlPipe } from '../../ui/html.pipe';
import { Mapa } from '../../ui/mapa';
import { NIVELES, corta, estilo, fmt, leerIso, momento, norm, titulo, unidad } from '../../ui/util';

/** Avisos hidrológicos como el observatorio: publicados, mapa, detalle e histórico de finalizados por año. */
@Component({
  selector: 'pc-avisos',
  imports: [Mapa, RouterLink, EtiquetaNivel, EtiquetaTendencia, HtmlPipe],
  templateUrl: './avisos.html',
  styleUrl: './avisos.scss',
})
export class Avisos {
  /** ?aviso=<id> */
  readonly aviso = input<string>();

  protected readonly H = inject(HidroService);
  private readonly router = inject(Router);
  protected readonly f = { fmt, corta, titulo, estilo, unidad, momento, NIVELES };
  protected readonly anio = signal(new Date().getFullYear());
  protected readonly anios = Array.from({ length: new Date().getFullYear() - 2014 }, (_, i) => new Date().getFullYear() - i);

  protected readonly historico = toSignal(toObservable(this.anio).pipe(
    switchMap(a => this.H.datos.historial(a).pipe(map(l => ({ cargando: false, l })), startWith({ cargando: true, l: [] as AvisoPublico[] }),
      catchError(() => of({ cargando: false, l: [] as AvisoPublico[] }))))), { initialValue: { cargando: true, l: [] as AvisoPublico[] } });

  protected readonly sel = computed(() => {
    const id = Number(this.aviso());
    return this.H.avisos().find(a => a.id === id) ?? this.historico().l.find(a => a.id === id) ?? null;
  });
  protected readonly detalle = toSignal(toObservable(this.sel).pipe(
    switchMap(a => !a ? of(null) : this.H.datos.detalleAviso(a.id).pipe(
      map(d => ({ d } as { d?: AvisoDetalle })), startWith({} as { d?: AvisoDetalle }), catchError(() => of({} as { d?: AvisoDetalle }))))),
  { initialValue: null });
  protected readonly lecturaEstacion = computed(() => this.H.estacion(this.sel()?.stationCode)?.reading ?? null);
  protected readonly departamentos = computed(() => new Set(this.H.avisos().map(a => a.department).filter(Boolean)).size);

  protected readonly marcadores = computed(() => {
    const s = this.sel();
    const lista = s && s.status !== 'Vigente' ? [...this.H.avisos(), s] : this.H.avisos();
    return sinNulos(lista.map(marcadorAviso));
  });
  protected readonly relleno = computed<Record<string, string>>(() => {
    const s = this.sel();
    return s?.department ? { [norm(s.department)]: estilo(s.level).bg } : {};
  });

  protected readonly grafico = computed(() => {
    const d = this.detalle()?.d;
    if (!d?.series.length) return null;
    const fechas = d.series.map(p => leerIso(p.date));
    const et = fechas.map(x => x.toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }));
    return chart({ ser: [{ v: d.series.map(p => p.value), c: '#2563eb', hueco: 12 }],
      thr: d.redThreshold != null ? [{ v: d.redThreshold, c: '#ff0000', l: 'Umbral rojo' }] : [],
      xl: marcas(et, 3), w: 360, h: 220, aria: `Hidrograma del aviso ${d.number}` });
  });

  elegir(a: AvisoPublico | null): void {
    this.router.navigate([], { queryParams: { aviso: a?.id ?? null }, replaceUrl: true });
  }

  elegirMarcador(id: string): void {
    this.router.navigate([], { queryParams: { aviso: id.slice(2) }, replaceUrl: true });
  }
}
