/* Imágenes de mapa para los reportes PDF: fondo del mapa (sin marcadores) y, encima, marcadores, norte y escala gráfica.
   El fondo del Perú es una imagen fija del portal (tools/mapa-reporte.mjs), así que el reporte nacional sale al instante;
   el de un aviso se dibuja fuera de la pantalla al abrir su página y se guarda para cuando se pida el reporte. */
import type { FeatureCollection, Position } from 'geojson';
import type { Map as MapaGl } from 'maplibre-gl';
import type { Marcador } from './mapa';
import { cajaAviso, cargarMapa, COLOR_NIVEL_AVISO, estiloMapa, PERU } from './mapa-estilo';
import { MAPA_PERU } from './mapa-peru';
import { agregarCentrosPoblados, IMAGEN_CAJA, imagenCaja } from './mapa-textos';

/** [oeste, sur, este, norte] */
export type Encuadre = [number, number, number, number];

/** Fondo del mapa: imagen, tamaño en px de pantalla (la imagen tiene más densidad) y bordes geográficos exactos. */
export interface FondoMapa { url: string; ancho: number; alto: number; bordes: Encuadre; }

/** Imagen final para el PDF (JPEG en data URL) y su proporción. */
export interface ImagenMapa { url: string; ancho: number; alto: number; }

/** Mapa de un aviso: ancho como la página del reporte. */
const ZONA = { ancho: 900, alto: 520 };
const DENSIDAD = 1.6;

/**
 * Dibuja el mapa base fuera de la pantalla, siempre en tema claro, con el encuadre pedido. Lo usan el mapa del aviso y la
 * herramienta que genera la imagen fija del Perú.
 */
export async function dibujarFondo(encuadre: Encuadre, ancho: number, alto: number, densidad = DENSIDAD): Promise<FondoMapa> {
  const { gl, base, deps } = await cargarMapa();
  const caja = document.createElement('div');
  caja.setAttribute('aria-hidden', 'true');
  caja.style.cssText = `position:fixed;left:-${ancho + 100}px;top:0;width:${ancho}px;height:${alto}px;pointer-events:none`;
  document.body.appendChild(caja);
  const mapa = new gl.Map({
    container: caja, style: estiloMapa(false, base, deps), bounds: encuadre, fitBoundsOptions: { padding: 8, maxZoom: 11 },
    interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: densidad, renderWorldCopies: false,
    canvasContextAttributes: { preserveDrawingBuffer: true },
  });
  try {
    mapa.on('styleimagemissing', e => {
      if (e.id !== IMAGEN_CAJA || mapa.hasImage(IMAGEN_CAJA)) return;
      const { imagen, opciones } = imagenCaja(false);
      mapa.addImage(IMAGEN_CAJA, imagen, opciones);
    });
    mapa.on('style.load', () => agregarCentrosPoblados(mapa, false));
    await listo(mapa);
    const b = mapa.getBounds();
    return { url: mapa.getCanvas().toDataURL('image/jpeg', 0.88), ancho, alto, bordes: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] };
  } finally {
    mapa.remove();
    caja.remove();
  }
}

/**
 * Espera a que el mapa tenga todo lo visible. No sirven «load» ni «idle»: la fuente del relieve (raster-dem) nunca se
 * da por cargada aunque sus teselas llegan enseguida. Listo cuando cargaron las demás fuentes y el relieve lleva un
 * momento sin recibir teselas; luego se pinta un cuadro. Con un plazo por si algo no llega.
 */
function listo(mapa: MapaGl): Promise<void> {
  return new Promise(fin => {
    const inicio = performance.now();
    let relieve = inicio;
    const alLlegar = (e: { sourceId?: string; tile?: unknown }) => { if (e.sourceId === 'relieve' && e.tile) relieve = performance.now(); };
    mapa.on('sourcedata', alLlegar);
    const revisar = () => {
      const ahora = performance.now();
      if ((fuentesCargadas(mapa) && ahora - relieve > 300) || ahora - inicio > 8000) {
        mapa.off('sourcedata', alLlegar);
        mapa.once('render', () => fin());
        mapa.triggerRepaint();
      } else setTimeout(revisar, 50);
    };
    setTimeout(revisar, 50);
  });
}

function fuentesCargadas(mapa: MapaGl): boolean {
  try {
    const fuentes = Object.keys(mapa.getStyle()?.sources ?? {}).filter(f => f !== 'relieve');
    return fuentes.length > 0 && fuentes.every(f => mapa.isSourceLoaded(f));
  } catch {
    return false; // estilo aún sin procesar
  }
}

const fondoPeru = (): FondoMapa => ({ ...MAPA_PERU, url: new URL(MAPA_PERU.archivo, document.baseURI).href });

/** Mapa del Perú con los marcadores: sobre la imagen fija, sin dibujar el mapa base. */
export function mapaPeru(ms: Marcador[]): Promise<ImagenMapa> {
  return componer(fondoPeru(), ms);
}

/**
 * Fondo del mapa de un aviso meteorológico: el de la zona de sus polígonos o, si cubren casi todo el país (o no hay
 * geometría), la imagen fija del Perú. Pedirlo al abrir el día deja el reporte inmediato.
 */
export function fondoAviso(fc: FeatureCollection): Promise<FondoMapa> {
  const caja = cajaAviso(fc);
  return !caja || caja === PERU ? Promise.resolve(fondoPeru()) : fondoZona(caja);
}

/** Mapa de un aviso meteorológico con sus polígonos por nivel (el más alto encima), norte y escala. */
export async function mapaAviso(fc: FeatureCollection): Promise<ImagenMapa> {
  return componer(await fondoAviso(fc), [], fc);
}

const zonas = new Map<string, Promise<FondoMapa>>();

/** Fondo del mapa de una zona (aviso); se guarda: prepararlo al abrir la página deja el reporte inmediato. */
export function fondoZona(encuadre: Encuadre): Promise<FondoMapa> {
  const clave = encuadre.map(x => x.toFixed(4)).join();
  let p = zonas.get(clave);
  if (!p) {
    if (zonas.size >= 4) zonas.clear();
    p = dibujarFondo(encuadre, ZONA.ancho, ZONA.alto);
    p.catch(() => zonas.delete(clave));
    zonas.set(clave, p);
  }
  return p;
}

export async function mapaZona(encuadre: Encuadre, ms: Marcador[]): Promise<ImagenMapa> {
  return componer(await fondoZona(encuadre), ms);
}

/* ---------- marcadores, norte y escala sobre el fondo ---------- */

const ORDEN = ['transparent', '#ffffff', '#ffff00', '#ffa500', '#ff0000'];
const rango = (m: Marcador) => m.forma === 'centro' ? -2 : m.forma === 'aviso' ? 9 : m.apagado ? -1 : ORDEN.indexOf(m.fondo);

async function componer(fondo: FondoMapa, ms: Marcador[], poligonos?: FeatureCollection): Promise<ImagenMapa> {
  const img = new Image();
  img.src = fondo.url;
  await img.decode();
  const lienzo = document.createElement('canvas');
  lienzo.width = img.naturalWidth;
  lienzo.height = img.naturalHeight;
  const ctx = lienzo.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const k = lienzo.width / fondo.ancho, [o, s, e, n] = fondo.bordes;
  const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
  const x = (lon: number) => (lon - o) / (e - o) * lienzo.width;
  const y = (lat: number) => (merc(n) - merc(lat)) / (merc(n) - merc(s)) * lienzo.height;
  if (poligonos) dibujarPoligonos(ctx, poligonos, x, y, k);
  [...ms].sort((a, b) => rango(a) - rango(b)).forEach(m => marcador(ctx, m, x(m.lon), y(m.lat), k));
  norte(ctx, lienzo.width - 30 * k, 30 * k, k);
  escala(ctx, fondo, k, lienzo.height);
  return { url: lienzo.toDataURL('image/jpeg', 0.9), ancho: fondo.ancho, alto: fondo.alto };
}

/** Polígonos del aviso como en pantalla: relleno del color del nivel al 60 % y contorno fino; el nivel más alto encima. */
function dibujarPoligonos(ctx: CanvasRenderingContext2D, fc: FeatureCollection, x: (lon: number) => number, y: (lat: number) => number,
                          k: number): void {
  const nivel = (f: FeatureCollection['features'][number]) => Number(f.properties?.['n'] ?? 0);
  ctx.save();
  ctx.lineWidth = 0.6 * k;
  ctx.strokeStyle = 'rgba(127,29,29,0.5)';
  for (const f of [...fc.features].sort((a, b) => nivel(a) - nivel(b))) {
    const g = f.geometry;
    const partes: Position[][][] = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
    if (!partes.length) continue;
    ctx.beginPath();
    for (const anillos of partes) for (const anillo of anillos) {
      anillo.forEach(([lon, lat], i) => i ? ctx.lineTo(x(lon), y(lat)) : ctx.moveTo(x(lon), y(lat)));
      ctx.closePath();
    }
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = COLOR_NIVEL_AVISO[nivel(f)] ?? '#94a3b8';
    ctx.fill('evenodd');
    ctx.globalAlpha = 1;
    ctx.stroke();
  }
  ctx.restore();
}

/** Como en pantalla: punto (círculo), pronóstico (cuadrado), aviso (círculo grande con borde blanco), centro poblado (azul). */
function marcador(ctx: CanvasRenderingContext2D, m: Marcador, x: number, y: number, k: number): void {
  ctx.save();
  ctx.setLineDash(m.apagado ? [2 * k, 2 * k] : []);
  ctx.fillStyle = m.forma === 'centro' ? '#1d4ed8' : m.apagado ? 'rgba(255,255,255,0.6)' : m.fondo;
  ctx.strokeStyle = m.forma === 'aviso' || m.forma === 'centro' ? '#ffffff' : m.apagado ? '#64748b' : '#1e293b';
  ctx.lineWidth = (m.forma === 'aviso' ? 2.5 : 1.5) * k;
  ctx.beginPath();
  if (m.forma === 'pronostico') ctx.rect(x - 6 * k, y - 6 * k, 12 * k, 12 * k);
  else if (m.forma === 'centro') ctx.roundRect(x - 7 * k, y - 7 * k, 14 * k, 14 * k, 3 * k);
  else ctx.arc(x, y, (m.forma === 'aviso' ? 10 : 5.5) * k, 0, 2 * Math.PI);
  if (m.forma === 'aviso' || m.forma === 'centro') { ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 3 * k; }
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();
  ctx.restore();
}

function norte(ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = k;
  ctx.beginPath();
  ctx.arc(x, y, 17 * k, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(x, y - 12 * k);
  ctx.lineTo(x + 5 * k, y);
  ctx.lineTo(x - 5 * k, y);
  ctx.fill();
  ctx.font = `700 ${9 * k}px Roboto, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('N', x, y + 10 * k);
  ctx.restore();
}

/** Escala gráfica abajo a la izquierda: una barra de largo redondo (1, 2 o 5 × 10ⁿ km), cerca de un sexto del ancho. */
function escala(ctx: CanvasRenderingContext2D, f: FondoMapa, k: number, alto: number): void {
  const [o, s, e, n] = f.bordes;
  const kmPorPx = (e - o) / 360 * 40_075.016686 * Math.cos((s + n) / 2 * Math.PI / 180) / f.ancho;
  const objetivo = kmPorPx * f.ancho / 6, p = 10 ** Math.floor(Math.log10(objetivo));
  const km = [5, 2, 1].map(m => m * p).find(v => v <= objetivo) ?? p;
  const barra = km / kmPorPx * k, x = 14 * k, y = alto - 14 * k;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = k;
  ctx.beginPath();
  ctx.rect(x, y - 42 * k, barra + 24 * k, 42 * k);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.font = `400 ${9.5 * k}px Roboto, Arial, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('0', x + 10 * k, y - 28 * k);
  ctx.textAlign = 'right';
  ctx.fillText(`${km.toLocaleString('en-US')} km`, x + 14 * k + barra, y - 28 * k);
  ctx.lineWidth = 1.2 * k;
  ctx.strokeStyle = '#111827';
  ctx.strokeRect(x + 12 * k, y - 22 * k, barra, 5 * k);
  ctx.fillRect(x + 12 * k, y - 22 * k, barra / 2, 5 * k);
  ctx.font = `400 ${8 * k}px Roboto, Arial, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('Escala gráfica', x + 12 * k, y - 7 * k);
  ctx.restore();
}
