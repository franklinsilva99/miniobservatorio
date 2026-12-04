/* Nombres propios del portal sobre el mapa base: centros poblados del Censo 2017 (INEI, servicio de la ANA) y nombres de
   departamentos, con el aspecto del observatorio: sin puntos, bien espaciados y, si chocan, gana el de más población. */
import type { Feature, FeatureCollection, Point, Polygon, Position } from 'geojson';
import type { LayerSpecification, Map as MapaGl } from 'maplibre-gl';

/** Nivel distrital: el centro poblado principal de cada distrito y las ciudades (≈230 KB). */
export const ARCHIVO_CENTROS_POBLADOS = 'geo/centros-poblados.geojson';
/** Los demás pueblos de 100 habitantes o más (≈370 KB comprimido): solo al acercarse. */
export const ARCHIVO_PUEBLOS = 'geo/pueblos.geojson';
export const ZOOM_CENTROS_POBLADOS = 6.5;
export const ZOOM_PUEBLOS = 9;
/** Imagen de fondo de la etiqueta del departamento (se crea en el navegador al pedirla el estilo). */
export const IMAGEN_CAJA = 'caja-departamento';

const texto = (oscuro: boolean) => ({
  'text-color': oscuro ? '#e2e8f0' : '#374151', 'text-halo-color': oscuro ? '#0b1220' : '#ffffff', 'text-halo-width': 1.3,
});

/** Ciudades (10 000 hab. o más) desde el zoom 7 y el principal de cada distrito desde el 8,5. */
export function capasCentrosPoblados(oscuro: boolean): LayerSpecification[] {
  return [
    { id: 'ccpp-ciudad', type: 'symbol', source: 'ccpp', minzoom: 7, filter: ['>=', ['get', 'p'], 10000],
      layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Medium'], 'text-size': 13, 'text-padding': 6,
        'symbol-sort-key': ['-', 0, ['get', 'p']] },
      paint: { ...texto(oscuro), 'text-color': oscuro ? '#f1f5f9' : '#1f2937' } },
    { id: 'ccpp-distrito', type: 'symbol', source: 'ccpp', minzoom: 8.5, filter: ['<', ['get', 'p'], 10000],
      layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-padding': 8,
        'symbol-sort-key': ['-', 0, ['get', 'p']] },
      paint: texto(oscuro) },
  ];
}

/** Pueblos al acercarse: más espacio entre nombres para que el mapa no se vea cargado. */
export function capasPueblos(oscuro: boolean): LayerSpecification[] {
  return [
    { id: 'pueblos', type: 'symbol', source: 'pueblos', minzoom: ZOOM_PUEBLOS,
      layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 11.5, 'text-padding': 14,
        'text-max-width': 7, 'symbol-sort-key': ['-', 0, ['get', 'p']] },
      paint: texto(oscuro) },
  ];
}

/** Nombre del departamento en una etiqueta blanca, como «LORETO» en el observatorio. */
export function capaNombresDepartamentos(oscuro: boolean): LayerSpecification {
  return { id: 'dep-nombre', type: 'symbol', source: 'dep-nombre', minzoom: 6, maxzoom: 12,
    layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Medium'], 'text-size': 10.5, 'text-letter-spacing': 0.06,
      'text-transform': 'uppercase', 'icon-image': IMAGEN_CAJA, 'icon-text-fit': 'both', 'icon-text-fit-padding': [3, 7, 3, 7],
      'text-allow-overlap': false, 'symbol-sort-key': 0 },
    paint: { 'text-color': oscuro ? '#e2e8f0' : '#374151' } };
}

/** Un punto por departamento: el centro de su polígono más grande (cae dentro en los 25 departamentos). */
export function puntosDepartamentos(deps: FeatureCollection): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: deps.features.map((f): Feature<Point> => {
      const g = f.geometry as Polygon | { type: 'MultiPolygon'; coordinates: Position[][][] };
      const anillos = g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map(p => p[0]);
      const mayor = anillos.reduce((a, b) => (area(b) > area(a) ? b : a));
      return { type: 'Feature', geometry: { type: 'Point', coordinates: centro(mayor) },
        properties: { n: String(f.properties?.['DEPARTAMEN'] ?? '') } };
    }),
  };
}

/** Caja blanca redondeada y estirable (9 partes) para la etiqueta del departamento. */
export function imagenCaja(oscuro: boolean): { imagen: ImageData; opciones: object } {
  const lado = 24, c = document.createElement('canvas');
  c.width = c.height = lado;
  const g = c.getContext('2d')!;
  g.fillStyle = oscuro ? '#1e293b' : '#ffffff';
  g.strokeStyle = oscuro ? '#475569' : '#d1d5db';
  g.lineWidth = 1;
  g.beginPath();
  g.roundRect(1.5, 1.5, lado - 3, lado - 3, 5);
  g.fill();
  g.stroke();
  return { imagen: g.getImageData(0, 0, lado, lado),
    opciones: { pixelRatio: 2, stretchX: [[7, 17]], stretchY: [[7, 17]], content: [6, 6, 18, 18] } };
}

const area = (r: Position[]) => Math.abs(r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x * y2 - x2 * y; }, 0)) / 2;

/** Centroide del anillo (fórmula del polígono). */
function centro(r: Position[]): Position {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < r.length - 1; i++) {
    const [x, y] = r[i], [x2, y2] = r[i + 1], k = x * y2 - x2 * y;
    a += k; cx += (x + x2) * k; cy += (y + y2) * k;
  }
  return a ? [+(cx / (3 * a)).toFixed(4), +(cy / (3 * a)).toFixed(4)] : r[0];
}

/**
 * Centros poblados del INEI: se descargan recién al acercarse (al cambiar el tema se vuelven a poner con el nuevo estilo).
 * Los pueblos van debajo de los distritales: MapLibre ubica primero los nombres de las capas de arriba.
 */
export function agregarCentrosPoblados(mapa: MapaGl, oscuro: boolean): void {
  if (!mapa.isStyleLoaded()) return;
  const z = mapa.getZoom();
  const url = (a: string) => new URL(a, document.baseURI).href;
  if (z >= ZOOM_CENTROS_POBLADOS && !mapa.getSource('ccpp')) {
    mapa.addSource('ccpp', { type: 'geojson', data: url(ARCHIVO_CENTROS_POBLADOS) });
    capasCentrosPoblados(oscuro).forEach(c => mapa.addLayer(c, mapa.getLayer('dep-nombre') ? 'dep-nombre' : undefined));
  }
  if (z >= ZOOM_PUEBLOS - 0.5 && !mapa.getSource('pueblos')) {
    mapa.addSource('pueblos', { type: 'geojson', data: url(ARCHIVO_PUEBLOS) });
    capasPueblos(oscuro).forEach(c => mapa.addLayer(c, 'ccpp-ciudad'));
  }
}
