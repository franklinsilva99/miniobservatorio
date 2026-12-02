import { Component, ElementRef, afterRenderEffect, computed, inject, input, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { HidroService, estado } from '../../core/hidro.service';
import { marcadorEstacion, sinNulos, valorPrincipal } from '../../core/marcadores';
import { Escala, EstacionPublica, HidrogramaPublico, Variable } from '../../core/modelo';
import { EtiquetaNivel, EtiquetaTendencia } from '../../ui/etiquetas';
import { descargarPng } from '../../ui/descarga';
import { GraficoFlotante, PuntoFlotante } from '../../ui/grafico-flotante';
import { Medidas, chart, lineasUmbral, marcas } from '../../ui/graficos';
import { HtmlPipe } from '../../ui/html.pipe';
import { Mapa } from '../../ui/mapa';
import { Acerca } from '../../ui/acerca';
import { hoyLima } from '../pronostico/pronostico-dia';
import { NIVELES, TENDENCIA, diaLargo, esc, estilo, fechaLarga, fmt, hm, leerFecha, leerIso, momento, norm, titulo, unidad } from '../../ui/util';

type Carga = { estado: 'cargando' | 'error' | 'ok'; h?: HidrogramaPublico };

/** Monitoreo hidrológico como el observatorio: estado, estaciones, mapa, indicadores y ficha con hidrograma en una ventana. */
@Component({
  selector: 'pc-monitoreo',
  imports: [Mapa, RouterLink, EtiquetaNivel, EtiquetaTendencia, HtmlPipe, GraficoFlotante, Acerca],
  templateUrl: './monitoreo.html',
  styleUrl: './monitoreo.scss',
})
export class Monitoreo {
  /** ?estacion=<código> */
  readonly estacion = input<string>();

  protected readonly H = inject(HidroService);
  private readonly router = inject(Router);
  protected readonly f = { fmt, hm, momento, titulo, estilo, unidad, valorPrincipal, NIVELES, TENDENCIA, diaLargo };
  protected readonly pestana = signal<'estado' | 'estaciones'>('estado');
  /** Celular: lista o mapa (en pantalla ancha se ven juntos). */
  protected readonly vista = signal<'lista' | 'mapa'>('lista');
  private readonly ficha = viewChild.required<ElementRef<HTMLDialogElement>>('ficha');
  private readonly zonaGrafico = viewChild<ElementRef<HTMLElement>>('zonaGrafico');
  protected readonly busqueda = signal('');
  protected readonly valores = signal(false);
  protected readonly escala = signal<Escala>('HOURLY');
  protected readonly variableElegida = signal<Variable | null>(null);
  /** Día final del hidrograma (aaaa-mm-dd); null: hasta el último dato. */
  protected readonly fechaGrafico = signal<string | null>(null);
  protected readonly hoy = hoyLima();
  protected readonly PRIMERA_FECHA = '2000-01-01';

  protected readonly sel = computed(() => this.H.estacion(this.estacion()));
  protected readonly variable = computed<Variable>(() => {
    const e = this.sel(), v = this.variableElegida();
    return e && v && e.variables.includes(v) ? v : e?.variables.includes('FLOW') ? 'FLOW' : 'LEVEL';
  });
  protected readonly lista = computed(() => {
    const q = norm(this.busqueda().trim());
    return [...this.H.estaciones()]
      .filter(e => !q || norm(`${e.stationName} ${e.waterBody} ${e.department} ${e.stationCode}`).includes(q))
      .sort((a, b) => estado(b) - estado(a) || a.stationName.localeCompare(b.stationName));
  });
  protected readonly marcadores = computed(() => sinNulos(this.H.estaciones().map(marcadorEstacion)));
  protected readonly estadoDe = estado;
  /** Reporte: todas las estaciones, de la más grave a la normal y luego por nombre. */
  protected readonly porEstado = computed(() => [...this.H.estaciones()]
    .sort((a, b) => estado(b) - estado(a) || a.stationName.localeCompare(b.stationName)));
  protected readonly generado = signal<Date | null>(null);
  protected readonly fl = (d: Date | null) => d ? fechaLarga(d) : '—';

  private readonly carga = toSignal(combineLatest([toObservable(this.sel), toObservable(this.variable), toObservable(this.escala),
    toObservable(this.fechaGrafico)]).pipe(
    switchMap(([e, v, s, d]) => !e || (!e.reading && !d) ? of<Carga | null>(null) : this.H.datos.hidrograma(e.stationCode, v, s, d).pipe(
      map(h => ({ estado: 'ok', h }) as Carga), startWith({ estado: 'cargando' } as Carga), catchError(() => of({ estado: 'error' } as Carga))))),
  { initialValue: null });
  protected readonly estadoGrafico = computed(() => this.carga()?.estado ?? null);

  /** Horario: las 72 h del hidrograma; diario: los últimos 60 días con dato. Con recuadro flotante por dato. */
  protected readonly grafico = computed(() => {
    const h = this.carga()?.h;
    if (!h) return null;
    const diario = h.scale === 'DAILY';
    let pts = h.points;
    if (diario) {
      const ult = pts.map(p => p.value != null).lastIndexOf(true);
      pts = ult < 0 ? [] : pts.slice(Math.max(0, ult - 59), ult + 1);
    }
    const fechas = pts.map(p => leerIso(p.date));
    const etiquetas = fechas.map(d => diario ? d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }) : hm(d));
    const var_ = h.variable === 'FLOW' ? 'Caudal' : 'Nivel', un = unidad(h.unit);
    const v = pts.map(p => p.value ?? null);
    const thr = lineasUmbral(h.thresholds);
    let medidas: Medidas | undefined;
    const svg = chart({ medir: m => (medidas = m), ser: [{ v, c: '#1d4ed8', w: 2.4, pts: true, hueco: diario ? 1 : 12 }], thr,
      xl: marcas(etiquetas, 10), w: 760, h: 320, ytit: esc(`${var_} (${un})`), aria: esc(`Hidrograma de ${h.stationName}`) });
    const umbrales = thr.map(t => ({ t: `Umbral ${t.l.toLowerCase()}`, v: `${fmt(t.v)} ${un}`, c: t.c })).reverse();
    const puntos = v.flatMap((x, i): PuntoFlotante[] => x == null ? [] : [{ i, v: x, fecha: fechaLarga(fechas[i], !diario),
      filas: [{ t: diario ? `${var_} promedio` : var_, v: `${fmt(x)} ${un}`, fuerte: true }, ...umbrales] }]);
    return { unidad: un, variable: var_, svg, medidas, puntos, umbrales: !!h.thresholds, diario, vacio: !v.some(x => x != null) };
  });

  constructor() {
    /* La ventana se abre al elegir una estación (lista, mapa o enlace) y se cierra al quitarla. */
    afterRenderEffect(() => {
      const d = this.ficha().nativeElement, e = this.sel();
      if (e && !d.open) d.showModal();
      else if (!e && d.open) d.close();
    });
  }

  /** Esc, botón cerrar o clic fuera: quita la estación de la dirección. */
  cerrada(): void {
    if (this.sel()) this.elegir(null);
  }

  fuera(e: MouseEvent): void {
    if (e.target === this.ficha().nativeElement) this.ficha().nativeElement.close();
  }

  descargar(): void {
    const svg = this.zonaGrafico()?.nativeElement.querySelector('svg'), e = this.sel(), g = this.grafico();
    if (!svg || !e || !g) return;
    descargarPng(svg, `hidrograma-${e.stationCode}-${g.diario ? 'diario' : 'horario'}.png`,
      `${e.stationName} · ${g.variable} ${g.diario ? 'diario' : 'horario'} (${g.unidad})`,
      `${titulo(e.waterBodyType)} ${titulo(e.waterBody)} · Último dato ${momento(this.fechaLectura(e))} · SENAMHI, portal de contingencia`);
  }

  elegir(id: string | null): void {
    this.router.navigate([], { queryParams: { estacion: id }, replaceUrl: true });
    this.variableElegida.set(null);
    this.fechaGrafico.set(null);
  }

  /** Hoy o vacío vuelve al último dato; fuera de rango se ajusta al límite. */
  elegirFecha(valor: string): void {
    const f = valor && valor < this.PRIMERA_FECHA ? this.PRIMERA_FECHA : valor;
    this.fechaGrafico.set(!f || f >= this.hoy ? null : f);
  }

  /** «15 de marzo de 2026» para la fecha elegida. */
  protected fechaElegida(): string {
    const f = this.fechaGrafico();
    return f ? fechaLarga(leerIso(f), false).replace(/^[^,]+, /, '') : '';
  }

  elegirMarcador(id: string): void {
    this.elegir(id.slice(2));
  }

  /** Fecha de lecturas de la red, «26 de noviembre a las 15:00 h». */
  protected lecturas(): string {
    const u = this.H.ultimaLectura();
    return u ? `${diaLargo(u)} a las ${hm(u)} h` : '—';
  }

  /** Reporte con la impresión del navegador (guardar como PDF), como el del aviso. */
  imprimir(): void {
    this.generado.set(new Date());
    this.ficha().nativeElement.close();
    setTimeout(() => window.print());
  }

  protected fechaLectura(e: EstacionPublica): Date | null {
    return leerFecha(e.reading?.date);
  }

  protected barra(n: number): string {
    return `${(100 * (this.H.porEstado().find(x => x.n === n)?.c ?? 0)) / Math.max(1, this.H.estaciones().length)}%`;
  }
}
