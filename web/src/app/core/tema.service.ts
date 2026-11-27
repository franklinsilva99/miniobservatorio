import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

export type ModoTema = 'light' | 'dark' | 'system';

/** Tema claro, oscuro o automático (sigue al dispositivo), como el selector del observatorio. */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly doc = inject(DOCUMENT);
  readonly modo = signal<ModoTema>('system');
  readonly oscuro = signal(false);
  private media?: MediaQueryList;

  iniciar(): void {
    this.media = matchMedia('(prefers-color-scheme: dark)');
    this.media.addEventListener('change', () => this.leer());
    const elegido = this.doc.documentElement.dataset['theme'];
    this.modo.set(elegido === 'light' || elegido === 'dark' ? elegido : 'system');
    this.leer();
  }

  elegir(modo: ModoTema): void {
    const raiz = this.doc.documentElement;
    if (modo === 'system') delete raiz.dataset['theme'];
    else raiz.dataset['theme'] = modo;
    try {
      if (modo === 'system') localStorage.removeItem('pc-theme');
      else localStorage.setItem('pc-theme', modo);
    } catch { /* sin almacenamiento */ }
    this.modo.set(modo);
    this.leer();
  }

  private leer(): void {
    const m = this.modo();
    this.oscuro.set(m === 'system' ? !!this.media?.matches : m === 'dark');
  }
}
