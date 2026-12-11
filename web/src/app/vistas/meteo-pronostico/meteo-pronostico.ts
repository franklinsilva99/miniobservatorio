import { Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { HidroService } from '../../core/hidro.service';
import { DepartamentoMeteo, PronosticoMeteo, iconoMeteo } from '../../core/modelo-meteo';
import { marcadorMeteo, sinNulos } from '../../core/marcadores';
import { Mapa } from '../../ui/mapa';
import { colorTemp, degradadoTemp, grados, posicion, tintaTemp } from '../../ui/temperatura';
import { leerIso, norm, titulo } from '../../ui/util';
import { evolucion, histograma } from './resumen-pronostico';

const TZ = { timeZone: 'America/Lima' } as const;
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** «2026-12-12» → «sáb., 12 dic.» */
const diaCorto = (d: string) => leerIso(d).toLocaleDateString('es-PE', { ...TZ, weekday: 'short', day: 'numeric', month: 'short' });
/** «2026-12-12» → «Sáb, 12 dic.» (encabezados, como el observatorio) */
const diaTitulo = (d: string) => mayuscula(diaCorto(d).replace(/\.,/, ','));

/**
 * Pronóstico meteorológico a nivel nacional, como el observatorio: resumen del día (evolución nacional y zonas por
 * máxima), zonas por departamento, mapa con ícono y fichas de mínima y máxima, y ficha flotante de la zona elegida.
 */
@Component({
  selector: 'pc-meteo-pronostico',
  imports: [Mapa, RouterLink],
  templateUrl: './meteo-pronostico.html',
  styleUrls: ['../pronostico/pronostico.scss', './meteo-pronostico.scss'],
})
export class MeteoPronostico {
  /** ?zona=<código de la localidad> */
  readonly zona = input<string>();

  protected readonly H = inject(HidroService);
  private readonly router = inject(Router);
  protected readonly f = { titulo, iconoMeteo, diaCorto, diaTitulo, colorTemp, tintaTemp, grados, posicion };
  protected readonly escala = degradadoTemp();
  protected readonly pestana = signal<'resumen' | 'zonas' | 'mapa'>('resumen');
  protected readonly busqueda = signal('');
  protected readonly departamento = signal('');
  private readonly diaElegido = signal<string | null>(null);

  private readonly catalogo = toSignal(this.H.datos.departamentosMeteo().pipe(catchError(() => of([] as DepartamentoMeteo[]))),
    { initialValue: [] as DepartamentoMeteo[] });
  protected readonly todas = computed(() => this.H.datos.pronosticosMeteo.datos() ?? []);
  protected readonly departamentos = computed(() => {
    const con = new Set(this.todas().map(p => p.v_cod_dep));
    return this.catalogo().filter(d => con.has(d.cod_dep)).sort((a, b) => a.nom_dep.localeCompare(b.nom_dep));
  });
  protected readonly nombreDep = (cod: string) => titulo(this.catalogo().find(d => d.cod_dep === cod)?.nom_dep ?? cod);

  protected readonly dias = computed(() => [...new Set(this.todas().flatMap(p => p.pronostico.map(d => d.d_fec_diapron)))].sort());
  protected readonly dia = computed(() => { const d = this.diaElegido(); return d && this.dias().includes(d) ? d : this.dias()[0] ?? null; });

  /** Zonas del departamento elegido (o todo el Perú) con su pronóstico del día elegido. */
  private readonly delDia = computed(() => {
    const dep = this.departamento(), d = this.dia();
    return this.todas().filter(p => !dep || p.v_cod_dep === dep)
      .map(p => ({ p, d: p.pronostico.find(x => x.d_fec_diapron === d) ?? null }));
  });
  protected readonly extremos = computed(() => {
    const mins = this.delDia().map(x => grados(x.d?.n_tem_min)).filter((v): v is number => v != null);
    const maxs = this.delDia().map(x => grados(x.d?.n_tem_max)).filter((v): v is number => v != null);
    return { min: mins.length ? Math.min(...mins) : null, max: maxs.length ? Math.max(...maxs) : null };
  });
  protected readonly lista = computed(() => {
    const q = norm(this.busqueda().trim());
    return this.delDia().filter(({ p }) => !q || norm(`${p.v_nom_zona} ${this.nombreDep(p.v_cod_dep)}`).includes(q))
      .sort((a, b) => this.nombreDep(a.p.v_cod_dep).localeCompare(this.nombreDep(b.p.v_cod_dep)) || a.p.v_nom_zona.localeCompare(b.p.v_nom_zona));
  });

  protected readonly evolucion = computed(() => evolucion(this.todas(), this.dias(), diaTitulo));
  protected readonly histograma = computed(() => histograma(this.delDia().map(x => grados(x.d?.n_tem_max))));

  protected readonly sel = computed(() => this.todas().find(p => p.c_cod_zona === this.zona()) ?? null);
  protected readonly ficha = computed(() => {
    const p = this.sel();
    return p ? ficha(p, this.dia()) : null;
  });

  protected readonly marcadores = computed(() => sinNulos(this.delDia().map(({ p }) => marcadorMeteo(p, this.dia()))));

  elegirDia(d: string): void {
    this.diaElegido.set(d);
  }

  elegir(codigo: string | null): void {
    this.router.navigate([], { queryParams: { zona: codigo }, replaceUrl: true });
  }
}

/** Ficha de la zona: día elegido, escala de su rango y próximos días con su barra dentro del rango de la zona. */
function ficha(p: PronosticoMeteo, dia: string | null) {
  const dias = p.pronostico.map(x => ({ x, min: grados(x.n_tem_min), max: grados(x.n_tem_max) }));
  const vals = dias.flatMap(x => [x.min, x.max]).filter((v): v is number => v != null);
  const bajo = vals.length ? Math.min(...vals) : 0, alto = vals.length ? Math.max(...vals) : 0;
  const hoy = dias.find(x => x.x.d_fec_diapron === dia) ?? dias[0] ?? null;
  return { p, hoy, dias, bajo, alto, escala: degradadoTemp(-20, 40), rango: degradadoTemp(bajo, alto) };
}
