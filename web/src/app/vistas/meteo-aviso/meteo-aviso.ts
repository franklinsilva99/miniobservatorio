import { afterRenderEffect, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, filter, map, merge, of, race, scan, startWith, switchMap, take, timer } from 'rxjs';
import { HidroService } from '../../core/hidro.service';
import { AvisoMeteoDetalle, DepartamentoAfectado, MapaAvisoMeteo, PoligonosAviso } from '../../core/modelo-meteo';
import { EtiquetaNivel } from '../../ui/etiquetas';
import { Mapa } from '../../ui/mapa';
import { fondoAviso } from '../../ui/mapa-imagen';
import { MiniaturaDia } from '../../ui/miniatura-dia';
import { estilo, titulo } from '../../ui/util';
import { descargarReporteAvisoMeteo } from './reporte-aviso-meteo';

type Carga = { estado: 'cargando' | 'ok' | 'error'; d?: AvisoMeteoDetalle };

/**
 * Página completa de un aviso meteorológico, como la del observatorio: una pestaña por día con su nivel, horario,
 * descripción, peligro y recomendación; mapa con los polígonos por nivel; departamentos y provincias; y descargas.
 */
@Component({
  selector: 'pc-meteo-aviso',
  imports: [RouterLink, Mapa, EtiquetaNivel, MiniaturaDia],
  templateUrl: './meteo-aviso.html',
  styleUrls: ['../aviso/aviso.scss', './meteo-aviso.scss'],
})
export class MeteoAviso {
  /** /meteorologia/avisos/:id */
  readonly id = input<string>();

  private readonly H = inject(HidroService);
  protected readonly f = { estilo, titulo };
  /** Número de mapa (día) elegido; sin elegir, el primero que no terminó. */
  protected readonly diaElegido = signal<number | null>(null);
  protected readonly pestana = signal<'detalle' | 'areas'>('detalle');
  protected readonly abierto = signal<string | null>(null);
  protected readonly generando = signal(false);

  protected readonly carga = toSignal(toObservable(this.id).pipe(
    switchMap(id => !id ? of<Carga>({ estado: 'error' }) : this.H.datos.detalleAvisoMeteo(id).pipe(
      map((d): Carga => ({ estado: 'ok', d })), startWith<Carga>({ estado: 'cargando' }),
      catchError(() => of<Carga>({ estado: 'error' }))))), { initialValue: { estado: 'cargando' } as Carga });

  protected readonly d = computed(() => this.carga().d ?? null);
  protected readonly w = computed(() => this.d()?.weatherWarning ?? null);
  protected readonly dia = computed<MapaAvisoMeteo | null>(() => {
    const ms = this.w()?.maps ?? [];
    const n = this.diaElegido();
    return ms.find(m => m.mapNumber === n) ?? ms.find(m => !m.finished && !m.cancelled) ?? ms[0] ?? null;
  });
  /** Peligro y recomendación del nivel del día (leyenda oficial). */
  protected readonly leyenda = computed(() => this.d()?.legends.find(l => l.code === this.dia()?.level.code) ?? null);
  protected readonly areas = computed(() => this.dia()?.departments.length ?? 0);
  protected readonly provincias = computed(() => this.dia()?.departments.reduce((s, x) => s + x.provinces.length, 0) ?? 0);

  protected readonly poligonos = toSignal(toObservable(this.dia).pipe(
    switchMap(m => !m ? of(null) : this.H.datos.poligonosMeteo(m.downloads.geojson).pipe(catchError(() => of(null))))),
  { initialValue: null as PoligonosAviso | null });

  private readonly poligonos$ = toObservable(this.poligonos);
  /**
   * Polígonos de cada día para las miniaturas (solo avisos de varios días). Se piden después de que el mapa grande
   * tiene los suyos (o a los 1.5 s), para no retrasar la página; quedan en memoria, así cambiar de día es inmediato.
   */
  protected readonly miniaturas = toSignal(toObservable(this.w).pipe(
    switchMap(a => !a || a.maps.length < 2 ? of({} as Record<number, PoligonosAviso | null>) :
      race(this.poligonos$.pipe(filter(Boolean), take(1)), timer(1500)).pipe(
        switchMap(() => merge(...a.maps.map(m => this.H.datos.poligonosMeteo(m.downloads.geojson).pipe(
          map(p => [m.mapNumber, p] as const), catchError(() => of([m.mapNumber, null] as const)))))),
        scan((acc, [n, p]) => ({ ...acc, [n]: p }), {} as Record<number, PoligonosAviso | null>),
        startWith({} as Record<number, PoligonosAviso | null>)))),
  { initialValue: {} as Record<number, PoligonosAviso | null> });

  constructor() {
    /* El mapa del reporte se dibuja por detrás al tener los polígonos del día: «Descargar reporte» queda inmediato. */
    afterRenderEffect(() => {
      const p = this.poligonos();
      if (p) fondoAviso(p).catch(() => undefined);
    });
  }

  /** PDF del día elegido, como el del observatorio. */
  async descargarReporte(): Promise<void> {
    const d = this.d(), dia = this.dia();
    if (!d || !dia || this.generando()) return;
    this.generando.set(true);
    try {
      await descargarReporteAvisoMeteo({ d, dia, poligonos: this.poligonos() });
    } catch {
      alert('No se pudo generar el reporte. Intente de nuevo en unos segundos.');
    } finally {
      this.generando.set(false);
    }
  }

  /** Abre o cierra las provincias de un departamento. */
  alternar(dep: DepartamentoAfectado): void {
    this.abierto.set(this.abierto() === dep.id ? null : dep.id);
  }
}
