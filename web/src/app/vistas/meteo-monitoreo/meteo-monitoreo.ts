import { Component, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import type { FeatureCollection } from 'geojson';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { DatosService } from '../../core/datos.service';
import { ObservacionMeteo, SerieObservacion, VariableObs } from '../../core/modelo-meteo';
import { UbicacionService } from '../../core/ubicacion.service';
import { Acerca } from '../../ui/acerca';
import { GraficoFlotante, PuntoFlotante } from '../../ui/grafico-flotante';
import { Medidas, SerieSvg, chart } from '../../ui/graficos';
import { HtmlPipe } from '../../ui/html.pipe';
import { Mapa, Marcador } from '../../ui/mapa';
import { cargarMapa } from '../../ui/mapa-estilo';
import { diaMes, esc, fechaLarga, fmt, norm, titulo } from '../../ui/util';
import {
  ClaveVariable, LISTA_VARIABLES, VARIABLES, cajaDe, departamentoDe, dispersion, flechaViento, histograma, textoValor, valorDe,
} from '../../ui/variables-meteo';

type Carga = { estado: 'cargando' | 'error' | 'ok'; s?: SerieObservacion };

/** Gráficos de la ficha: uno por variable, como la serie del encargo 2 de meteorología. */
const GRAFICOS: { campo: VariableObs; nombre: string; unidad: string; color: string; dec: number; eje: number; barras?: boolean;
    piso?: number; techo?: number }[] = [
  { campo: 'temperature', nombre: 'Temperatura', unidad: '°C', color: '#dc2626', dec: 1, eje: 1 },
  { campo: 'humidity', nombre: 'Humedad relativa', unidad: '%', color: '#1d4ed8', dec: 0, eje: 0, piso: 0, techo: 100 },
  { campo: 'precipitation', nombre: 'Precipitación', unidad: 'mm', color: '#0891b2', dec: 1, eje: 2, barras: true, piso: 0 },
  { campo: 'windSpeed', nombre: 'Velocidad del viento', unidad: 'km/h', color: '#7c3aed', dec: 1, eje: 1, piso: 0 },
];
/** Controles simples del servicio de meteorología («salto:temperature») en palabras. */
const CONTROLES: Record<string, string> = { salto: 'salto brusco', pegado: 'sensor pegado', futuro: 'hora futura' };
const DIEZ_MIN = 600_000;

/**
 * Monitoreo meteorológico en tiempo real como el observatorio (investigadores/tiempo/temperatura, humedad, precipitacion y
 * viento): resumen, estaciones y ubicación a la izquierda, mapa con la última lectura y ficha de la estación con sus gráficos.
 * Solo datos que hay en contingencia: última lectura y series de las estaciones automáticas (SIREDA, dato preliminar).
 */
@Component({
  selector: 'pc-meteo-monitoreo',
  imports: [Mapa, RouterLink, Acerca, HtmlPipe, GraficoFlotante, NgTemplateOutlet],
  templateUrl: './meteo-monitoreo.html',
  styleUrl: './meteo-monitoreo.scss',
})
export class MeteoMonitoreo {
  /** De la ruta: /meteorologia/monitoreo/<variable>. */
  readonly variable = input<ClaveVariable>('temperatura');
  /** ?estacion=<código> */
  readonly estacion = input<string>();

  protected readonly datos = inject(DatosService);
  protected readonly u = inject(UbicacionService);
  private readonly router = inject(Router);
  protected readonly f = { fmt, titulo, flechaViento, textoValor };
  protected readonly VARIABLES = LISTA_VARIABLES;
  protected readonly HORAS = [6, 24, 72];

  protected readonly pestana = signal<'resumen' | 'estaciones' | 'mapa'>('resumen');
  protected readonly busqueda = signal('');
  protected readonly horas = signal(24);
  protected readonly departamento = signal('');
  private readonly deps = signal<FeatureCollection | null>(null);

  protected readonly v = computed(() => VARIABLES[this.variable()] ?? VARIABLES.temperatura);
  private readonly todas = computed(() => this.datos.observacionesMeteo.datos() ?? []);
  /** Estaciones con dato de la variable (el observatorio cuenta solo las que reportan). */
  protected readonly conValor = computed(() => this.todas().filter(o => valorDe(o, this.v()) != null));
  protected readonly valores = computed(() => this.conValor().map(o => valorDe(o, this.v())!));
  /** Departamento de cada estación (por su ubicación en el mapa de departamentos). */
  private readonly depDe = computed(() => {
    const d = this.deps();
    return new Map(this.todas().map(o => [o.stationCode, d ? departamentoDe(d, o.lat, o.lon) : null]));
  });
  protected readonly departamentos = computed(() =>
    (this.deps()?.features ?? []).map(x => String(x.properties?.['DEPARTAMEN'] ?? '')).filter(Boolean).sort((a, b) => a.localeCompare(b, 'es')));
  protected readonly ir = computed(() => this.departamento() ? cajaDe(this.deps(), this.departamento()) : null);

  private readonly ordenadas = computed(() => [...this.conValor()].sort((a, b) => valorDe(b, this.v())! - valorDe(a, this.v())!));
  protected readonly maxima = computed(() => this.ordenadas()[0] ?? null);
  protected readonly minima = computed(() => this.ordenadas().at(-1) ?? null);
  protected readonly altas = computed(() => this.ordenadas().slice(0, 3));
  protected readonly bajas = computed(() => this.v().bajos ? this.ordenadas().slice(-3).reverse() : []);
  protected readonly lista = computed(() => {
    const q = norm(this.busqueda().trim());
    return q ? this.ordenadas().filter(o => norm(`${o.stationName} ${o.stationCode} ${this.dep(o) ?? ''}`).includes(q)) : [];
  });

  protected readonly histograma = computed(() => {
    const v = this.v(), tramos = v.intervalos(this.valores());
    const etiquetas = v.clave === 'temperatura' ? tramos.map(t => t.texto)
      : tramos.map((t, i) => i === 0 ? `<${fmt(t.hasta, v.clave === 'precipitacion' ? 2 : 0)}` : fmt(tramos[i - 1].hasta, v.clave === 'precipitacion' ? 1 : 0));
    return histograma(this.valores(), tramos, etiquetas, `Estaciones por intervalo de ${v.nombre.toLowerCase()}`);
  });
  protected readonly dispersion = computed(() => {
    const v = this.v();
    return dispersion(this.conValor().filter(o => o.altitude != null).map(o => ({ x: valorDe(o, v)!, y: o.altitude!, c: v.color(valorDe(o, v)) })),
      `${v.nombre} frente a la altitud de la estación`);
  });

  protected readonly marcadores = computed<Marcador[]>(() => {
    const v = this.v();
    return this.conValor().map(o => {
      const x = valorDe(o, v);
      return { id: 'o-' + o.stationCode, lat: o.lat, lon: o.lon, forma: 'meteo', fondo: '#ffffff', nombre: titulo(o.stationName),
        fichas: [{ t: textoValor(o, v), fondo: v.color(x), tinta: v.tinta(x) }], titulo: `${titulo(o.stationName)} · ${textoValor(o, v)}` };
    });
  });

  protected readonly sel = computed(() => this.todas().find(o => o.stationCode === this.estacion()) ?? null);
  protected readonly ultimaLectura = computed(() => this.todas().reduce<string | null>((a, o) => !a || o.observedAt > a ? o.observedAt : a, null));

  private readonly carga = toSignal(combineLatest([toObservable(computed(() => this.sel()?.stationCode ?? null)), toObservable(this.horas)]).pipe(
    switchMap(([c, h]) => !c ? of<Carga | null>(null) : this.datos.serieObservacion(c, h).pipe(
      map(s => ({ estado: 'ok', s }) as Carga), startWith({ estado: 'cargando' } as Carga), catchError(() => of({ estado: 'error' } as Carga))))),
  { initialValue: null });
  protected readonly estadoSerie = computed(() => this.carga()?.estado ?? null);

  /**
   * Un gráfico por variable sobre una grilla de 10 minutos entre «from» y «to»: las lecturas horarias se unen y un hueco de
   * más de 70 minutos corta la línea (no se rellena). Las lecturas con marca M van con un círculo naranja.
   */
  protected readonly graficos = computed(() => {
    const s = this.carga()?.s;
    if (!s) return [];
    const desde = Date.parse(s.from), ranuras = Math.max(1, Math.round((Date.parse(s.to) - desde) / DIEZ_MIN));
    const pts = s.points.map(p => ({ p, i: Math.round((Date.parse(p.observedAt) - desde) / DIEZ_MIN) })).filter(x => x.i >= 0 && x.i <= ranuras);
    const difs = pts.slice(1).map((x, k) => x.i - pts[k].i).filter(d => d > 0).sort((a, b) => a - b);
    const paso = difs[Math.floor(difs.length / 2)] ?? 6;
    const xl = this.marcasHora(desde, ranuras);
    return GRAFICOS.map(g => {
      const v: (number | null)[] = Array(ranuras + 1).fill(null), malos: (number | null)[] = Array(ranuras + 1).fill(null);
      const flot: PuntoFlotante[] = [];
      for (const { p, i } of pts) {
        const x = p[g.campo] as number | null;
        if (x == null) continue;
        v[i] = x;
        const m = p.quality?.[g.campo] === 'M';
        if (m) malos[i] = x;
        flot.push({ i, v: x, fecha: fechaLarga(new Date(p.observedAt)), filas: [
          { t: g.nombre, v: `${g.campo === 'windSpeed' && p.windDirectionName ? flechaViento(p.windDirection) + ' ' : ''}${fmt(x, g.dec)} ${g.unidad}`, fuerte: true },
          ...(g.campo === 'windSpeed' && p.windDirectionName ? [{ t: 'Dirección', v: `${p.windDirectionName} · ${fmt(p.windDirection, 0)}°` }] : []),
          ...(m ? [{ t: 'Marca SIREDA', v: 'M (sin confirmar)', c: '#ea580c' }] : []),
        ] });
      }
      const ser: SerieSvg[] = [{ v, c: g.color, w: 2, hueco: g.barras ? paso : 7, barras: g.barras }];
      if (malos.some(x => x != null)) ser.push({ v: malos, c: '#ea580c', w: 0.001, pts: true });
      let medidas: Medidas | undefined;
      const svg = chart({ ser, xl, w: 380, h: 150, dec: g.eje, incluir: g.barras ? [0] : [], piso: g.piso, techo: g.techo, medir: m => (medidas = m),
        aria: esc(`${g.nombre} de ${s.stationName}, últimas ${this.horas()} horas`) });
      return { ...g, svg, medidas: medidas!, puntos: flot, vacio: !flot.length, malos: malos.some(x => x != null) };
    });
  });
  protected readonly hayMalos = computed(() => this.graficos().some(g => g.malos));

  constructor() {
    /* Departamentos del mapa (ya cargados por el mapa): ubican cada estación y alimentan «Ir a una ubicación». */
    afterNextRender(() => { cargarMapa().then(r => this.deps.set(r.deps)).catch(() => undefined); });
  }

  /** Marcas del eje X en horas de Lima: como mucho 7; a medianoche, el día. */
  private marcasHora(desde: number, ranuras: number): [number, string][] {
    const horas = ranuras / 6, cada = [1, 2, 3, 4, 6, 12, 24].find(c => horas / c <= 7) ?? 24, r: [number, string][] = [];
    for (let i = 0; i <= ranuras; i++) {
      const d = new Date(desde + i * DIEZ_MIN), h = (d.getUTCHours() + 19) % 24;
      if (d.getUTCMinutes() !== 0 || h % cada) continue;
      r.push([i, h === 0 && horas > 24 ? diaMes(d) : `${String(h).padStart(2, '0')}:00`]);
    }
    return r;
  }

  protected dep(o: ObservacionMeteo): string | null {
    return this.depDe().get(o.stationCode) ?? null;
  }

  /** «11/12/2026 18:00:00», hora de Lima (como viene de la API). */
  protected lectura(iso: string | null): string {
    const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : '—';
  }

  /** Marca de SIREDA de la variable en la lectura elegida y controles que la anularon. */
  protected calidad(o: ObservacionMeteo): { marca: string | null; controles: string[] } {
    const campo = this.v().campo;
    return {
      marca: o.quality?.[campo] ?? null,
      controles: (o.checks ?? []).map(c => c.split(':')).filter(([, x]) => !x || x === campo).map(([c]) => CONTROLES[c] ?? c),
    };
  }

  elegir(codigo: string | null): void {
    this.router.navigate([], { queryParams: { estacion: codigo }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  elegirMarcador(id: string): void {
    this.elegir(id.slice(2));
  }

  irDepartamento(nombre: string): void {
    this.departamento.set(nombre);
  }
}
