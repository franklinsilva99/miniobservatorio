// API pública de meteorología simulada para desarrollar el portal sin el sistema de pronóstico.
// Por defecto sirve las respuestas reales de ejemplo (tools/meteo-ejemplos, entregadas por el equipo de meteorología).
// Con --demo sirve datos de PRUEBA con más volumen (tools/meteo-demo.mjs): ~36 zonas, 3 avisos y 36 estaciones.
// Uso: node tools/meteo-mock.mjs [puerto=8099] [--demo]  (proxy.conf.json envía /api/v1/public aquí).
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import * as demo from './meteo-demo.mjs';

const args = process.argv.slice(2);
const conDemo = args.includes('--demo');
const puerto = Number(args.find(a => /^\d+$/.test(a)) ?? 8099);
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
] : [
  [/^\/api\/v1\/public\/risks\/weather-warnings\/history$/, ejemplo('weather-warnings-history.json')],
  [/^\/api\/v1\/public\/risks\/weather-warnings\/[^/]+\/maps\/\d+\/download$/, ejemplo('aviso-descarga.geojson'), 'application/geo+json'],
  [/^\/api\/v1\/public\/risks\/weather-warnings\/[^/]+$/, ejemplo('weather-warning-detail.json')],
  [/^\/api\/v1\/public\/risks\/weather-warnings$/, ejemplo('weather-warnings.json')],
  [/^\/api\/v1\/public\/forecasts\/departments$/, deps],
  [/^\/api\/v1\/public\/forecasts$/, ejemplo('forecasts.json')],
  // Ejemplo real de su equipo: datos de estaciones, fuera de git (.gitignore); sin él, los de prueba.
  [/^\/api\/v1\/public\/observations\/latest$/, existsSync(new URL('observations-latest.json', dir)) ? ejemplo('observations-latest.json') : json(demo.observaciones)],
];

const noExiste = JSON.stringify({ status: false, message: 'El recurso no existe', data: null, trace: null, validations: null });

createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  for (const [re, cuerpo, tipo = 'application/json'] of req.method === 'GET' ? rutas : []) {
    const m = url.pathname.match(re);
    if (!m) continue;
    const c = cuerpo(m, url.searchParams);
    if (c == null) break;
    res.writeHead(200, { 'Content-Type': tipo + '; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
    res.end(c);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(noExiste);
}).listen(puerto, () => console.log(`API de meteorología simulada (${conDemo ? 'datos de prueba' : 'ejemplos reales'}) en http://localhost:${puerto}/api/v1/public`));
