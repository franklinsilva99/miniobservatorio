import { Component, ElementRef, viewChild } from '@angular/core';
import { NIVELES } from './util';

/** Enlace «Acerca de los avisos» y ventana con la explicación de los niveles, como en el observatorio. */
@Component({
  selector: 'pc-acerca-avisos',
  template: `
    <button type="button" class="acerca" (click)="abrir()">Acerca de los avisos</button>
    <dialog #dlg class="dlg" aria-labelledby="acerca-t" (click)="fuera($event)">
      <div class="dlg-h"><h2 id="acerca-t">Acerca de los avisos hidrológicos</h2>
        <button type="button" class="cerrar" (click)="dlg.close()" aria-label="Cerrar"><i class="bx bx-x"></i></button></div>
      <div class="dlg-b">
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
      </div>
    </dialog>`,
  styles: `
    .acerca { margin-left: 8px; vertical-align: 1px; letter-spacing: normal; text-transform: none; border: 0; background: none; padding: 0; color: var(--nav-ink); cursor: pointer; font: 600 12.5px/1.2 var(--font); text-decoration: underline; text-underline-offset: 2px; }
    .dlg { text-transform: none; letter-spacing: normal; font: 400 13px/1.55 var(--font); text-align: left;
      width: min(560px, calc(100vw - 32px)); border: 1px solid var(--line); border-radius: 8px; padding: 0; background: var(--surface); color: var(--ink); }
    .dlg::backdrop { background: rgb(15 23 42 / .45); }
    .dlg-h { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--line); }
    .dlg-h h2 { margin: 0; font: 800 14px/1.3 var(--font); letter-spacing: .05em; text-transform: uppercase; }
    .dlg-b { padding: 14px 16px; display: grid; gap: 10px; font-size: 13px; line-height: 1.55; }
    .dlg-b p { margin: 0; }
    .niv { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
    .niv li { display: grid; grid-template-columns: 96px 1fr; gap: 10px; align-items: start; }
    .niv .lv { justify-self: start; }
  `,
})
export class AcercaAvisos {
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  protected readonly niveles = [
    { n: 2, e: NIVELES[2], t: 'Condición de alerta: el río supera el umbral amarillo. Conviene estar atento a su evolución.' },
    { n: 3, e: NIVELES[3], t: 'Condición de peligro: supera el umbral naranja. Pueden presentarse daños; seguir las indicaciones de las autoridades.' },
    { n: 4, e: NIVELES[4], t: 'Condición de peligro alto: supera el umbral rojo. Se esperan daños; extremar las precauciones.' },
  ];

  abrir(): void {
    this.dlg().nativeElement.showModal();
  }

  /** Clic en el fondo oscuro: cierra. */
  fuera(e: MouseEvent): void {
    if (e.target === this.dlg().nativeElement) this.dlg().nativeElement.close();
  }
}
