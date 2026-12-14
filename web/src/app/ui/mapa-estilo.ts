/* Estilo del mapa: mapa base del Perú servido por el propio portal (public/mapa, OpenStreetMap vía Protomaps) y límites
   departamentales del INEI (public/geo). Sin teselas ni servicios externos: funciona aunque la sede no responda. */
import { type Flavor, layers, namedFlavor } from '@protomaps/basemaps';
import type { FeatureCollection } from 'geojson';
import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

import { capaNombresDepartamentos, puntosDepartamentos } from './mapa-textos';

/** Encuadre del Perú [oeste, sur, este, norte]. */
export const PERU: [number, number, number, number] = [-81.4, -18.4, -68.6, 0.1];
/** Desde esta fracción del rectángulo del Perú, el aviso se ve con todo el país (como el observatorio). */
const CASI_TODO_EL_PERU = 0.5;

/** Rectángulo de los polígonos; si cubren casi todo el país, el del Perú. Sin geometría, null. */
export function cajaAviso(fc: FeatureCollection): [number, number, number, number] | null {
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

/** Color de relleno de los polígonos de un aviso por su nivel (propiedad «n»), como en el mapa. */
export const COLOR_NIVEL_AVISO: Record<number, string> = { 1: '#22c55e', 2: '#ffff00', 3: '#ffa500', 4: '#ff0000' };

/** Hasta dónde se puede mover el mapa: el recorte de contexto (Sudamérica y el Pacífico). */
export const LIMITES: [[number, number], [number, number]] = [[-130, -50], [-20, 25]];
/** Detalle del Perú y alrededores (zoom 0–11) y contexto regional liviano (zoom 0–6) para pantallas anchas. */
export const ARCHIVO_BASE = 'mapa/peru.pmtiles';
export const ARCHIVO_CONTEXTO = 'mapa/contexto.pmtiles';
/** Elevación del Perú (Mapterhorn, zoom 0–9) para el sombreado del relieve. */
export const ARCHIVO_RELIEVE = 'mapa/relieve.pmtiles';
export const ARCHIVO_DEPARTAMENTOS = 'geo/departamentos.geojson';

const raiz = () => document.baseURI.replace(/[^/]*$/, '');
const ATRIBUCION = '<a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap</a> · Límites: INEI';

/**
 * Colores del mapa base. Protomaps es gris y pastel a propósito; aquí se acercan al observatorio: océano y ríos azul
 * claro, tierra crema y selva en verde suave y uniforme. En el tema oscuro solo se refuerzan los textos.
 */
function sabor(oscuro: boolean): Flavor {
  const f = namedFlavor(oscuro ? 'dark' : 'light');
  if (oscuro) {
    return { ...f, city_label: '#f1f5f9', city_label_halo: '#0b1220', subplace_label: '#cbd5e1', state_label: '#94a3b8',
      country_label: '#cbd5e1', ocean_label: '#7fb3d5' };
  }
  return {
    ...f,
    background: '#f8f5e9', earth: '#f8f5e9', water: '#8cccf2', boundaries: '#8f8577',
    park_a: '#d9eac6', park_b: '#c8e1b1', wood_a: '#d9eac6', wood_b: '#cbe3b5', scrub_a: '#e4eed2', scrub_b: '#dae8c4',
    landcover: { ...f.landcover, forest: '#d6e9c2', grassland: '#e2eecf', farmland: '#e8f0d6', scrub: '#ebf0d6',
      barren: '#f6f2e2', urban_area: '#efebe0', glacier: '#ffffff' },
    city_label: '#1f2937', city_label_halo: '#ffffff', subplace_label: '#374151', state_label: '#64748b',
    country_label: '#475569', ocean_label: '#2a6f9e',
  };
}

/** La cobertura (selva, cultivos, desierto) se mantiene a todo zoom en vez de desvanecerse desde el zoom 5. */
const sinDesvanecer = (l: LayerSpecification): LayerSpecification =>
  l.id.endsWith('landcover') && l.type === 'fill' ? { ...l, paint: { ...l.paint, 'fill-opacity': 1 } } : l;

/**
 * Textos del mapa base como el observatorio: islas en mayúsculas grises y espaciadas, y desde el zoom 7 los pueblos salen
 * de los centros poblados del INEI (mapa-textos.ts), así que las localidades del mapa base quedan para la vista general.
 */
function ajustarTextos(l: LayerSpecification, oscuro: boolean): LayerSpecification {
  if (l.id === 'places_locality') return { ...l, maxzoom: 7 };
  if (l.id !== 'earth_label_islands' || l.type !== 'symbol') return l;
  return { ...l, layout: { ...l.layout, 'text-transform': 'uppercase', 'text-letter-spacing': 0.18, 'text-font': ['Noto Sans Regular'] },
    paint: { ...l.paint, 'text-color': oscuro ? '#94a3b8' : '#6b7280' } };
}

/**
 * Estilo completo. `base` falso (archivo del mapa base ausente): solo agua, tierra y departamentos.
 * El contexto solo aporta rellenos y líneas (sin textos) debajo del detalle, que no dibuja su propio fondo para no taparlo.
 * Los departamentos van encima como línea; el resaltado del aviso, como contorno de color y un relleno casi imperceptible para no ensuciar la selva.
 */
export function estiloMapa(oscuro: boolean, base: boolean, departamentos: FeatureCollection): StyleSpecification {
  const r = raiz();
  const f = sabor(oscuro);
  const contexto = layers('contexto', f, { lang: 'es' })
    .filter(l => l.type === 'background' || l.type === 'fill' || l.type === 'line')
    .map(l => sinDesvanecer({ ...l, id: 'ctx-' + l.id } as LayerSpecification));
  const detalle = layers('protomaps', f, { lang: 'es' }).filter(l => l.type !== 'background')
    .map(sinDesvanecer).map(l => ajustarTextos(l, oscuro));
  /* El relieve va sobre la tierra y la cobertura, y bajo el agua, las vías y los textos. Se marca en los Andes y se
     suaviza al acercarse para que la llanura amazónica no se vea rugosa. */
  const agua = detalle.findIndex(l => l.id === 'water');
  const sombra: LayerSpecification = { id: 'relieve', type: 'hillshade', source: 'relieve', paint: {
    'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 5, oscuro ? 0.35 : 0.45, 8, 0.22, 10, 0.06],
    'hillshade-shadow-color': oscuro ? '#000000' : '#6f6a5c',
    'hillshade-highlight-color': oscuro ? '#334155' : '#ffffff',
    'hillshade-accent-color': oscuro ? '#000000' : '#7a7466',
  } };
  const fondo: LayerSpecification[] = base
    ? [...contexto, ...detalle.slice(0, agua), sombra, ...detalle.slice(agua)]
    : [
        { id: 'agua', type: 'background', paint: { 'background-color': oscuro ? '#0e2b40' : '#a5d8f3' } },
        { id: 'tierra', type: 'fill', source: 'dep', paint: { 'fill-color': oscuro ? '#1b2638' : '#f4f1e8' } },
      ];
  return {
    version: 8,
    glyphs: `${r}mapa/fuentes/{fontstack}/{range}.pbf`,
    sprite: `${r}mapa/sprites/${oscuro ? 'dark' : 'light'}`,
    sources: {
      ...(base ? {
        contexto: { type: 'vector', url: `pmtiles://${r}${ARCHIVO_CONTEXTO}` },
        protomaps: { type: 'vector', url: `pmtiles://${r}${ARCHIVO_BASE}`, attribution: ATRIBUCION },
        relieve: { type: 'raster-dem', url: `pmtiles://${r}${ARCHIVO_RELIEVE}`, encoding: 'terrarium', tileSize: 512,
          attribution: '<a href="https://mapterhorn.com/attribution" target="_blank">© Mapterhorn</a>' },
      } : {}),
      dep: { type: 'geojson', data: departamentos },
      'dep-nombre': { type: 'geojson', data: puntosDepartamentos(departamentos) },
    },
    layers: [
      ...fondo,
      { id: 'dep-relleno', type: 'fill', source: 'dep', paint: { 'fill-color': 'transparent', 'fill-opacity': 0.04 } },
      { id: 'dep-linea', type: 'line', source: 'dep',
        paint: { 'line-color': oscuro ? '#94a3b8' : '#1f2937', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 9, 1.4] } },
      { id: 'dep-resalte', type: 'line', source: 'dep', paint: { 'line-color': 'transparent', 'line-width': 2.6 } },
      capaNombresDepartamentos(oscuro),
    ],
  };
}

/** Color por departamento (nombre del GeoJSON → color); los demás, transparentes. */
export function colorPorDepartamento(colores: Map<string, string>): ExpressionSpecification | string {
  if (!colores.size) return 'transparent';
  return ['match', ['get', 'DEPARTAMEN'], ...[...colores].flat(), 'transparent'] as unknown as ExpressionSpecification;
}

/** true si el portal sirve el archivo del mapa base (en desarrollo puede faltar: ver tools/mapa-base.md). */
export async function hayMapaBase(): Promise<boolean> {
  try {
    const r = await fetch(raiz() + ARCHIVO_BASE, { headers: { Range: 'bytes=0-6' } });
    return r.ok && (await r.text()).startsWith('PMTiles');
  } catch {
    return false;
  }
}

/** Librería, mapa base y límites departamentales: se cargan una vez para todos los mapas (pantalla y reportes). */
export interface RecursosMapa { gl: typeof import('maplibre-gl'); base: boolean; deps: FeatureCollection; }
let recursos: Promise<RecursosMapa> | null = null;

export function cargarMapa(): Promise<RecursosMapa> {
  return recursos ??= Promise.all([
    import('maplibre-gl').then(m => (m.default ?? m) as typeof import('maplibre-gl')), import('pmtiles'), hayMapaBase(), leerDepartamentos(),
  ]).then(([gl, { Protocol }, base, deps]) => {
    /* El protocolo pmtiles se registra una sola vez. */
    if (base) gl.addProtocol('pmtiles', new Protocol().tile);
    return { gl, base, deps };
  }).catch(e => { recursos = null; throw e; });
}

export async function leerDepartamentos(): Promise<FeatureCollection> {
  const r = await fetch(raiz() + ARCHIVO_DEPARTAMENTOS);
  if (!r.ok) throw new Error(ARCHIVO_DEPARTAMENTOS);
  return r.json();
}
