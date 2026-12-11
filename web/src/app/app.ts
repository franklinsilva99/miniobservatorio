import { NgTemplateOutlet } from '@angular/common';
import { Component, afterNextRender, inject, signal, computed } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { CONFIG } from './core/config';
import { HidroService } from './core/hidro.service';
import { DOMINIOS } from './core/productos';
import { TemaService } from './core/tema.service';
import { hm } from './ui/util';

/** Hora con segundos y fecha corta en hora de Lima, como el reloj del observatorio. */
const HORA = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
const FECHA = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet],
  templateUrl: './app.html',
})
export class App {
  protected readonly H = inject(HidroService);
  protected readonly tema = inject(TemaService);
  protected readonly CONFIG = CONFIG;
  protected readonly reloj = signal<{ h: string; f: string } | null>(null);
  protected readonly menu = signal(false);
  protected readonly anio = new Date().getFullYear();
  protected readonly hm = hm;
  private readonly router = inject(Router);
  protected readonly url = toSignal(this.router.events.pipe(
    filter(e => e instanceof NavigationEnd), map(e => (e as NavigationEnd).urlAfterRedirects)), { initialValue: '' });
  /** Un menú por dominio con los productos que ya publica su sistema; sin productos, el menú no aparece. */
  protected readonly menus = computed(() => DOMINIOS.map(d => ({ ...d, productos: this.H.disponibles().filter(p => p.dominio === d.clave) }))
    .filter(d => d.productos.length));
  /** En las páginas de productos el mapa ocupa la pantalla, como en el observatorio: los accesos directos quedan en el inicio. */
  protected readonly conAccesos = computed(() => !DOMINIOS.some(d => this.url().startsWith(d.prefijo)));

  constructor() {
    afterNextRender(() => {
      this.tema.iniciar();
      this.H.datos.iniciar();
      const tic = () => { const d = new Date(); this.reloj.set({ h: HORA.format(d), f: FECHA.format(d) }); };
      tic();
      setInterval(tic, 1000);
    });
  }
}
