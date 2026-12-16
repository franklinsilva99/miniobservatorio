import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { HidroService } from '../../core/hidro.service';
import { marcadorAviso, marcadorEstacion, marcadorMeteo, marcadorPronostico, sinNulos, valorPrincipal } from '../../core/marcadores';
import { AvisoMeteoDetalle, PoligonosAviso, iconoMeteo } from '../../core/modelo-meteo';
import { degradadoTemp, grados } from '../../ui/temperatura';
import { gauge } from '../../ui/graficos';
import { EtiquetaNivel } from '../../ui/etiquetas';
import { HtmlPipe } from '../../ui/html.pipe';
import { FichaZona } from '../../ui/ficha-zona';
import { TiempoEn } from './tiempo-en';
import { UbicacionService } from '../../core/ubicacion.service';
import { Mapa } from '../../ui/mapa';
import { NIVELES, corta, estilo, fmt, hm, leerFecha, momento, relativo, titulo } from '../../ui/util';

type Capa = 'estaciones' | 'avisos' | 'pronostico' | 'tiempo' | 'avisosMeteo';

/** Inicio con la composición del observatorio, llenado con los productos de hidrología y meteorología que se publican. */
@Component({
  selector: 'pc-inicio',
  imports: [Mapa, RouterLink, EtiquetaNivel, HtmlPipe, FichaZona, TiempoEn],
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
})
export class Inicio {
  protected readonly H = inject(HidroService);
  private readonly router = inject(Router);
  private readonly u = inject(UbicacionService);
  protected readonly f = { fmt, hm, corta, titulo, momento, relativo, estilo, valorPrincipal, NIVELES };
  protected readonly capas = signal<Record<Capa, boolean>>({ estaciones: false, avisos: false, pronostico: false, tiempo: true, avisosMeteo: true });
  protected readonly escala = degradadoTemp();
  protected readonly m = { iconoMeteo, grados };

  /* ---------- meteorología: aviso más grave (carrusel), sus polígonos del día y pronóstico 3 días ---------- */
  protected readonly iAvisoMeteo = signal(0);
  protected readonly avisoMeteo = computed(() => {
    const l = this.H.avisosMeteoActivos();
    return l.length ? l[this.iAvisoMeteo() % l.length] : null;
  });
  protected readonly detalleMeteo = toSignal(toObservable(this.avisoMeteo).pipe(
    switchMap(a => a ? this.H.datos.detalleAvisoMeteo(a.id).pipe(catchError(() => of(null))) : of(null))), { initialValue: null as AvisoMeteoDetalle | null });
  /** Jornada en curso del aviso (o la primera que no terminó). */
  protected readonly jornada = computed(() => {
    const ms = this.detalleMeteo()?.weatherWarning.maps ?? [];
    return ms.find(m => !m.finished && !m.cancelled) ?? ms.at(-1) ?? null;
  });
  protected readonly peligroMeteo = computed(() => this.detalleMeteo()?.legends.find(l => l.code === this.avisoMeteo()?.level.code)?.advice ?? null);
  protected readonly gaugeMeteo = computed(() => gauge(this.avisoMeteo()?.level.code ?? 2));
  protected readonly poligonos = toSignal(toObservable(computed(() => this.capas().avisosMeteo ? this.jornada() : null)).pipe(
    switchMap(m => m ? this.H.datos.poligonosMeteo(m.downloads.geojson).pipe(catchError(() => of(null))) : of(null))),
  { initialValue: null as PoligonosAviso | null });

  protected readonly zonas = computed(() => [...(this.H.datos.pronosticosMeteo.datos() ?? [])].sort((a, b) => a.v_nom_zona.localeCompare(b.v_nom_zona)));
  /** Zona del recuadro «Pronóstico 3 días»: el mismo lugar de «Tiempo en…» (elegirla en uno cambia el otro). */
  protected readonly zona = computed(() => {
    const zs = this.zonas(), c = this.u.lugar()?.codigo;
    return zs.find(z => z.c_cod_zona === c) ?? zs.find(z => /^LIMA/.test(z.v_nom_zona)) ?? zs[0] ?? null;
  });
  /** Zona tocada en el mapa: se abre su tarjeta flotante, como en el observatorio. */
  protected readonly zonaMapa = signal<string | null>(null);
  protected readonly fichaMapa = computed(() => this.zonas().find(z => z.c_cod_zona === this.zonaMapa()) ?? null);
  protected readonly hoyMeteo = computed(() => this.zonas()[0]?.pronostico[0]?.d_fec_diapron ?? null);

  protected readonly aviso = computed(() => this.H.avisos()[0] ?? null);
  protected readonly fechasAviso = computed(() => {
    const a = this.aviso();
    const i = leerFecha(a?.startDate), fin = leerFecha(a?.endDate);
    return i && fin ? `${i.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })} → ${fin.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })}` : '';
  });

  protected readonly marcadores = computed(() => {
    const c = this.capas();
    return sinNulos([
      ...(c.estaciones ? this.H.estaciones().map(marcadorEstacion) : []),
      ...(c.pronostico ? this.H.pronosticos().map(marcadorPronostico) : []),
      ...(c.tiempo ? this.zonas().map(z => marcadorMeteo(z, this.hoyMeteo())) : []),
      ...(c.avisos ? this.H.avisos().map(marcadorAviso) : []),
    ]);
  });

  /** «Hoy», «Mañana», «Sáb» y «11 dic.»: por la fecha real (la ronda de la tarde ya empieza en mañana). */
  protected diaZona(d: string, _i: number): { t: string; f: string } {
    const x = new Date(`${d}T12:00:00-05:00`), tz = { timeZone: 'America/Lima' } as const;
    const hoy = new Date().toLocaleDateString('en-CA', tz);
    const manana = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', tz);
    const corto = x.toLocaleDateString('es-PE', { ...tz, weekday: 'short' }).replace('.', '');
    return { t: d === hoy ? 'Hoy' : d === manana ? 'Mañana' : corto.charAt(0).toUpperCase() + corto.slice(1), f: x.toLocaleDateString('es-PE', { ...tz, day: 'numeric', month: 'short' }).replace('.', '') };
  }

  moverAvisoMeteo(paso: number): void {
    const n = this.H.avisosMeteoActivos().length;
    if (n) this.iAvisoMeteo.update(i => (i + paso + n) % n);
  }

  elegirZona(codigo: string): void { this.u.elegir(codigo); }

  alternar(c: Capa): void {
    this.capas.update(x => ({ ...x, [c]: !x[c] }));
  }

  abrir(id: string): void {
    const [tipo, valor] = [id.slice(0, 1), id.slice(2)];
    if (tipo === 'e') this.router.navigate(['/hidrologia/monitoreo'], { queryParams: { estacion: valor } });
    if (tipo === 'a') this.router.navigate(['/hidrologia/avisos'], { queryParams: { aviso: valor } });
    if (tipo === 'p') this.router.navigate(['/hidrologia/pronostico'], { queryParams: { estacion: valor } });
    if (tipo === 'z') this.zonaMapa.set(valor);
  }
}
