import { afterNextRender, Component, DestroyRef, effect, ElementRef, inject, input, output, viewChild } from '@angular/core';
import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource, Map as MapaGl, Marker } from 'maplibre-gl';

import { TemaService } from '../core/tema.service';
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
  readonly elegir = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly lienzo = viewChild.required<ElementRef<HTMLDivElement>>('lienzo');
  private readonly tema = inject(TemaService);
  private mapa?: MapaGl;
  private gl?: typeof import('maplibre-gl');
  private base = false;
  private deps?: FeatureCollection;
  private puestos: Marker[] = [];
  /** La persona ya movió el mapa: no se vuelve a encuadrar solo. */
  private tocado = false;

  constructor() {
    afterNextRender(() => this.crear());
    inject(DestroyRef).onDestroy(() => this.mapa?.remove());
    effect(() => this.pintar(this.marcadores(), this.seleccion(), this.valores()));
    effect(() => this.resaltar(this.departamentos()));
    effect(() => this.dibujarPoligonos(this.poligonos()));
    effect(() => this.enfocar(this.seleccion()));
    effect(() => { if (this.encuadre() && !this.tocado) this.encuadrar(); });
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
      bounds: this.encuadre() ?? PERU,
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
    mapa.on('zoomend', () => this.centrosPoblados());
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
  peru(): void { this.mapa?.fitBounds(PERU, { padding: 20 }); }
  private encuadrar(): void { this.mapa?.fitBounds(this.encuadre() ?? PERU, { padding: 40, maxZoom: 11 }); }

  pantallaCompleta(): void {
    const el = this.host.nativeElement;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.().then(() => this.mapa?.resize());
  }

  /** Marcadores HTML; el elegido va encima y con su nombre, como en el observatorio. */
  private pintar(ms: Marcador[], sel: string | null, valores: boolean): void {
    if (!this.mapa || !this.gl) return;
    this.puestos.forEach(m => m.remove());
    const orden = [...ms].sort((a, b) => (a.id === sel ? 1 : 0) - (b.id === sel ? 1 : 0));
    this.puestos = orden.map(m => new this.gl!.Marker({ element: this.elemento(m, m.id === sel, valores) })
      .setLngLat([m.lon, m.lat]).addTo(this.mapa!));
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
