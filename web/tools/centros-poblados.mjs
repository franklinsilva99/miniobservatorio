// Descarga los centros poblados del Censo 2017 (INEI) publicados por la ANA y genera public/geo/centros-poblados.geojson
// para la capa de nombres del mapa. Uso: node tools/centros-poblados.mjs  (sin dependencias; Node 18+).
// Dos archivos: centros-poblados.geojson (nivel distrital: el más poblado de cada distrito, su capital en la práctica,
// y las ciudades) y pueblos.geojson (los demás de 100 habitantes o más, para cuando se acerca el mapa).
import { writeFile } from 'node:fs/promises';

const SERVICIO = 'https://geosnirh.ana.gob.pe/server/rest/services/ONRH/CCPP_2017/FeatureServer/17/query';
const PAGINA = 2000;
const SALIDA = new URL('../public/geo/centros-poblados.geojson', import.meta.url);
/** Pueblos de 100 habitantes o más que no son el principal de su distrito: solo se muestran al acercarse. */
const SALIDA_PUEBLOS = new URL('../public/geo/pueblos.geojson', import.meta.url);
const MIN_PUEBLO = 100;

/** Ciudades según el INEI: se muestran aunque no sean el principal de su distrito. */
const CIUDADES = new Set(['Metrópoli', 'Ciudad Mayor', 'Ciudad Intermedia', 'Ciudad Menor']);

/** «SANTA MARIA DE NANAY» → «Santa Maria de Nanay» (artículos y preposiciones en minúscula). */
const MENORES = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'en']);
/* El servicio entrega la Ñ como «?» (2 537 nombres: «SE?OR», «CA?ETE»); los nombres no traen tildes. */
const nombre = t => String(t ?? '').trim().replaceAll('?', 'Ñ').toLowerCase()
  .replace(/(^|[\s(/.-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
  .replace(/ (\p{L}+)/gu, (m, w) => MENORES.has(w.toLowerCase()) ? ' ' + w.toLowerCase() : m)
  /* Números romanos en mayúscula: «Palmeras II Zona», «Sector IV». */
  .replace(/\b(?:i{1,3}|iv|vi{0,3}|ix|xi{0,3})\b/gi, w => w.toUpperCase());

const puntos = [];
for (let desde = 0; ; desde += PAGINA) {
  const url = new URL(SERVICIO);
  Object.entries({ where: '1=1', outFields: 'NOMBCCPP,Pob,UBIGEO,Class_DS', returnGeometry: 'true', outSR: '4326', orderByFields: 'OBJECTID_1',
    resultOffset: String(desde), resultRecordCount: String(PAGINA), f: 'json' }).forEach(([k, v]) => url.searchParams.set(k, v));
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} en ${desde}`);
  const j = await r.json();
  if (j.error) throw new Error(JSON.stringify(j.error));
  for (const f of j.features) {
    const { x, y } = f.geometry ?? {};
    const n = nombre(f.attributes.NOMBCCPP);
    if (x == null || y == null || !n) continue;
    puntos.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [+x.toFixed(5), +y.toFixed(5)] },
      properties: { n, p: Math.round(f.attributes.Pob ?? 0) },
      ubigeo: f.attributes.UBIGEO, ciudad: CIUDADES.has(f.attributes.Class_DS) });
  }
  process.stdout.write(`\r${puntos.length} centros poblados`);
  if (!j.exceededTransferLimit && j.features.length < PAGINA) break;
}
const principal = new Map();
for (const c of puntos) {
  const otro = principal.get(c.ubigeo);
  if (!otro || c.properties.p > otro.properties.p) principal.set(c.ubigeo, c);
}
const limpio = ({ type, geometry, properties }) => ({ type, geometry, properties });
const esDistrital = c => c.ciudad || principal.get(c.ubigeo) === c;
const elegidos = puntos.filter(esDistrital).map(limpio);
const pueblos = puntos.filter(c => !esDistrital(c) && c.properties.p >= MIN_PUEBLO).map(limpio);
console.log(`\n${principal.size} distritos, ${elegidos.length} centros poblados distritales, ${pueblos.length} pueblos`);
await writeFile(SALIDA, JSON.stringify({ type: 'FeatureCollection', features: elegidos }));
await writeFile(SALIDA_PUEBLOS, JSON.stringify({ type: 'FeatureCollection', features: pueblos }));
console.log('Guardado en public/geo/centros-poblados.geojson y public/geo/pueblos.geojson');
