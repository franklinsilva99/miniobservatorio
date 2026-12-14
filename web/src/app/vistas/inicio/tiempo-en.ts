import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { UbicacionService } from '../../core/ubicacion.service';

/** Más viejo que esto, ya no se presenta como «Ahora». */
const RECIENTE_MIN = 90;
const RUMBO: Record<string, string> = {
  N: 'Norte', NNE: 'Nor-noreste', NE: 'Noreste', ENE: 'Este-noreste', E: 'Este', ESE: 'Este-sureste', SE: 'Sureste',
  SSE: 'Sur-sureste', S: 'Sur', SSO: 'Sur-suroeste', SO: 'Suroeste', OSO: 'Oeste-suroeste', O: 'Oeste', ONO: 'Oeste-noroeste',
  NO: 'Noroeste', NNO: 'Nor-noroeste',
};

/**
 * «Tiempo en…» del observatorio, con la última observación de una estación automática (dato crudo de SIREDA vía el
 * servicio de meteorología). Solo aparece si el servicio publica observaciones.
 */
@Component({
  selector: 'pc-tiempo-en',
  imports: [DecimalPipe, RouterLink],
  templateUrl: './tiempo-en.html',
  styleUrl: './tiempo-en.scss',
})
export class TiempoEn {
  /** Estación elegida y ubicación, compartidas con los mapas (inicio y pronóstico se acercan al mismo departamento). */
  protected readonly u = inject(UbicacionService);
  protected readonly acerca = signal(false);
  protected readonly RUMBO = RUMBO;

  protected readonly estaciones = this.u.estaciones;
  protected readonly obs = this.u.estacion;
  protected readonly momento = computed(() => {
    const o = this.obs();
    if (!o) return null;
    const t = new Date(o.observedAt);
    const hora = t.toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hour12: false });
    const min = (Date.now() - t.getTime()) / 60000;
    return { hora, reciente: min <= RECIENTE_MIN, dia: t.toLocaleDateString('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short' }) };
  });

  elegir(codigo: string): void { this.u.elegir(codigo); }

  protected num(v: number | null, dec = 1): string {
    return v == null ? '—' : v.toLocaleString('es-PE', { maximumFractionDigits: dec });
  }
}
