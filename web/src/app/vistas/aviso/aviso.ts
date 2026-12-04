import { Component, afterRenderEffect, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { HidroService } from '../../core/hidro.service';
import { marcadorAviso } from '../../core/marcadores';
import { AvisoDetalle, AvisoPublico } from '../../core/modelo';
import { EtiquetaNivel, EtiquetaTendencia } from '../../ui/etiquetas';
import { GraficoFlotante } from '../../ui/grafico-flotante';
import { AcercaAvisos } from '../../ui/acerca-avisos';
import { Mapa, Marcador } from '../../ui/mapa';
import { Encuadre, fondoZona } from '../../ui/mapa-imagen';
import { estilo, fmt, rio, titulo, unidad } from '../../ui/util';
import { COLOR_FRANJA, graficoAviso, lecturaPeriodo, registro, tituloHidrograma } from '../avisos/hidrograma-aviso';
import { descargarReporteAviso } from './reporte-aviso';

type Carga = { estado: 'cargando' | 'ok' | 'error'; d?: AvisoDetalle };

/**
 * Página completa de un aviso, como la del observatorio: cabecera con reporte, detalle y niveles de peligro, áreas
 * (centros poblados), mapa de la estación y sus centros poblados, e hidrograma con la lectura del periodo.
 */
@Component({
  selector: 'pc-aviso',
  imports: [RouterLink, Mapa, EtiquetaNivel, EtiquetaTendencia, GraficoFlotante, AcercaAvisos],
  templateUrl: './aviso.html',
  styleUrl: './aviso.scss',
})
export class Aviso {
  /** /hidrologia/avisos/:id */
  readonly id = input<string>();

  private readonly H = inject(HidroService);
  protected readonly f = { fmt, titulo, unidad, estilo, registro, tituloHidrograma, COLOR_FRANJA, rio };
  protected readonly pestana = signal<'detalle' | 'areas'>('detalle');
  protected readonly nivelVisto = signal<number | null>(null);
  protected readonly verMas = signal(false);
  protected readonly centroSel = signal<string | null>(null);
  protected readonly generando = signal(false);

  protected readonly carga = toSignal(toObservable(this.id).pipe(
    switchMap(id => !id ? of<Carga>({ estado: 'error' }) : this.H.datos.detalleAviso(+id).pipe(
      map((d): Carga => ({ estado: 'ok', d })), startWith<Carga>({ estado: 'cargando' }),
      catchError(() => of<Carga>({ estado: 'error' }))))), { initialValue: { estado: 'cargando' } as Carga });

  /** Datos de la lista (estado, estación y coordenadas): vigentes o finalizados del año en curso. */
  private readonly historico = toSignal(this.H.datos.historial(new Date().getFullYear()).pipe(catchError(() => of([]))),
    { initialValue: [] as AvisoPublico[] });
  protected readonly publico = computed(() => {
    const id = Number(this.id());
    return this.H.avisos().find(a => a.id === id) ?? this.historico().find(a => a.id === id) ?? null;
  });

  protected readonly d = computed(() => this.carga().d ?? null);
  protected readonly nivelActivo = computed(() => this.nivelVisto() ?? this.d()?.level.code ?? null);
  protected readonly peligroVisto = computed(() => {
    const d = this.d(), n = this.nivelActivo();
    return d?.levels.find(l => l.level.code === n)?.danger ?? (n === d?.level.code ? d?.hazard : null) ?? null;
  });
  protected readonly grafico = computed(() => { const d = this.d(); return d ? graficoAviso(d) : null; });
  protected readonly periodo = computed(() => { const d = this.d(); return d ? lecturaPeriodo(d) : []; });

  protected readonly marcadores = computed<Marcador[]>(() => {
    const a = this.publico(), d = this.d();
    const estacion = a ? marcadorAviso(a) : null;
    const centros = (d?.populatedCenters ?? []).map((c, i): Marcador | null => c.latitude == null || c.longitude == null ? null : {
      id: 'c-' + i, lat: c.latitude, lon: c.longitude, forma: 'centro', fondo: '#1d4ed8', valor: c.name,
      titulo: `${titulo(c.name)} · ${titulo(c.district)}`,
    });
    return [...centros, estacion].filter((m): m is Marcador => !!m);
  });
  /** La estación y sus centros poblados con un margen; un solo punto, unos 15 km alrededor. */
  protected readonly encuadre = computed<Encuadre | null>(() => {
    const ms = this.marcadores();
    if (!ms.length) return null;
    const lon = ms.map(m => m.lon), lat = ms.map(m => m.lat), m = 0.12;
    return [Math.min(...lon) - m, Math.min(...lat) - m, Math.max(...lon) + m, Math.max(...lat) + m];
  });
  protected readonly seleccion = computed(() => this.centroSel() ?? (this.publico() ? 'a-' + this.publico()!.id : null));

  elegirCentro(i: number): void {
    this.centroSel.set('c-' + i);
  }

  constructor() {
    /* El mapa del reporte se dibuja por detrás al abrir el aviso: «Descargar reporte» queda inmediato. */
    afterRenderEffect(() => {
      const e = this.encuadre();
      if (e && this.d()) fondoZona(e).catch(() => undefined);
    });
  }

  async descargarReporte(): Promise<void> {
    const d = this.d();
    if (!d || this.generando()) return;
    this.generando.set(true);
    try {
      await descargarReporteAviso({ d, publico: this.publico(), marcadores: this.marcadores(), encuadre: this.encuadre() });
    } catch {
      alert('No se pudo generar el reporte. Intente de nuevo en unos segundos.');
    } finally {
      this.generando.set(false);
    }
  }
}
