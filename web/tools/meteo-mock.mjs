// API pública de meteorología simulada para desarrollar el portal sin el sistema de pronóstico.
// Por defecto sirve las respuestas reales de ejemplo (tools/meteo-ejemplos, entregadas por el equipo de meteorología).
// Con --demo sirve datos de PRUEBA con más volumen (tools/meteo-demo.mjs): ~36 zonas, 3 avisos y 36 estaciones.
// Uso: node tools/meteo-mock.mjs [puerto=8088] [--demo]  (proxy.conf.json envía /api/v1/public aquí; en lugar del sistema de meteorología, no a la vez).
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import * as demo from './meteo-demo.mjs';

const args = process.argv.slice(2);
const conDemo = args.includes('--demo');
const puerto = Number(args.find(a => /^\d+$/.test(a)) ?? 8088);
const dir = new URL('./meteo-ejemplos/', import.meta.url);
const ejemplo = archivo => () => readFileSync(new URL(archivo, dir));
const json = f => () => JSON.stringify(f());
const deps = ejemplo('forecasts-departments.json');

const rutas = conDemo ? [
  [/^\/api\/v1\/public\/risks\/weather-warnings\/history$/, json(demo.avisos)],
  [/^\/api\/v1\/public\/risks\/weather-warnings\/([^/]+)\/maps\/(\d+)\/download$/, (m, q) => q.get('format') === 'geojson'
    ? JSON.stringify(demo.poligonos(m[1], +m[2])) : null, 'application/geo+json'],
  [/^\/api\/v1\/public\/risks\/weather-warnings\/([^/]+)$/, m => JSON.stringify(demo.detalle(m[1]))],
  [/^\/api\/v1\/public\/risks\/weather-warnings$/, json(demo.avisos)],
  [/^\/api\/v1\/public\/forecasts\/departments$/, deps],
  [/^\/api\/v1\/public\/forecasts$/, json(demo.pronosticos)],
  [/^\/api\/v1\/public\/observations\/latest$/, json(demo.observaciones)],
  [/^\/api\/v1\/public\/observations\/stations\/([^/]+)\/series$/, serie],
] : [
  [/^\/api\/v1\/public\/risks\/weather-warnings\/history$/, ejemplo('weather-warnings-history.json')],
  [/^\/api\/v1\/public\/risks\/weather-warnings\/[^/]+\/maps\/\d+\/download$/, ejemplo('aviso-descarga.geojson'), 'application/geo+json'],
  [/^\/api\/v1\/public\/risks\/weather-warnings\/[^/]+$/, ejemplo('weather-warning-detail.json')],
  [/^\/api\/v1\/public\/risks\/weather-warnings$/, ejemplo('weather-warnings.json')],
  [/^\/api\/v1\/public\/forecasts\/departments$/, deps],
  [/^\/api\/v1\/public\/forecasts$/, ejemplo('forecasts.json')],
  // Ejemplo real de su equipo: datos de estaciones, fuera de git (.gitignore); sin él, los de prueba.
  [/^\/api\/v1\/public\/observations\/latest$/, existsSync(new URL('observations-latest.json', dir)) ? ejemplo('observations-latest.json') : json(demo.observaciones)],
  [/^\/api\/v1\/public\/observations\/stations\/([^/]+)\/series$/, serie],
];

/* Serie de una estación: el ejemplo real de su equipo (72 h, recortado a las horas pedidas) o una de PRUEBA. */
const sobre = data => JSON.stringify({ status: true, message: 'OK', data, trace: null, validations: null });
function serie(m, q) {
  const horas = Number(q.get('hours') ?? 24);
  if (!Number.isInteger(horas) || horas < 1 || horas > 72) return { estado: 400, cuerpo: JSON.stringify({ status: false,
    message: 'hours debe estar entre 1 y 72', data: null, trace: null, validations: [{ field: 'hours', message: 'Entre 1 y 72' }] }) };
  const real = new URL(`observations-series-${m[1]}-72h.json`, dir);
  if (!conDemo && existsSync(real)) {
    const s = JSON.parse(readFileSync(real, 'utf8')).data, fin = Date.parse(s.to), desde = fin - horas * 3600e3;
    const iso = t => new Date(t - 5 * 3600e3).toISOString().slice(0, 19) + '-05:00';
    return sobre({ ...s, from: iso(desde), points: s.points.filter(p => Date.parse(p.observedAt) > desde) });
  }
  const lista = conDemo || !existsSync(new URL('observations-latest.json', dir)) ? demo.observaciones().data
    : JSON.parse(readFileSync(new URL('observations-latest.json', dir), 'utf8')).data;
  const est = lista.find(e => e.stationCode === m[1]);
  return est ? sobre(demo.serieSintetica(est, horas)) : null;
}

const noExiste = JSON.stringify({ status: false, message: 'El recurso no existe', data: null, trace: null, validations: null });

createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  for (const [re, cuerpo, tipo = 'application/json'] of req.method === 'GET' ? rutas : []) {
    const m = url.pathname.match(re);
    if (!m) continue;
    let c = cuerpo(m, url.searchParams), estado = 200;
    if (c == null) break;
    if (typeof c === 'object' && !Buffer.isBuffer(c)) ({ estado, cuerpo: c } = c);
    res.writeHead(estado, { 'Content-Type': tipo + '; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
    res.end(c);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(noExiste);
}).listen(puerto, () => console.log(`API de meteorología simulada (${conDemo ? 'datos de prueba' : 'ejemplos reales'}) en http://localhost:${puerto}/api/v1/public`));
