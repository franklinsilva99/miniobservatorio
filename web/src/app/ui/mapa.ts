import { afterNextRender, Component, DestroyRef, effect, ElementRef, inject, input, output, viewChild } from '@angular/core';
import type { FeatureCollection, Position } from 'geojson';
import type { GeoJSONSource, Map as MapaGl, Marker } from 'maplibre-gl';

import { TemaService } from '../core/tema.service';
import { Punto, UbicacionService } from '../core/ubicacion.service';
import { cargarMapa, colorPorDepartamento, estiloMapa, LIMITES, PERU } from './mapa-estilo';
import { agregarCentrosPoblados, IMAGEN_CAJA, imagenCaja } from './mapa-textos';
import { norm } from './util';

/** Marcador: punto de monitoreo (círculo), aviso (antena, como el observatorio), pronóstico (cuadrado) o centro poblado (casa). */
export interface Marcador {
  id: string;
  lat: number;
  lon: number;
  forma: 'punto' | 'aviso' | 'pronostico' | 'centro' | 'meteo';
  fondo: string;
  titulo: string;
  valor?: string;
  apagado?: boolean;
  /** Pronóstico meteorológico: ícono del tiempo, nombre siempre visible y fichas de temperatura (mínima y máxima). */
  icono?: string;
  nombre?: string;
  fichas?: { t: string; fondo: string; tinta: string }[];
}

/**
 * Mapa con MapLibre: mapa base del Perú servido por el portal, límites departamentales y marcadores HTML.
 * Se crea solo en el navegador (las páginas se generan de antemano) y carga la librería bajo demanda.
 */
@Component({
  selector: 'pc-mapa',
  templateUrl: './mapa.html',
  styleUrl: './mapa.scss',
})
export class Mapa {
  readonly marcadores = input<Marcador[]>([]);
  /** Color por departamento (clave normalizada con norm()), p. ej. el del aviso elegido. */
  readonly departamentos = input<Record<string, string>>({});
  readonly seleccion = input<string | null>(null);
  readonly valores = input(false);
  readonly etiqueta = input('Mapa del Perú');
  /** Encuadre inicial [oeste, sur, este, norte] en lugar de todo el Perú (p. ej. la estación y sus centros poblados). */
  readonly encuadre = input<[number, number, number, number] | null>(null);
  /** Polígonos de un aviso meteorológico; cada entidad con su nivel `n` (1 a 4), coloreada como el observatorio. */
  readonly poligonos = input<FeatureCollection | null>(null);
  /** Abre acercado al departamento de la persona (su ubicación o la estación elegida en «Tiempo en…»). */
  readonly local = input(false);
  /** Muestra el botón «Mi ubicación» (si el navegador puede responder: HTTPS o localhost). */
  readonly ubicable = input(false);
  /** Junta los marcadores cercanos en un círculo con «+» (como el monitoreo en tiempo real del observatorio); al tocarlo se acerca. */
  readonly agrupar = input(false);
  /** Lleva el mapa a este rectángulo [oeste, sur, este, norte] cada vez que cambia (p. ej. «Ir a un departamento»). */
  readonly ir = input<[number, number, number, number] | null>(null);
  /** Encuadra los polígonos del aviso como el observatorio: su zona, o todo el Perú si cubren casi todo el país. */
  readonly enfocarPoligonos = input(false);
  /** Margen (px) al encuadrar los polígonos, para no quedar bajo las tarjetas que flotan sobre el mapa. */
  readonly margenPoligonos = input({ top: 120, right: 60, bottom: 70, left: 40 });
  readonly elegir = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly lienzo = viewChild.required<ElementRef<HTMLDivElement>>('lienzo');
  private readonly tema = inject(TemaService);
  protected readonly ubicacion = inject(UbicacionService);
  /** Último foco aplicado: si cambia porque la persona eligió otro lugar, el mapa va ahí aunque lo haya movido. */
  private focoPrevio: Punto | null = null;
  private pedidoPrevio = 0;
  private mapa?: MapaGl;
  private gl?: typeof import('maplibre-gl');
  private base = false;
  private deps?: FeatureCollection;
  private puestos: Marker[] = [];
  /** La persona ya movió el mapa: no se vuelve a encuadrar solo. */
  private tocado = false;
  /** Rectángulo de los polígonos dibujados (enfocarPoligonos), para volver a encuadrarlo al cambiar el tamaño. */
  private cajaPoligonos: [number, number, number, number] | null = null;
  private poligonosEnfocados: FeatureCollection | null = null;

  constructor() {
    afterNextRender(() => this.crear());
    inject(DestroyRef).onDestroy(() => this.mapa?.remove());
    effect(() => this.pintar(this.marcadores(), this.seleccion(), this.valores()));
    effect(() => this.resaltar(this.departamentos()));
    effect(() => this.dibujarPoligonos(this.poligonos()));
    effect(() => this.enfocar(this.seleccion()));
    effect(() => { if (this.encuadre() && !this.tocado) this.encuadrar(); });
    effect(() => this.seguirFoco(this.foco(), this.ubicacion.pedido()));
    effect(() => {
      const caja = this.ir();
      if (!caja || !this.mapa) return;
      this.tocado = true;
      this.mapa.fitBounds(caja, { padding: 40, maxZoom: 11, duration: 900 });
    });
    effect(() => {
      const oscuro = this.tema.oscuro();
      if (this.mapa && this.deps) this.mapa.setStyle(estiloMapa(oscuro, this.base, this.deps));
    });
  }

  private async crear(): Promise<void> {
    const { gl, base, deps } = await cargarMapa();
    this.gl = gl;
    this.base = base;
    this.deps = deps;
    const mapa = new gl.Map({
      container: this.lienzo().nativeElement,
      style: estiloMapa(this.tema.oscuro(), base, deps),
      bounds: this.objetivo(),
      fitBoundsOptions: { padding: 20 },
      maxBounds: LIMITES,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      renderWorldCopies: false,
    });
    mapa.touchZoomRotate.disableRotation();
    /* En pantalla angosta los créditos empiezan recogidos (ícono «i») para no tapar la leyenda. */
    mapa.once('load', () => {
      const lienzo = this.lienzo().nativeElement;
      if (lienzo.clientWidth < 640) lienzo.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
    });
    mapa.on('style.load', () => {
      this.resaltar(this.departamentos());
      this.dibujarPoligonos(this.poligonos());
      this.centrosPoblados();
    });
    mapa.on('zoomend', () => {
      this.centrosPoblados();
      if (this.agrupar()) this.pintar(this.marcadores(), this.seleccion(), this.valores());
    });
    mapa.on('styleimagemissing', e => {
      if (e.id !== IMAGEN_CAJA || mapa.hasImage(IMAGEN_CAJA)) return;
      const { imagen, opciones } = imagenCaja(this.tema.oscuro());
      mapa.addImage(IMAGEN_CAJA, imagen, opciones);
    });
    /* Hasta que la persona mueva el mapa o elija algo, el Perú se mantiene completo aunque cambie el tamaño. */
    mapa.on('movestart', e => { if ((e as { originalEvent?: Event }).originalEvent) this.tocado = true; });
    this.mapa = mapa;
    /* El contenedor cambia de tamaño con el panel de detalle o la pantalla completa, no solo con la ventana. */
    const vigia = new ResizeObserver(() => {
      mapa.resize();
      if (!this.tocado && !this.seleccion()) this.encuadrar();
    });
    vigia.observe(this.lienzo().nativeElement);
    mapa.once('remove', () => vigia.disconnect());
    this.pintar(this.marcadores(), this.seleccion(), this.valores());
    this.enfocar(this.seleccion());
  }

  private centrosPoblados(): void {
    if (this.mapa) agregarCentrosPoblados(this.mapa, this.tema.oscuro());
  }

  acercar(): void { this.mapa?.zoomIn(); }
  alejar(): void { this.mapa?.zoomOut(); }
  peru(): void { this.tocado = true; this.mapa?.fitBounds(PERU, { padding: 20 }); }
  private encuadrar(): void {
    const aviso = !this.encuadre() && this.cajaPoligonos;
    this.mapa?.fitBounds(this.objetivo(), { padding: aviso ? this.margenPoligonos() : 40, maxZoom: aviso ? 9 : 11 });
  }

  /** Encuadre pedido por la página; si no, el departamento de la persona; si no, el Perú. */
  private foco(): Punto | null { return this.local() ? this.ubicacion.foco() : null; }

  private objetivo(): [number, number, number, number] {
    const f = this.foco();
    return this.encuadre() ?? this.cajaPoligonos ?? (f ? this.cajaDepartamento(f) : null) ?? PERU;
  }

  private seguirFoco(f: Punto | null, pedido: number): void {
    const cambio = !!f && ((!!this.focoPrevio && (f.lat !== this.focoPrevio.lat || f.lon !== this.focoPrevio.lon)) || pedido !== this.pedidoPrevio);
    if (f) this.focoPrevio = f;
    this.pedidoPrevio = pedido;
    if (!this.mapa || !f || this.encuadre() || this.seleccion()) return;
    if (this.tocado && !cambio) return;
    this.mapa.fitBounds(this.objetivo(), { padding: 40, maxZoom: 11, duration: 900 });
  }

  /** Rectángulo del departamento que contiene el punto (fuera de todos, unos 150 km alrededor del punto). */
  private cajaDepartamento(p: Punto): [number, number, number, number] | null {
    if (!this.deps) return null;
    for (const f of this.deps.features) {
      const g = f.geometry;
      const poligonos: Position[][][] = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      if (!poligonos.some(anillos => dentro(anillos, p))) continue;
      let o = 180, s = 90, e = -180, n = -90;
      for (const anillos of poligonos) for (const [x, y] of anillos[0]) { o = Math.min(o, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
      return [o, s, e, n];
    }
    return [p.lon - 1.4, p.lat - 1.4, p.lon + 1.4, p.lat + 1.4];
  }

  pantallaCompleta(): void {
    const el = this.host.nativeElement;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.().then(() => this.mapa?.resize());
  }

  /** Marcadores HTML; el elegido va encima y con su nombre, como en el observatorio. */
  private pintar(ms: Marcador[], sel: string | null, valores: boolean): void {
    if (!this.mapa || !this.gl) return;
    this.puestos.forEach(m => m.remove());
    const { sueltos, grupos } = this.agrupar() ? this.grupos(ms, sel) : { sueltos: ms, grupos: [] };
    const orden = [...sueltos].sort((a, b) => (a.id === sel ? 1 : 0) - (b.id === sel ? 1 : 0));
    this.puestos = [
      ...grupos.map(g => new this.gl!.Marker({ element: this.elementoGrupo(g) }).setLngLat([g.lon, g.lat]).addTo(this.mapa!)),
      ...orden.map(m => new this.gl!.Marker({ element: this.elemento(m, m.id === sel, valores) }).setLngLat([m.lon, m.lat]).addTo(this.mapa!)),
    ];
  }

  /**
   * Agrupa por celdas de unos 70 px del mapa en el zoom actual (no cambian al desplazarse, solo al acercar).
   * Desde el zoom 9 todo va suelto; el elegido nunca se agrupa.
   */
  private grupos(ms: Marcador[], sel: string | null): { sueltos: Marcador[]; grupos: Grupo[] } {
    const z = this.mapa!.getZoom();
    if (z >= 9) return { sueltos: ms, grupos: [] };
    const escala = 512 * 2 ** z, celda = 70, celdas = new Map<string, Marcador[]>();
    for (const m of ms) {
      if (m.id === sel) continue;
      const x = (m.lon + 180) / 360 * escala;
      const s = Math.sin(m.lat * Math.PI / 180), y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * escala;
      const k = `${Math.floor(x / celda)}:${Math.floor(y / celda)}`;
      celdas.set(k, [...(celdas.get(k) ?? []), m]);
    }
    const sueltos = ms.filter(m => m.id === sel), grupos: Grupo[] = [];
    for (const l of celdas.values()) {
      if (l.length === 1) { sueltos.push(l[0]); continue; }
      grupos.push({ n: l.length, lat: l.reduce((a, m) => a + m.lat, 0) / l.length, lon: l.reduce((a, m) => a + m.lon, 0) / l.length,
        caja: [Math.min(...l.map(m => m.lon)), Math.min(...l.map(m => m.lat)), Math.max(...l.map(m => m.lon)), Math.max(...l.map(m => m.lat))] });
    }
    return { sueltos, grupos };
  }

  private elementoGrupo(g: Grupo): HTMLElement {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'mk-grupo';
    const lado = Math.round(28 + Math.min(20, Math.log2(g.n) * 4));
    el.style.width = el.style.height = `${lado}px`;
    el.title = el.ariaLabel = `${g.n} estaciones: acercar`;
    el.innerHTML = '<i class="bx bx-plus" aria-hidden="true"></i>';
    el.addEventListener('click', e => {
      e.stopPropagation();
      this.tocado = true;
      const [o, s, este, n] = g.caja, z = this.mapa!.getZoom();
      if (este - o < 1e-3 && n - s < 1e-3) this.mapa!.easeTo({ center: [g.lon, g.lat], zoom: z + 2 });
      else this.mapa!.fitBounds(g.caja, { padding: 80, maxZoom: Math.max(z + 2, 9) });
    });
    return el;
  }

  private elemento(m: Marcador, elegido: boolean, valores: boolean): HTMLElement {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `mk mk-${m.forma}${elegido ? ' sel' : ''}${m.apagado ? ' apagado' : ''}`;
    el.style.setProperty('--c', m.fondo);
    el.title = m.titulo;
    el.setAttribute('aria-label', m.titulo);
    if (m.forma === 'meteo') return this.elementoMeteo(el, m);
    el.innerHTML = m.forma === 'aviso' ? '<i class="bx bx-broadcast" aria-hidden="true"></i>'
      : m.forma === 'centro' ? '<i class="bx bxs-home" aria-hidden="true"></i>' : '';
    const texto = elegido ? m.titulo.split(' · ')[0] : valores || m.forma === 'centro' ? m.valor : null;
    if (texto) {
      const t = document.createElement('span');
      t.className = elegido ? 'mk-nombre' : 'mk-valor';
      t.textContent = texto;
      el.appendChild(t);
    }
    el.addEventListener('click', e => { e.stopPropagation(); this.elegir.emit(m.id); });
    return el;
  }

  /** Como el observatorio: punto, ícono del tiempo arriba, nombre a la derecha y fichas de mínima y máxima debajo. */
  private elementoMeteo(el: HTMLElement, m: Marcador): HTMLElement {
    if (m.icono) {
      const img = document.createElement('img');
      img.src = m.icono;
      img.alt = '';
      img.className = 'mk-icono';
      img.loading = 'lazy';
      img.onerror = () => img.remove();
      el.appendChild(img);
    }
    if (m.nombre) {
      const n = document.createElement('span');
      n.className = 'mk-meteo-nombre';
      n.textContent = m.nombre;
      el.appendChild(n);
    }
    if (m.fichas?.length) {
      const f = document.createElement('span');
      f.className = 'mk-fichas';
      for (const x of m.fichas) {
        const c = document.createElement('b');
        c.textContent = x.t;
        c.style.background = x.fondo;
        c.style.color = x.tinta;
        f.appendChild(c);
      }
      el.appendChild(f);
    }
    el.addEventListener('click', e => { e.stopPropagation(); this.elegir.emit(m.id); });
    return el;
  }

  /** Lleva el mapa al marcador elegido sin alejarlo si ya estaba más cerca. */
  private enfocar(sel: string | null): void {
    const m = sel ? this.marcadores().find(x => x.id === sel) : null;
    if (!this.mapa || !m) return;
    this.mapa.flyTo({ center: [m.lon, m.lat], zoom: Math.max(this.mapa.getZoom(), 9), speed: 1.4 });
  }

  /** Bajo los límites departamentales, para que los contornos sigan a la vista; el nivel más alto queda encima. */
  private dibujarPoligonos(fc: FeatureCollection | null): void {
    const m = this.mapa;
    if (!m?.getLayer('dep-linea')) return;
    const datos = fc ?? { type: 'FeatureCollection', features: [] };
    if (this.enfocarPoligonos() && fc && fc !== this.poligonosEnfocados) {
      this.poligonosEnfocados = fc;
      this.cajaPoligonos = cajaAviso(fc);
      this.tocado = false;
      m.fitBounds(this.objetivo(), { padding: this.margenPoligonos(), maxZoom: 9, duration: 700 });
    }
    const fuente = m.getSource('aviso') as GeoJSONSource | undefined;
    if (fuente) { fuente.setData(datos); return; }
    m.addSource('aviso', { type: 'geojson', data: datos });
    const color = ['match', ['get', 'n'], 1, '#22c55e', 2, '#ffff00', 3, '#ffa500', 4, '#ff0000', '#94a3b8'] as never;
    m.addLayer({ id: 'aviso-relleno', type: 'fill', source: 'aviso', layout: { 'fill-sort-key': ['get', 'n'] },
      paint: { 'fill-color': color, 'fill-opacity': 0.6 } }, 'dep-linea');
    m.addLayer({ id: 'aviso-linea', type: 'line', source: 'aviso', paint: { 'line-color': '#7f1d1d', 'line-width': 0.6, 'line-opacity': 0.5 } }, 'dep-linea');
  }

  private resaltar(colores: Record<string, string>): void {
    if (!this.mapa?.getLayer('dep-relleno') || !this.deps) return;
    const porNombre = new Map<string, string>();
    for (const f of this.deps.features) {
      const n = String(f.properties?.['DEPARTAMEN'] ?? '');
      const c = colores[norm(n)];
      if (c) porNombre.set(n, c);
    }
    const color = colorPorDepartamento(porNombre);
    this.mapa.setPaintProperty('dep-relleno', 'fill-color', color);
    this.mapa.setPaintProperty('dep-resalte', 'line-color', color);
  }
}

/** Desde esta fracción del rectángulo del Perú, el aviso se ve con todo el país (como el observatorio). */
const CASI_TODO_EL_PERU = 0.5;

/** Rectángulo de los polígonos; si cubren casi todo el país, el del Perú. Sin geometría, null. */
function cajaAviso(fc: FeatureCollection): [number, number, number, number] | null {
  let o = 180, s = 90, e = -180, n = -90;
  const recorrer = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as number[];
      o = Math.min(o, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
    } else if (Array.isArray(c)) c.forEach(recorrer);
  };
  for (const f of fc.features) if (f.geometry && 'coordinates' in f.geometry) recorrer(f.geometry.coordinates);
  if (o > e) return null;
  const [po, ps, pe, pn] = PERU;
  return (e - o) * (n - s) >= CASI_TODO_EL_PERU * (pe - po) * (pn - ps) ? PERU : [o, s, e, n];
}

interface Grupo { n: number; lat: number; lon: number; caja: [number, number, number, number]; }

/** Punto en polígono (par-impar) con agujeros: el primer anillo es el borde, los demás son huecos. */
function dentro(anillos: Position[][], p: Punto): boolean {
  let adentro = false;
  for (const anillo of anillos) {
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
      if ((yi > p.lat) !== (yj > p.lat) && p.lon < (xj - xi) * (p.lat - yi) / (yj - yi) + xi) adentro = !adentro;
    }
  }
  return adentro;
}
