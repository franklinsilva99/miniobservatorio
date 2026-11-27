import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { HidroService, estado } from '../../core/hidro.service';
import { marcadorEstacion, sinNulos, valorPrincipal } from '../../core/marcadores';
import { Escala, EstacionPublica, HidrogramaPublico, Variable } from '../../core/modelo';
import { EtiquetaNivel, EtiquetaTendencia } from '../../ui/etiquetas';
import { chart, lineasUmbral, marcas } from '../../ui/graficos';
import { HtmlPipe } from '../../ui/html.pipe';
import { Mapa } from '../../ui/mapa';
import { NIVELES, diaLargo, estilo, fmt, hm, leerFecha, leerIso, momento, norm, titulo, unidad } from '../../ui/util';

type Carga = { estado: 'cargando' | 'error' | 'ok'; h?: HidrogramaPublico };

/** Monitoreo hidrológico como el observatorio: estado, estaciones, mapa, indicadores y ficha con hidrograma. */
@Component({
  selector: 'pc-monitoreo',
  imports: [Mapa, RouterLink, EtiquetaNivel, EtiquetaTendencia, HtmlPipe],
  templateUrl: './monitoreo.html',
  styleUrl: './monitoreo.scss',
})
export class Monitoreo {
  /** ?estacion=<código> */
  readonly estacion = input<string>();

  protected readonly H = inject(HidroService);
  private readonly router = inject(Router);
  protected readonly f = { fmt, hm, momento, titulo, estilo, unidad, valorPrincipal, NIVELES, diaLargo };
  protected readonly pestana = signal<'estado' | 'estaciones'>('estado');
  protected readonly busqueda = signal('');
  protected readonly valores = signal(false);
  protected readonly escala = signal<Escala>('HOURLY');
  protected readonly variableElegida = signal<Variable | null>(null);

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

  private readonly carga = toSignal(combineLatest([toObservable(this.sel), toObservable(this.variable), toObservable(this.escala)]).pipe(
    switchMap(([e, v, s]) => !e || !e.reading ? of<Carga | null>(null) : this.H.datos.hidrograma(e.stationCode, v, s).pipe(
      map(h => ({ estado: 'ok', h }) as Carga), startWith({ estado: 'cargando' } as Carga), catchError(() => of({ estado: 'error' } as Carga))))),
  { initialValue: null });
  protected readonly estadoGrafico = computed(() => this.carga()?.estado ?? null);

  /** Horario: las 72 h del hidrograma; diario: los últimos 60 días con dato. */
  protected readonly grafico = computed(() => {
    const h = this.carga()?.h;
    if (!h) return null;
    let pts = h.points;
    if (h.scale === 'DAILY') {
      const ult = pts.map(p => p.value != null).lastIndexOf(true);
      pts = ult < 0 ? [] : pts.slice(Math.max(0, ult - 59), ult + 1);
    }
    const fechas = pts.map(p => leerIso(p.date));
    const etiquetas = fechas.map(d => h.scale === 'DAILY' ? d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }) : hm(d));
    return {
      unidad: unidad(h.unit),
      svg: chart({ ser: [{ v: pts.map(p => p.value ?? null), c: '#2563eb', pts: true, hueco: h.scale === 'DAILY' ? 1 : 12 }],
        thr: lineasUmbral(h.thresholds), xl: marcas(etiquetas, 10), w: 1200, h: 300, aria: `Hidrograma de ${h.stationName}` }),
      umbrales: !!h.thresholds,
    };
  });

  elegir(id: string | null): void {
    this.router.navigate([], { queryParams: { estacion: id }, replaceUrl: true });
    this.variableElegida.set(null);
  }

  elegirMarcador(id: string): void {
    this.elegir(id.slice(2));
  }

  /** Fecha de lecturas de la red, «26 de noviembre a las 15:00 h». */
  protected lecturas(): string {
    const u = this.H.ultimaLectura();
    return u ? `${diaLargo(u)} a las ${hm(u)} h` : '—';
  }

  protected fechaLectura(e: EstacionPublica): Date | null {
    return leerFecha(e.reading?.date);
  }

  protected barra(n: number): string {
    return `${(100 * (this.H.porEstado().find(x => x.n === n)?.c ?? 0)) / Math.max(1, this.H.estaciones().length)}%`;
  }
}
