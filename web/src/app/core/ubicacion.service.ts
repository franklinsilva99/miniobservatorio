import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { DatosService } from './datos.service';
import { ObservacionMeteo } from './modelo-meteo';

const CLAVE = 'pc-estacion-tiempo';
/** Centro de Lima: sin estación elegida ni ubicación, «Tiempo en…» muestra la más cercana (como «San Isidro» en el observatorio). */
const LIMA = { lat: -12.046, lon: -77.043 };

export interface Punto { lat: number; lon: number }

const distancia = (a: Punto, b: Punto) => (a.lat - b.lat) ** 2 + ((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) ** 2;
const cercana = <T extends Punto>(l: T[], p: Punto) => l.reduce((a, b) => distancia(b, p) < distancia(a, p) ? b : a);

/**
 * Dónde está la persona, para la tarjeta «Tiempo en…» y para acercar los mapas a su departamento.
 * - Ubicación del navegador: solo con HTTPS (o localhost). Sin preguntar al abrir: se usa si ya dio permiso, o al tocar el botón.
 * - Si no, la estación que eligió en «Tiempo en…» (guardada en el navegador).
 * - Sin ninguna de las dos, los mapas muestran todo el Perú.
 */
/** Valores que muestra «Tiempo en…»; sin ninguno, la tarjeta saldría vacía. */
const conDato = (o: ObservacionMeteo) => [o.temperature, o.maxTemperatureToday, o.minTemperatureToday, o.precipitation,
  o.humidity, o.windSpeed, o.windDirection].some(v => v != null);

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

  /** Solo estaciones con algo que mostrar en «Tiempo en…» (las hidrológicas o con sensores caídos llegan sin valores). */
  readonly estaciones = computed(() => (this.datos.observacionesMeteo.datos() ?? []).filter(conDato)
    .sort((a, b) => a.stationName.localeCompare(b.stationName, 'es')));
  /** Estación de «Tiempo en…»: la elegida, la más cercana a la persona o la más cercana a Lima. */
  readonly estacion = computed<ObservacionMeteo | null>(() => {
    const l = this.estaciones(), c = this.elegida(), p = this.posicion();
    if (!l.length) return null;
    return l.find(e => e.stationCode === c) ?? cercana(l, p ?? LIMA);
  });
  /** Punto al que se acercan los mapas: solo si la persona dio su ubicación o eligió una estación. */
  readonly foco = computed<Punto | null>(() => {
    const e = this.estacion(), p = this.posicion();
    if (this.elegida() && e) return { lat: e.lat, lon: e.lon };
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
   * Pide la ubicación (el navegador pregunta la primera vez). Al tocar el botón, la estación pasa a ser la más cercana;
   * al abrir la página con permiso ya dado, se respeta la estación que la persona eligió.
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
