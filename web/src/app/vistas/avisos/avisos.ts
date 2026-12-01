import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { HidroService } from '../../core/hidro.service';
import { marcadorAviso, sinNulos } from '../../core/marcadores';
import { AvisoDetalle, AvisoPublico } from '../../core/modelo';
import { EtiquetaNivel, EtiquetaTendencia } from '../../ui/etiquetas';
import { AcercaAvisos } from '../../ui/acerca-avisos';
import { Mapa } from '../../ui/mapa';
import { NIVELES, corta, estilo, fmt, leerFecha, momento, norm, titulo, unidad } from '../../ui/util';
import { registro } from './hidrograma-aviso';

/** Avisos hidrológicos como el observatorio: publicados, mapa, panel corto del aviso elegido e histórico por año.
 *  El detalle completo (hidrograma, peligro, áreas) está en la página del aviso (/hidrologia/avisos/:id). */
@Component({
  selector: 'pc-avisos',
  imports: [Mapa, RouterLink, EtiquetaNivel, EtiquetaTendencia, AcercaAvisos],
  templateUrl: './avisos.html',
  styleUrl: './avisos.scss',
})
export class Avisos {
  /** ?aviso=<id> */
  readonly aviso = input<string>();

  protected readonly H = inject(HidroService);
  private readonly router = inject(Router);
  protected readonly f = { fmt, corta, titulo, estilo, unidad, momento, NIVELES, registro };
  protected readonly anio = signal(new Date().getFullYear());
  protected readonly anios = Array.from({ length: new Date().getFullYear() - 2014 }, (_, i) => new Date().getFullYear() - i);

  protected readonly historico = toSignal(toObservable(this.anio).pipe(
    switchMap(a => this.H.datos.historial(a).pipe(map(l => ({ cargando: false, l })), startWith({ cargando: true, l: [] as AvisoPublico[] }),
      catchError(() => of({ cargando: false, l: [] as AvisoPublico[] }))))), { initialValue: { cargando: true, l: [] as AvisoPublico[] } });

  /** Avisos pasados como el observatorio: los más recientes primero, de 8 en 8 en dos columnas. */
  private static readonly POR_PAGINA = 8;
  protected readonly pagina = signal(1);
  /** En celular, como el observatorio: pestañas Avisos y Mapa (en pantalla ancha se ven juntos). */
  protected readonly vista = signal<'lista' | 'mapa'>('lista');
  private readonly pasados = computed(() => [...this.historico().l].sort((a, b) =>
    (leerFecha(b.startDate)?.getTime() ?? 0) - (leerFecha(a.startDate)?.getTime() ?? 0) || b.number - a.number));
  protected readonly paginas = computed(() => Math.max(1, Math.ceil(this.pasados().length / Avisos.POR_PAGINA)));
  protected readonly visibles = computed(() => {
    const p = Math.min(this.pagina(), this.paginas());
    return this.pasados().slice((p - 1) * Avisos.POR_PAGINA, p * Avisos.POR_PAGINA);
  });

  cambiarAnio(a: number): void {
    this.anio.set(a);
    this.pagina.set(1);
  }

  protected readonly sel = computed(() => {
    const id = Number(this.aviso());
    return this.H.avisos().find(a => a.id === id) ?? this.historico().l.find(a => a.id === id) ?? null;
  });
  protected readonly detalle = toSignal(toObservable(this.sel).pipe(
    switchMap(a => !a ? of(null) : this.H.datos.detalleAviso(a.id).pipe(
      map(d => ({ d } as { d?: AvisoDetalle })), startWith({} as { d?: AvisoDetalle }), catchError(() => of({} as { d?: AvisoDetalle }))))),
  { initialValue: null });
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

  elegir(a: AvisoPublico | null): void {
    this.router.navigate([], { queryParams: { aviso: a?.id ?? null }, replaceUrl: true });
  }

  elegirMarcador(id: string): void {
    this.vista.set('lista');
    this.router.navigate([], { queryParams: { aviso: id.slice(2) }, replaceUrl: true });
  }
}
