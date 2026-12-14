import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, map, shareReplay, timeout } from 'rxjs';
import { CONFIG } from './config';
import {
  AvisoDetalle, AvisoPublico, Escala, EstacionPublica, HidrogramaPublico, PronosticoPublico, Respuesta, SeriePronostico, Variable,
} from './modelo';
import { AvisoMeteo, AvisoMeteoDetalle, DepartamentoMeteo, PoligonosAviso, PronosticoMeteo, ObservacionMeteo, SerieObservacion } from './modelo-meteo';

/** API pública de meteorología, bajo /api del mismo dominio (nginx la envía al sistema de pronóstico). */
const METEO = '/v1/public';
/** «Nivel 3» o 3 → 3. */
const nivelPoligono = (v: unknown) => Number(String(v ?? '').match(/\d/)?.[0] ?? 0);

/** cargando: primera consulta; al-dia: última consulta correcta; copia: se muestra la última copia guardada. */
export type Salud = 'cargando' | 'al-dia' | 'copia' | 'no-disponible';

/** Producto que se consulta periódicamente y se guarda en el navegador para verlo sin conexión. */
export class Recurso<T> {
  readonly datos = signal<T | null>(null);
  readonly salud = signal<Salud>('cargando');
  /** Hora de la última respuesta válida (de la API o de la copia). */
  readonly recibido = signal<Date | null>(null);

  constructor(private readonly clave: string, private readonly leer: () => Observable<T>) {}

  restaurar(): void {
    try {
      const copia = JSON.parse(localStorage.getItem(this.clave) ?? 'null');
      if (copia) {
        this.datos.set(copia.datos);
        this.recibido.set(new Date(copia.recibido));
      }
    } catch { /* sin almacenamiento local */ }
  }

  async actualizar(): Promise<void> {
    try {
      const datos = await firstValueFrom(this.leer());
      const ahora = new Date();
      this.datos.set(datos);
      this.recibido.set(ahora);
      this.salud.set('al-dia');
      try { localStorage.setItem(this.clave, JSON.stringify({ datos, recibido: ahora })); } catch { /* lleno o bloqueado */ }
    } catch {
      this.salud.set(this.datos() ? 'copia' : 'no-disponible');
    }
  }
}

@Injectable({ providedIn: 'root' })
export class DatosService {
  private readonly http = inject(HttpClient);
  private iniciado = false;
  private readonly memoria = new Map<string, Observable<unknown>>();

  readonly avisos = new Recurso<AvisoPublico[]>('pc-avisos-hidro', () => this.get('/hydrology/warnings'));
  readonly estaciones = new Recurso<EstacionPublica[]>('pc-estaciones-hidro', () => this.get('/hydrology/monitoring/stations'));
  readonly pronosticos = new Recurso<PronosticoPublico[]>('pc-pronosticos-hidro', () => this.get('/hydrology/forecasts'));
  /** Avisos meteorológicos recientes (sistema de pronóstico de contingencia). */
  readonly avisosMeteo = new Recurso<AvisoMeteo[]>('pc-avisos-meteo', () => this.get(METEO + '/risks/weather-warnings'));
  /** Pronóstico meteorológico por localidad (última ronda publicada de cada sector). */
  readonly pronosticosMeteo = new Recurso<PronosticoMeteo[]>('pc-pronosticos-meteo', () => this.get(METEO + '/forecasts'));
  /** Última observación de las estaciones automáticas (tiempo real, dato crudo). */
  readonly observacionesMeteo = new Recurso<ObservacionMeteo[]>('pc-observaciones-meteo', () => this.get(METEO + '/observations/latest'));
  private readonly recursos = [this.avisos, this.estaciones, this.pronosticos, this.avisosMeteo, this.pronosticosMeteo, this.observacionesMeteo];
  readonly verificado = signal<Date | null>(null);
  readonly actualizando = signal(false);
  /** Aviso general: hidrología es el producto base; meteorología solo se oculta si su servicio no responde. */
  readonly sinConexion = computed(() => [this.avisos, this.estaciones, this.pronosticos].every(r => r.salud() === 'copia' || r.salud() === 'no-disponible'));

  /** Solo en el navegador: copia local, primera consulta y ciclo periódico mientras la pestaña está visible. */
  iniciar(): void {
    if (this.iniciado) return;
    this.iniciado = true;
    this.recursos.forEach(r => r.restaurar());
    this.refrescar();
    setInterval(() => !document.hidden && this.refrescar(), CONFIG.intervaloMs);
    document.addEventListener('visibilitychange', () => !document.hidden && this.refrescar());
    window.addEventListener('online', () => this.refrescar());
  }

  async refrescar(): Promise<void> {
    if (this.actualizando()) return;
    this.actualizando.set(true);
    try {
      await Promise.all(this.recursos.map(r => r.actualizar()));
      this.verificado.set(new Date());
      this.memoria.clear();
    } finally {
      this.actualizando.set(false);
    }
  }

  historial(anio: number): Observable<AvisoPublico[]> {
    return this.recordar(`/hydrology/warnings/history?year=${anio}`);
  }

  detalleAviso(id: number): Observable<AvisoDetalle> {
    return this.recordar(`/hydrology/warnings/${id}`);
  }

  /** fecha (aaaa-mm-dd): día final del hidrograma; sin ella, hasta el último dato de la estación. */
  hidrograma(codigo: string, variable: Variable, escala: Escala, fecha: string | null = null): Observable<HidrogramaPublico> {
    return this.recordar(`/hydrology/monitoring/stations/${encodeURIComponent(codigo)}/hydrograph?variable=${variable}&scale=${escala}`
      + (fecha ? `&date=${fecha}` : ''));
  }

  seriePronostico(codigo: string): Observable<SeriePronostico> {
    return this.recordar(`/hydrology/forecasts/${encodeURIComponent(codigo)}`);
  }

  departamentosMeteo(): Observable<DepartamentoMeteo[]> {
    return this.recordar(METEO + '/forecasts/departments');
  }

  historialMeteo(anio: number): Observable<AvisoMeteo[]> {
    return this.recordar(`${METEO}/risks/weather-warnings/history?year=${anio}`);
  }

  detalleAvisoMeteo(id: string): Observable<AvisoMeteoDetalle> {
    return this.recordar(`${METEO}/risks/weather-warnings/${encodeURIComponent(id)}`);
  }

  /** Polígonos de un día del aviso (GeoJSON sin sobre, ruta del propio aviso); cada entidad lleva su nivel `n` (2 a 4). */
  poligonosMeteo(ruta: string): Observable<PoligonosAviso> {
    return this.recordar(ruta, this.http.get<PoligonosAviso>(ruta).pipe(timeout(CONFIG.timeoutMs), map(fc => ({
      ...fc, features: fc.features.map(f => ({ ...f, properties: { ...f.properties, n: nivelPoligono(f.properties?.['nivel']) } })),
    }))));
  }

  /** Lecturas de una estación automática en las últimas `horas` (1 a 72), del más antiguo al más reciente, sin rellenar huecos. */
  serieObservacion(codigo: string, horas: number): Observable<SerieObservacion> {
    return this.recordar(`${METEO}/observations/stations/${encodeURIComponent(codigo)}/series?hours=${horas}`);
  }

  /** Consultas bajo demanda: una sola petición por ruta hasta el siguiente refresco. */
  private recordar<T>(ruta: string, fuente: Observable<T> = this.get<T>(ruta)): Observable<T> {
    let o = this.memoria.get(ruta) as Observable<T> | undefined;
    if (!o) {
      o = fuente.pipe(shareReplay({ bufferSize: 1, refCount: false }));
      this.memoria.set(ruta, o);
      o.subscribe({ error: () => this.memoria.delete(ruta) });
    }
    return o;
  }

  private get<T>(ruta: string): Observable<T> {
    return this.http.get<Respuesta<T>>(CONFIG.api + ruta).pipe(
      timeout(CONFIG.timeoutMs),
      map(r => {
        if (!r.status || r.data == null) throw new Error(r.message);
        return r.data;
      }),
    );
  }
}
