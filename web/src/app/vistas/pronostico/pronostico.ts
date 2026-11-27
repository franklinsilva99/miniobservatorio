import { Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { HidroService } from '../../core/hidro.service';
import { marcadorPronostico, sinNulos } from '../../core/marcadores';
import { SeriePronostico } from '../../core/modelo';
import { EtiquetaNivel } from '../../ui/etiquetas';
import { chart, lineasUmbral } from '../../ui/graficos';
import { HtmlPipe } from '../../ui/html.pipe';
import { Mapa } from '../../ui/mapa';
import { NIVELES, estilo, fmt, leerIso, titulo, unidad } from '../../ui/util';

/** Pronóstico hidrológico: estaciones con emisión vigente, mapa y serie observada + pronosticada por modelos. */
@Component({
  selector: 'pc-pronostico',
  imports: [Mapa, RouterLink, EtiquetaNivel, HtmlPipe],
  templateUrl: './pronostico.html',
  styleUrl: './pronostico.scss',
})
export class Pronostico {
  /** ?estacion=<código> */
  readonly estacion = input<string>();

  protected readonly H = inject(HidroService);
  private readonly router = inject(Router);
  protected readonly f = { fmt, titulo, estilo, unidad, NIVELES, dia: (t: string) => leerIso(t).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }) };

  protected readonly sel = computed(() => this.H.pronosticos().find(p => p.stationCode === this.estacion()) ?? null);
  protected readonly sobreUmbral = computed(() => this.H.pronosticos().filter(p => p.level.code >= 2).length);
  protected readonly marcadores = computed(() => sinNulos(this.H.pronosticos().map(marcadorPronostico)));

  protected readonly serie = toSignal(toObservable(this.sel).pipe(
    switchMap(p => !p ? of(null) : this.H.datos.seriePronostico(p.stationCode).pipe(
      map(s => ({ s } as { s?: SeriePronostico; error?: boolean })), startWith({} as { s?: SeriePronostico; error?: boolean }),
      catchError(() => of({ error: true } as { s?: SeriePronostico; error?: boolean }))))), { initialValue: null });

  protected readonly grafico = computed(() => {
    const s = this.serie()?.s;
    if (!s?.points.length) return null;
    const pts = s.points, ultObs = pts.map(p => p.observed != null).lastIndexOf(true);
    /* La línea pronosticada arranca en el último observado para que se lea continua. */
    const media = pts.map((p, i) => i === ultObs && p.mean == null ? p.observed : p.mean);
    return chart({ ser: [{ v: pts.map(p => p.observed), c: '#2563eb', pts: true }, { v: media, c: '#0049b9', dash: true, pts: true }],
      band: pts.map(p => p.min != null && p.max != null ? [p.min, p.max] as [number, number] : null),
      thr: lineasUmbral(s.thresholds), corte: ultObs >= 0 ? ultObs : null,
      xl: pts.map((p, i) => [i, leerIso(p.date).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })] as [number, string]),
      w: 380, h: 250, aria: `Pronóstico de ${s.stationName}` });
  });
  protected readonly dias = computed(() => (this.serie()?.s?.points ?? []).filter(p => p.mean != null));

  elegir(codigo: string | null): void {
    this.router.navigate([], { queryParams: { estacion: codigo }, replaceUrl: true });
  }
}
