import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { UbicacionService } from '../../core/ubicacion.service';
import { iconoMeteo } from '../../core/modelo-meteo';

/** Más viejo que esto, ya no se presenta como «Ahora». */
const RECIENTE_MIN = 90;
const RUMBO: Record<string, string> = {
  N: 'Norte', NNE: 'Nor-noreste', NE: 'Noreste', ENE: 'Este-noreste', E: 'Este', ESE: 'Este-sureste', SE: 'Sureste',
  SSE: 'Sur-sureste', S: 'Sur', SSO: 'Sur-suroeste', SO: 'Suroeste', OSO: 'Oeste-suroeste', O: 'Oeste', ONO: 'Oeste-noroeste',
  NO: 'Noroeste', NNO: 'Nor-noroeste',
};

/**
 * «Tiempo en…» por lugar (localidad del pronóstico meteorológico): su pronóstico del día y, si hay una estación
 * automática con temperatura cerca, su última lectura como «Ahora» (dato crudo de SIREDA, nombrando la estación).
 * Solo aparece si el servicio de meteorología publica pronósticos.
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

  protected readonly lugares = this.u.lugares;
  protected readonly lugar = this.u.lugar;
  protected readonly cerca = this.u.estacion;
  protected readonly icono = iconoMeteo;

  /** Día del pronóstico a mostrar: hoy si la ronda lo trae; si no, el primero (la ronda de la tarde empieza mañana). */
  protected readonly dia = computed(() => {
    const dias = this.lugar()?.pronostico.pronostico ?? [];
    if (!dias.length) return null;
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
    const d = dias.find(x => x.d_fec_diapron === hoy) ?? dias.find(x => x.d_fec_diapron > hoy) ?? dias[0];
    const f = new Date(d.d_fec_diapron + 'T12:00:00-05:00');
    const manana = new Date(f.getTime() - 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Lima' }) === hoy;
    const cuando = d.d_fec_diapron === hoy ? 'hoy' : manana ? 'mañana'
      : f.toLocaleDateString('es-PE', { timeZone: 'America/Lima', weekday: 'short', day: 'numeric' });
    return { ...d, cuando };
  });

  protected readonly momento = computed(() => {
    const o = this.cerca()?.obs;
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
