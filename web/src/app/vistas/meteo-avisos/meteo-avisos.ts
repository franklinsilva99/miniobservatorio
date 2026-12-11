import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { HidroService, finalizado } from '../../core/hidro.service';
import { AvisoMeteo, AvisoMeteoDetalle, MapaAvisoMeteo, PoligonosAviso } from '../../core/modelo-meteo';
import { EtiquetaNivel } from '../../ui/etiquetas';
import { Acerca } from '../../ui/acerca';
import { Mapa } from '../../ui/mapa';
import { NIVELES, estilo, leerFecha, titulo } from '../../ui/util';

/** Avisos meteorológicos como el observatorio: recientes, mapa con los polígonos del aviso elegido, panel corto
 *  e histórico por año. El aviso completo (días, peligro, áreas y descargas) está en /meteorologia/avisos/:id. */
@Component({
  selector: 'pc-meteo-avisos',
  imports: [Mapa, RouterLink, EtiquetaNivel, Acerca],
  templateUrl: './meteo-avisos.html',
  styleUrls: ['../avisos/avisos.scss', './meteo-avisos.scss'],
})
export class MeteoAvisos {
  /** ?aviso=<id> */
  readonly aviso = input<string>();

  protected readonly H = inject(HidroService);
  private readonly router = inject(Router);
  protected readonly f = { estilo, titulo, NIVELES, finalizado };
  protected readonly anio = signal(new Date().getFullYear());
  protected readonly anios = Array.from({ length: new Date().getFullYear() - 2014 }, (_, i) => new Date().getFullYear() - i);
  protected readonly vista = signal<'lista' | 'mapa'>('lista');

  protected readonly historico = toSignal(toObservable(this.anio).pipe(
    switchMap(a => this.H.datos.historialMeteo(a).pipe(map(l => ({ cargando: false, l })), startWith({ cargando: true, l: [] as AvisoMeteo[] }),
      catchError(() => of({ cargando: false, l: [] as AvisoMeteo[] }))))), { initialValue: { cargando: true, l: [] as AvisoMeteo[] } });

  private static readonly POR_PAGINA = 8;
  protected readonly pagina = signal(1);
  private readonly pasados = computed(() => [...this.historico().l].sort((a, b) =>
    (leerFecha(b.startDate)?.getTime() ?? 0) - (leerFecha(a.startDate)?.getTime() ?? 0) || b.number - a.number));
  protected readonly paginas = computed(() => Math.max(1, Math.ceil(this.pasados().length / MeteoAvisos.POR_PAGINA)));
  protected readonly visibles = computed(() => {
    const p = Math.min(this.pagina(), this.paginas());
    return this.pasados().slice((p - 1) * MeteoAvisos.POR_PAGINA, p * MeteoAvisos.POR_PAGINA);
  });

  /** El elegido; sin elección, el más grave en curso, para que el mapa no quede vacío. */
  protected readonly sel = computed(() => {
    const id = this.aviso();
    return this.H.avisosMeteo().find(a => a.id === id) ?? this.historico().l.find(a => a.id === id) ?? null;
  });
  protected readonly enMapa = computed<AvisoMeteo | null>(() => this.sel() ?? this.H.avisosMeteoActivos()[0] ?? null);

  protected readonly detalle = toSignal(toObservable(this.enMapa).pipe(
    switchMap(a => !a ? of(null) : this.H.datos.detalleAvisoMeteo(a.id).pipe(catchError(() => of(null))))), { initialValue: null as AvisoMeteoDetalle | null });
  /** Primer día que no terminó (o el último): es el que se dibuja en el mapa. */
  protected readonly dia = computed<MapaAvisoMeteo | null>(() => {
    const ms = this.detalle()?.weatherWarning.maps ?? [];
    return ms.find(m => !m.finished && !m.cancelled) ?? ms[ms.length - 1] ?? null;
  });
  protected readonly poligonos = toSignal(toObservable(this.dia).pipe(
    switchMap(m => !m ? of(null) : this.H.datos.poligonosMeteo(m.downloads.geojson).pipe(catchError(() => of(null))))),
  { initialValue: null as PoligonosAviso | null });
  protected readonly departamentos = computed(() => this.dia()?.departments.length ?? 0);
  protected readonly vigentes = computed(() => this.H.avisosMeteo().filter(a => a.status === 'Vigente' && !a.cancelled).length);
  protected readonly emitidos = computed(() => this.H.avisosMeteo().filter(a => a.status === 'Emitido' && !a.cancelled).length);
  /** Avisos en curso o por empezar por nivel, para la leyenda del mapa. */
  protected readonly porNivel = computed(() => [4, 3, 2].map(n => ({ n, c: this.H.avisosMeteoActivos().filter(a => a.level.code === n).length })));

  cambiarAnio(a: number): void {
    this.anio.set(a);
    this.pagina.set(1);
  }

  elegir(a: AvisoMeteo | null): void {
    this.router.navigate([], { queryParams: { aviso: a?.id ?? null }, replaceUrl: true });
  }
}
