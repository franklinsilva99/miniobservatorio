import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { HidroService } from '../../core/hidro.service';
import { marcadorAviso, marcadorEstacion, marcadorPronostico, sinNulos, valorPrincipal } from '../../core/marcadores';
import { gauge } from '../../ui/graficos';
import { EtiquetaNivel, EtiquetaTendencia } from '../../ui/etiquetas';
import { HtmlPipe } from '../../ui/html.pipe';
import { Mapa } from '../../ui/mapa';
import { NIVELES, corta, estilo, fmt, hm, leerFecha, momento, relativo, titulo } from '../../ui/util';

type Capa = 'estaciones' | 'avisos' | 'pronostico';

/** Inicio con la composición del observatorio, llenado con los productos de hidrología que se publican. */
@Component({
  selector: 'pc-inicio',
  imports: [Mapa, RouterLink, EtiquetaNivel, EtiquetaTendencia, HtmlPipe],
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
})
export class Inicio {
  protected readonly H = inject(HidroService);
  private readonly router = inject(Router);
  protected readonly f = { fmt, hm, corta, titulo, momento, relativo, estilo, valorPrincipal, NIVELES };
  protected readonly capas = signal<Record<Capa, boolean>>({ estaciones: true, avisos: true, pronostico: false });

  protected readonly aviso = computed(() => this.H.avisos()[0] ?? null);
  protected readonly detalle = toSignal(toObservable(this.aviso).pipe(
    switchMap(a => a ? this.H.datos.detalleAviso(a.id).pipe(catchError(() => of(null))) : of(null))), { initialValue: null });
  protected readonly gauge = computed(() => gauge(this.aviso()?.level.code ?? 2));
  protected readonly fechasAviso = computed(() => {
    const a = this.aviso();
    const i = leerFecha(a?.startDate), fin = leerFecha(a?.endDate);
    return i && fin ? `${i.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })} → ${fin.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })}` : '';
  });

  protected readonly mayoresCaudales = computed(() => this.H.estaciones().filter(e => e.reading?.flow != null)
    .sort((a, b) => b.reading!.flow! - a.reading!.flow!).slice(0, 5));
  protected readonly mayoresAnomalias = computed(() => this.H.estaciones().filter(e => e.reading?.anomaly != null)
    .sort((a, b) => b.reading!.anomaly! - a.reading!.anomaly!).slice(0, 5));

  protected readonly marcadores = computed(() => {
    const c = this.capas();
    return sinNulos([
      ...(c.estaciones ? this.H.estaciones().map(marcadorEstacion) : []),
      ...(c.pronostico ? this.H.pronosticos().map(marcadorPronostico) : []),
      ...(c.avisos ? this.H.avisos().map(marcadorAviso) : []),
    ]);
  });

  alternar(c: Capa): void {
    this.capas.update(x => ({ ...x, [c]: !x[c] }));
  }

  abrir(id: string): void {
    const [tipo, valor] = [id.slice(0, 1), id.slice(2)];
    if (tipo === 'e') this.router.navigate(['/hidrologia/monitoreo'], { queryParams: { estacion: valor } });
    if (tipo === 'a') this.router.navigate(['/hidrologia/avisos'], { queryParams: { aviso: valor } });
    if (tipo === 'p') this.router.navigate(['/hidrologia/pronostico'], { queryParams: { estacion: valor } });
  }
}
