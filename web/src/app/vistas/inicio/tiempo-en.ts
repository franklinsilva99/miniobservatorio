import { Component, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { DatosService } from '../../core/datos.service';
import { ObservacionMeteo } from '../../core/modelo-meteo';

const CLAVE = 'pc-estacion-tiempo';
/** Centro de Lima: sin estación elegida se muestra la más cercana, como «San Isidro» en el observatorio. */
const LIMA = { lat: -12.046, lon: -77.043 };
/** Más viejo que esto, ya no se presenta como «Ahora». */
const RECIENTE_MIN = 90;
const RUMBO: Record<string, string> = {
  N: 'Norte', NNE: 'Nor-noreste', NE: 'Noreste', ENE: 'Este-noreste', E: 'Este', ESE: 'Este-sureste', SE: 'Sureste',
  SSE: 'Sur-sureste', S: 'Sur', SSO: 'Sur-suroeste', SO: 'Suroeste', OSO: 'Oeste-suroeste', O: 'Oeste', ONO: 'Oeste-noroeste',
  NO: 'Noroeste', NNO: 'Nor-noroeste',
};
const distancia = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  (a.lat - b.lat) ** 2 + ((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) ** 2;

/**
 * «Tiempo en…» del observatorio, con la última observación de una estación automática (dato crudo de SIREDA vía el
 * servicio de meteorología). Solo aparece si el servicio publica observaciones.
 */
@Component({
  selector: 'pc-tiempo-en',
  imports: [DecimalPipe],
  templateUrl: './tiempo-en.html',
  styleUrl: './tiempo-en.scss',
})
export class TiempoEn {
  private readonly datos = inject(DatosService);
  private readonly navegador = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly elegida = signal<string | null>(this.navegador ? localStorage.getItem(CLAVE) : null);
  protected readonly acerca = signal(false);
  protected readonly RUMBO = RUMBO;

  protected readonly estaciones = computed(() => [...(this.datos.observacionesMeteo.datos() ?? [])]
    .sort((a, b) => a.stationName.localeCompare(b.stationName, 'es')));
  protected readonly obs = computed<ObservacionMeteo | null>(() => {
    const l = this.estaciones(), c = this.elegida();
    if (!l.length) return null;
    return l.find(e => e.stationCode === c)
      ?? l.reduce((a, b) => distancia(b, LIMA) < distancia(a, LIMA) ? b : a);
  });
  protected readonly momento = computed(() => {
    const o = this.obs();
    if (!o) return null;
    const t = new Date(o.observedAt);
    const hora = t.toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hour12: false });
    const min = (Date.now() - t.getTime()) / 60000;
    return { hora, reciente: min <= RECIENTE_MIN, dia: t.toLocaleDateString('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short' }) };
  });

  elegir(codigo: string): void {
    this.elegida.set(codigo);
    if (this.navegador) localStorage.setItem(CLAVE, codigo);
  }

  /** Cerca de la ubicación del usuario, si la comparte. */
  cercana(): void {
    navigator.geolocation?.getCurrentPosition(p => {
      const yo = { lat: p.coords.latitude, lon: p.coords.longitude }, l = this.estaciones();
      if (l.length) this.elegir(l.reduce((a, b) => distancia(b, yo) < distancia(a, yo) ? b : a).stationCode);
    }, () => undefined, { maximumAge: 600_000, timeout: 8_000 });
  }

  protected num(v: number | null, dec = 1): string {
    return v == null ? '—' : v.toLocaleString('es-PE', { maximumFractionDigits: dec });
  }
}
