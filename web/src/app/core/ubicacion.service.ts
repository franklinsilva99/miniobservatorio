import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { DatosService } from './datos.service';
import { ObservacionMeteo, PronosticoMeteo } from './modelo-meteo';

const CLAVE = 'pc-lugar-tiempo';
/** Centro de Lima: sin lugar elegido ni ubicación, «Tiempo en…» muestra la localidad más cercana. */
const LIMA = { lat: -12.046, lon: -77.043 };

export interface Punto { lat: number; lon: number }

const distancia = (a: Punto, b: Punto) => (a.lat - b.lat) ** 2 + ((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) ** 2;
/** Kilómetros aproximados (equirectangular: basta para distancias cortas). */
const km = (a: Punto, b: Punto) => Math.sqrt(distancia(a, b)) * 111.2;
/** Más lejos que esto, la estación ya no representa el tiempo actual del lugar. */
export const RADIO_ESTACION_KM = 25;

/** Localidad del pronóstico meteorológico, con sus coordenadas como número. */
export interface Lugar extends Punto { codigo: string; nombre: string; pronostico: PronosticoMeteo }
/** Estación automática con temperatura más cercana al lugar, para el dato «Ahora». */
export interface EstacionCercana { obs: ObservacionMeteo; km: number }
const cercana = <T extends Punto>(l: T[], p: Punto) => l.reduce((a, b) => distancia(b, p) < distancia(a, p) ? b : a);

/**
 * Dónde está la persona, para la tarjeta «Tiempo en…» y para acercar los mapas a su departamento.
 * - Ubicación del navegador: solo con HTTPS (o localhost). Sin preguntar al abrir: se usa si ya dio permiso, o al tocar el botón.
 * - Si no, el lugar (localidad de pronóstico) que eligió en «Tiempo en…» (guardado en el navegador).
 * - Sin ninguna de las dos, los mapas muestran todo el Perú.
 */
@Injectable({ providedIn: 'root' })
export class UbicacionService {
  private readonly datos = inject(DatosService);
  private readonly navegador = isPlatformBrowser(inject(PLATFORM_ID));

  /** El botón de ubicación solo aparece donde el navegador puede responder (en el piloto por http no lo hará). */
  readonly puedeUbicar = this.navegador && window.isSecureContext && 'geolocation' in navigator;
  readonly elegida = signal<string | null>(this.navegador ? localStorage.getItem(CLAVE) : null);
  readonly posicion = signal<Punto | null>(null);
  /** Cuenta los toques del botón de ubicación: el mapa vuelve al lugar aunque la persona lo haya movido. */
  readonly pedido = signal(0);

  /** Localidades del pronóstico meteorológico: lo que la persona elige en «Tiempo en…». */
  readonly lugares = computed<Lugar[]>(() => (this.datos.pronosticosMeteo.datos() ?? [])
    .map(p => ({ codigo: p.c_cod_zona, nombre: p.v_nom_zona, lat: Number(p.n_lat_sig), lon: Number(p.n_lon_sig), pronostico: p }))
    .filter(l => Number.isFinite(l.lat) && Number.isFinite(l.lon))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
  /** Lugar de «Tiempo en…»: el elegido, el más cercano a la persona o el más cercano a Lima. */
  readonly lugar = computed<Lugar | null>(() => {
    const l = this.lugares(), c = this.elegida(), p = this.posicion();
    if (!l.length) return null;
    return l.find(e => e.codigo === c) ?? cercana(l, p ?? LIMA);
  });
  /** Estación con temperatura más cercana al lugar, si está dentro del radio; si no, solo se muestra el pronóstico. */
  readonly estacion = computed<EstacionCercana | null>(() => {
    const l = this.lugar();
    const con = (this.datos.observacionesMeteo.datos() ?? []).filter(o => o.temperature != null);
    if (!l || !con.length) return null;
    const obs = cercana(con, l), d = km(l, obs);
    return d <= RADIO_ESTACION_KM ? { obs, km: d } : null;
  });
  /** Punto al que se acercan los mapas: solo si la persona dio su ubicación o eligió un lugar. */
  readonly foco = computed<Punto | null>(() => {
    const l = this.lugar(), p = this.posicion();
    if (this.elegida() && l) return { lat: l.lat, lon: l.lon };
    return p;
  });

  constructor() {
    if (!this.puedeUbicar) return;
    navigator.permissions?.query({ name: 'geolocation' })
        .then(s => { if (s.state === 'granted') this.ubicar(false); })
      .catch(() => undefined);
  }

  elegir(codigo: string): void {
    this.elegida.set(codigo);
    if (this.navegador) localStorage.setItem(CLAVE, codigo);
  }

  /**
   * Pide la ubicación (el navegador pregunta la primera vez). Al tocar el botón, el lugar pasa a ser el más cercano;
   * al abrir la página con permiso ya dado, se respeta el lugar que la persona eligió.
   */
  ubicar(boton = true): void {
    if (!this.puedeUbicar) return;
    navigator.geolocation.getCurrentPosition(p => {
      this.posicion.set({ lat: p.coords.latitude, lon: p.coords.longitude });
      if (!boton) return;
      this.elegida.set(null);
      localStorage.removeItem(CLAVE);
      this.pedido.update(n => n + 1);
    }, () => undefined, { maximumAge: 600_000, timeout: 8_000 });
  }
}
