import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

/** Inserta el SVG/HTML generado por ui/graficos.ts e ui/util.ts (textos ya escapados con esc()). */
@Pipe({ name: 'html' })
export class HtmlPipe implements PipeTransform {
  private readonly s = inject(DomSanitizer);
  transform(v: string): SafeHtml {
    return this.s.bypassSecurityTrustHtml(v);
  }
}
