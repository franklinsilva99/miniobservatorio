import { Component, ElementRef, afterRenderEffect, computed, inject, input, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { HidroService } from '../../core/hidro.service';
import { sinNulos } from '../../core/marcadores';
import { PronosticoPublico, SeriePronostico } from '../../core/modelo';
import { Acerca } from '../../ui/acerca';
import { descargarPng } from '../../ui/descarga';
import { EtiquetaNivel } from '../../ui/etiquetas';
import { GraficoFlotante } from '../../ui/grafico-flotante';
import { HtmlPipe } from '../../ui/html.pipe';
import { Mapa, Marcador } from '../../ui/mapa';
import { NIVELES, estilo, fmt, norm, titulo, unidad } from '../../ui/util';
import {
  FilaDia, chipsUmbral, diaCorto, diaLargo, diasPronosticados, estadoPronosticado, filasDelDia, graficoPronostico, hoyLima,
  narrativa, nombreDia, valorDia,
} from './pronostico-dia';
import { descargarReportePronostico } from './reporte-pronostico';

type Serie = { s?: SeriePronostico; error?: boolean };

/**
 * Pronóstico hidrológico como el observatorio: pestañas por día, estado del día, mapa, indicadores y ficha en ventana.
 * Cada estación usa su último pronóstico (como PHISIS); un día que ninguno cubre queda «sin pronóstico ese día».
 */
@Component({
  selector: 'pc-pronostico',
  imports: [Mapa, RouterLink, EtiquetaNivel, HtmlPipe, GraficoFlotante, Acerca],
  templateUrl: './pronostico.html',
  styleUrl: './pronostico.scss',
})
export class Pronostico {
  /** ?estacion=<código> */
  readonly estacion = input<string>();

  protected readonly H = inject(HidroService);
  private readonly router = inject(Router);
  protected readonly f = { fmt, titulo, estilo, unidad, NIVELES, nombreDia, diaLargo, diaCorto, valorDia, estadoPronosticado };
  protected readonly generando = signal(false);
  protected readonly pestana = signal<'estado' | 'estaciones'>('estado');
  protected readonly vista = signal<'lista' | 'mapa'>('lista');
  protected readonly busqueda = signal('');
  protected readonly valores = signal(false);
  private readonly diaElegido = signal<string | null>(null);
  private readonly ficha = viewChild.required<ElementRef<HTMLDialogElement>>('ficha');
  private readonly zonaGrafico = viewChild<ElementRef<HTMLElement>>('zonaGrafico');

  protected readonly todas = this.H.pronosticosTodos;
  protected readonly dias = computed(() => diasPronosticados(this.todas(), hoyLima()));
  protected readonly dia = computed(() => {
    const d = this.diaElegido(), ds = this.dias();
    return d && ds.includes(d) ? d : ds[0] ?? null;
  });
  protected readonly filas = computed(() => filasDelDia(this.todas(), this.dia()));
  protected readonly sobreUmbral = computed(() => this.filas().filter(x => x.n >= 2).sort((a, b) => b.n - a.n || (b.d?.mean ?? 0) - (a.d?.mean ?? 0)));
  protected readonly conPronostico = computed(() => this.filas().filter(x => x.n > 0).length);
  protected readonly porNivel = computed(() => [4, 3, 2, 1, 0].map(n => ({ n, c: this.filas().filter(x => x.n === n).length })));
  /** Pestañas de días: cuántas estaciones superan umbral y en qué proporción por color. */
  protected readonly pestanasDia = computed(() => this.dias().map(d => {
    const fs = filasDelDia(this.todas(), d), total = Math.max(1, fs.length);
    const c = (n: number) => fs.filter(x => x.n === n).length;
    return { d, sobre: c(2) + c(3) + c(4), con: fs.filter(x => x.n > 0).length, peor: Math.max(0, ...fs.map(x => x.n)),
      barra: [4, 3, 2].map(n => ({ n, w: 100 * c(n) / total })) };
  }));
  protected readonly lista = computed(() => {
    const q = norm(this.busqueda().trim());
    return this.filas().filter(x => !q || norm(`${x.p.stationName} ${x.p.waterBody} ${x.p.department} ${x.p.stationCode}`).includes(q))
      .sort((a, b) => b.n - a.n || a.p.stationName.localeCompare(b.p.stationName));
  });
  /** Círculos como el observatorio; el cuadrado queda solo en el mapa de inicio, donde se mezcla con el monitoreo. */
  protected readonly marcadores = computed(() => sinNulos(this.filas().map((x): Marcador | null =>
    x.p.latitude == null || x.p.longitude == null ? null : {
      id: 'p-' + x.p.stationCode, lat: x.p.latitude, lon: x.p.longitude, forma: 'punto', fondo: estilo(x.n).bg,
      apagado: x.n === 0, valor: valorDia(x) ?? undefined,
      titulo: `${titulo(x.p.stationName)} · ${x.n ? NIVELES[x.n].color : 'Sin pronóstico ese día'}`,
    })));
  /** Emisión más reciente de la red. */
  protected readonly emision = computed(() => this.todas().map(p => p.issueDate).filter((d): d is string => !!d).sort().pop() ?? null);
  protected readonly caudalMasAlto = computed(() => this.filas().filter(x => x.p.unit === 'm3/s' && x.d?.mean != null)
    .sort((a, b) => b.d!.mean! - a.d!.mean!)[0] ?? null);

  protected readonly sel = computed(() => this.todas().find(p => p.stationCode === this.estacion()) ?? null);
  protected readonly selDia = computed(() => this.filas().find(x => x.p === this.sel()) ?? null);
  protected readonly serie = toSignal(toObservable(this.sel).pipe(
    switchMap(p => !p?.current ? of(null) : this.H.datos.seriePronostico(p.stationCode).pipe(
      map(s => ({ s }) as Serie), startWith({} as Serie), catchError(() => of({ error: true } as Serie))))), { initialValue: null });
  protected readonly grafico = computed(() => { const s = this.serie()?.s; return s ? graficoPronostico(s) : null; });
  protected readonly texto = computed(() => { const s = this.serie()?.s; return s ? narrativa(s) : null; });
  protected readonly umbrales = computed(() => { const s = this.serie()?.s; return s ? chipsUmbral(s) : []; });
  protected readonly diasSerie = computed(() => (this.serie()?.s?.points ?? []).filter(p => p.mean != null));

  constructor() {
    /* La ventana se abre al elegir una estación (lista, mapa o enlace) y se cierra al quitarla. */
    afterRenderEffect(() => {
      const d = this.ficha().nativeElement, p = this.sel();
      if (p && !d.open) d.showModal();
      else if (!p && d.open) d.close();
    });
  }

  elegirDia(d: string): void {
    this.diaElegido.set(d);
  }

  elegir(codigo: string | null): void {
    this.router.navigate([], { queryParams: { estacion: codigo }, replaceUrl: true });
  }

  cerrada(): void {
    if (this.sel()) this.elegir(null);
  }

  fuera(e: MouseEvent): void {
    if (e.target === this.ficha().nativeElement) this.ficha().nativeElement.close();
  }

  descargar(): void {
    const svg = this.zonaGrafico()?.nativeElement.querySelector('svg'), p = this.sel(), s = this.serie()?.s;
    if (!svg || !p || !s) return;
    descargarPng(svg, `pronostico-${p.stationCode}-${p.issueDate}.png`,
      `${p.stationName} · Pronóstico de ${s.variable === 'FLOW' ? 'caudal' : 'nivel'} (${unidad(s.unit)})`,
      `${titulo(p.waterBody)} · Emisión del ${diaCorto(p.issueDate)} · SENAMHI, portal de contingencia`);
  }

  /** Reporte PDF con el día elegido en el mapa y todos los días en la tabla; se descarga directo. */
  async descargarReporte(): Promise<void> {
    if (this.generando()) return;
    this.generando.set(true);
    try {
      await descargarReportePronostico({ todas: this.todas(), dias: this.dias(), dia: this.dia(), filas: this.filas(),
        marcadores: this.marcadores(), emision: this.emision(), caudalMasAlto: this.caudalMasAlto(),
        recibido: this.H.datos.pronosticos.recibido() });
    } catch {
      alert('No se pudo generar el reporte. Intente de nuevo en unos segundos.');
    } finally {
      this.generando.set(false);
    }
  }

  /** Días entre la emisión y el último día pronosticado, contando ambos. */
  protected horizonte(p: PronosticoPublico): number {
    return p.issueDate && p.endDate ? Math.round((Date.parse(p.endDate) - Date.parse(p.issueDate)) / 86_400_000) + 1 : 0;
  }

  protected trackFila = (_: number, x: FilaDia) => x.p.stationCode;
}
