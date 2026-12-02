import { Component, ElementRef, input, viewChild } from '@angular/core';

/** Enlace «Acerca de …» de la cabecera y ventana con la explicación, como en el observatorio. El texto va como contenido. */
@Component({
  selector: 'pc-acerca',
  template: `
    <button type="button" class="acerca" (click)="dlg.showModal()">{{ enlace() }}</button>
    <dialog #dlg class="dlg" [attr.aria-label]="titulo()" (click)="fuera($event)">
      <div class="dlg-h"><h2>{{ titulo() }}</h2>
        <button type="button" class="cerrar" (click)="dlg.close()" aria-label="Cerrar"><i class="bx bx-x"></i></button></div>
      <div class="dlg-b"><ng-content /></div>
    </dialog>`,
  styles: `
    .acerca { margin-left: 8px; vertical-align: 1px; letter-spacing: normal; text-transform: none; border: 0; background: none; padding: 0; color: var(--nav-ink); cursor: pointer; font: 600 12.5px/1.2 var(--font); text-decoration: underline; text-underline-offset: 2px; }
    /* Celular: en su propia línea, alineado con el título (sin la sangría que deja al pasar de renglón). */
    @media (max-width: 760px) { .acerca { display: block; margin: 4px 0 0; } }
    .dlg { text-transform: none; letter-spacing: normal; font: 400 13px/1.55 var(--font); text-align: left;
      width: min(560px, calc(100vw - 32px)); border: 1px solid var(--line); border-radius: 8px; padding: 0; background: var(--surface); color: var(--ink); }
    .dlg::backdrop { background: rgb(15 23 42 / .45); }
    .dlg-h { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--line); }
    .dlg-h h2 { margin: 0; font: 800 14px/1.3 var(--font); letter-spacing: .05em; text-transform: uppercase; }
    .dlg-b { padding: 14px 16px; display: grid; gap: 10px; font-size: 13px; line-height: 1.55; }
    .dlg-b ::ng-deep p { margin: 0; }
  `,
})
export class Acerca {
  readonly enlace = input.required<string>();
  readonly titulo = input.required<string>();
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  /** Clic en el fondo oscuro: cierra. */
  fuera(e: MouseEvent): void {
    if (e.target === this.dlg().nativeElement) this.dlg().nativeElement.close();
  }
}
