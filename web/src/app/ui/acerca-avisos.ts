import { Component } from '@angular/core';
import { Acerca } from './acerca';
import { NIVELES } from './util';

/** «Acerca de los avisos»: qué es un aviso y qué significa cada nivel. */
@Component({
  selector: 'pc-acerca-avisos',
  imports: [Acerca],
  template: `
    <pc-acerca enlace="Acerca de los avisos" titulo="Acerca de los avisos hidrológicos">
      <p>El SENAMHI emite un aviso hidrológico cuando el nivel o el caudal de un río, medido en una estación de la red,
        alcanza un umbral de peligro. Cada aviso indica la estación, el río, su vigencia (inicio y fin) y los centros
        poblados de posible afectación.</p>
      <ul class="niv">
        @for (n of niveles; track n.n) {
          <li><span class="lv" [style.--lv-bg]="n.e.bg" [style.--lv-tx]="n.e.tx">{{ n.e.nombre }}</span>{{ n.t }}</li>
        }
      </ul>
      <p>En <b>avenida</b> (crecida) el peligro aumenta cuando el río sube; en <b>vaciante</b> (descenso), cuando baja.</p>
      <p class="muted">Portal de contingencia: canal alterno de difusión. La información es en tiempo casi real y está
        sujeta a revisión y validación.</p>
    </pc-acerca>`,
  styles: `
    .niv { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
    .niv li { display: grid; grid-template-columns: 96px 1fr; gap: 10px; align-items: start; }
    .niv .lv { justify-self: start; }
  `,
})
export class AcercaAvisos {
  protected readonly niveles = [
    { n: 2, e: NIVELES[2], t: 'Condición de alerta: el río supera el umbral amarillo. Conviene estar atento a su evolución.' },
    { n: 3, e: NIVELES[3], t: 'Condición de peligro: supera el umbral naranja. Pueden presentarse daños; seguir las indicaciones de las autoridades.' },
    { n: 4, e: NIVELES[4], t: 'Condición de peligro alto: supera el umbral rojo. Se esperan daños; extremar las precauciones.' },
  ];
}
