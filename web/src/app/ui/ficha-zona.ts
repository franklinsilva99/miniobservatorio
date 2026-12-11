import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PronosticoMeteo, iconoMeteo } from '../core/modelo-meteo';
import { degradadoTemp, grados, posicion } from './temperatura';
import { leerIso, titulo } from './util';

const TZ = { timeZone: 'America/Lima' } as const;
/** «2026-12-12» → «Sáb, 12 dic.» */
const diaTitulo = (d: string) => {
  const t = leerIso(d).toLocaleDateString('es-PE', { ...TZ, weekday: 'short', day: 'numeric', month: 'short' }).replace(/\.,/, ',');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/**
 * Tarjeta flotante de una zona del pronóstico meteorológico, como la del observatorio: día elegido con ícono, máxima y
 * mínima sobre la escala de temperatura, descripción y próximos días con su barra dentro del rango de la zona.
 * Se usa sobre el mapa del pronóstico y del inicio.
 */
@Component({
  selector: 'pc-ficha-zona',
  imports: [RouterLink],
  templateUrl: './ficha-zona.html',
  styleUrl: './ficha-zona.scss',
})
export class FichaZona {
  readonly zona = input.required<PronosticoMeteo>();
  /** Día elegido (aaaa-mm-dd); sin él, el primero. */
  readonly dia = input<string | null>(null);
  readonly departamento = input<string | null>(null);
  /** Enlace a la página del pronóstico (en el inicio). */
  readonly enlace = input(false);
  readonly cerrar = output<void>();
  readonly elegirDia = output<string>();

  protected readonly f = { titulo, iconoMeteo, diaTitulo, posicion };
  protected readonly escala = degradadoTemp(-20, 40);

  protected readonly z = computed(() => {
    const p = this.zona();
    const dias = p.pronostico.map(x => ({ x, min: grados(x.n_tem_min), max: grados(x.n_tem_max) }));
    const vals = dias.flatMap(x => [x.min, x.max]).filter((v): v is number => v != null);
    const bajo = vals.length ? Math.min(...vals) : 0, alto = vals.length ? Math.max(...vals) : 0;
    const hoy = dias.find(x => x.x.d_fec_diapron === this.dia()) ?? dias[0] ?? null;
    return { p, hoy, diaSel: hoy ? hoy.x.d_fec_diapron : null, dias, bajo, alto, rango: degradadoTemp(bajo, alto) };
  });
}
