import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { HidroService } from '../../core/hidro.service';
import { AvisoMeteoDetalle, DepartamentoAfectado, MapaAvisoMeteo, PoligonosAviso } from '../../core/modelo-meteo';
import { EtiquetaNivel } from '../../ui/etiquetas';
import { Mapa } from '../../ui/mapa';
import { estilo, norm, titulo } from '../../ui/util';

type Carga = { estado: 'cargando' | 'ok' | 'error'; d?: AvisoMeteoDetalle };

/**
 * Página completa de un aviso meteorológico, como la del observatorio: una pestaña por día con su nivel, horario,
 * descripción, peligro y recomendación; mapa con los polígonos por nivel; departamentos y provincias; y descargas.
 */
@Component({
  selector: 'pc-meteo-aviso',
  imports: [RouterLink, Mapa, EtiquetaNivel],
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

  /** Departamentos del día resaltados con el color del día, como el aviso elegido en Avisos hidrológicos. */
  protected readonly relleno = computed<Record<string, string>>(() => {
    const m = this.dia();
    return m ? Object.fromEntries(m.departments.map(x => [norm(x.name), estilo(m.level).bg])) : {};
  });

  /** Abre o cierra las provincias de un departamento. */
  alternar(dep: DepartamentoAfectado): void {
    this.abierto.set(this.abierto() === dep.id ? null : dep.id);
  }
}
