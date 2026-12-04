// Genera el fondo del mapa del Perú de los reportes PDF (monitoreo y pronóstico): public/img/mapa-peru.jpg y sus bordes en
// src/app/ui/mapa-peru.ts. Usa el mismo estilo y el mismo dibujo que el portal (ui/mapa-imagen.ts) en un Chrome sin ventana.
// Uso: node tools/mapa-reporte.mjs   (Node 22+, Chrome o Edge instalados, o su ruta en la variable CHROME).
// Volver a generarlo solo si cambian el mapa base (public/mapa), su estilo o el tamaño del mapa del reporte.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

/** Tamaño del mapa en px de pantalla (proporción de la página A4 del reporte) y densidad de la imagen. */
const ANCHO = 860, ALTO = 1040, DENSIDAD = 1.6;
const WEB = fileURLToPath(new URL('..', import.meta.url));
const PUBLICO = join(WEB, 'public');
const IMAGEN = join(PUBLICO, 'img', 'mapa-peru.jpg');
const CONSTANTES = join(WEB, 'src', 'app', 'ui', 'mapa-peru.ts');

const CHROMES = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const chrome = CHROMES.find(c => existsSync(c));
if (!chrome) throw new Error('No se encontró Chrome ni Edge: indique su ruta en la variable CHROME.');
if (!existsSync(join(PUBLICO, 'mapa', 'peru.pmtiles'))) throw new Error('Falta public/mapa/peru.pmtiles (ver tools/mapa-base.md).');

/* El dibujo del portal, empaquetado para una página suelta. */
const { outputFiles: [paquete] } = await build({
  stdin: {
    contents: `import { dibujarFondo } from './src/app/ui/mapa-imagen';
      import { PERU } from './src/app/ui/mapa-estilo';
      window.generar = (ancho, alto, densidad) => dibujarFondo(PERU, ancho, alto, densidad);`,
    resolveDir: WEB, loader: 'ts',
  },
  bundle: true, format: 'esm', write: false, logLevel: 'error',
});

/* Servidor local: la página, el paquete y public/ con lectura por rangos (los .pmtiles se leen por partes). */
const TIPOS = { '.json': 'application/json', '.geojson': 'application/json', '.pbf': 'application/x-protobuf', '.png': 'image/png' };
const servidor = createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (ruta === '/') return res.end('<!doctype html><meta charset="utf-8"><base href="/"><script type="module" src="/paquete.js"></script>');
  if (ruta === '/paquete.js') return res.writeHead(200, { 'content-type': 'text/javascript' }).end(paquete.text);
  const archivo = normalize(join(PUBLICO, ruta));
  if (!archivo.startsWith(PUBLICO) || !existsSync(archivo) || !statSync(archivo).isFile()) return res.writeHead(404).end();
  const total = statSync(archivo).size, tipo = TIPOS[extname(archivo)] ?? 'application/octet-stream';
  const r = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
  if (!r) return createReadStream(archivo).pipe(res.writeHead(200, { 'content-type': tipo, 'content-length': total }));
  const desde = +r[1], hasta = Math.min(r[2] ? +r[2] : total - 1, total - 1);
  createReadStream(archivo, { start: desde, end: hasta }).pipe(res.writeHead(206,
    { 'content-type': tipo, 'content-length': hasta - desde + 1, 'content-range': `bytes ${desde}-${hasta}/${total}` }));
});
await new Promise(r => servidor.listen(0, '127.0.0.1', r));
const origen = `http://127.0.0.1:${servidor.address().port}`;

/* Chrome sin ventana, controlado por su protocolo de depuración. */
const perfil = mkdtempSync(join(tmpdir(), 'mapa-reporte-'));
const navegador = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`,
  '--enable-unsafe-swiftshader', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const ws = await new Promise((ok, mal) => {
  let salida = '';
  navegador.stderr.on('data', d => { salida += d; const m = /DevTools listening on (ws:\S+)/.exec(salida); if (m) ok(m[1]); });
  navegador.once('exit', () => mal(new Error('Chrome se cerró al iniciar.')));
});
try {
  const pagina = (await (await fetch(ws.replace(/^ws(.*?)\/devtools\/browser\/.*$/, 'http$1/json'))).json()).find(t => t.type === 'page');
  const s = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise(r => s.onopen = r);
  let n = 0;
  const pendientes = new Map();
  s.onmessage = e => { const m = JSON.parse(e.data); pendientes.get(m.id)?.(m); pendientes.delete(m.id); };
  const cdp = (method, params = {}) => new Promise(r => { const id = ++n; pendientes.set(id, r); s.send(JSON.stringify({ id, method, params })); });
  await cdp('Page.navigate', { url: origen });
  let listo = false;
  for (let i = 0; i < 100 && !listo; i++) {
    await new Promise(r => setTimeout(r, 100));
    listo = (await cdp('Runtime.evaluate', { expression: 'typeof window.generar === "function"', returnByValue: true })).result?.result?.value;
  }
  if (!listo) throw new Error('La página del mapa no cargó.');
  const r = await cdp('Runtime.evaluate', { expression: `generar(${ANCHO}, ${ALTO}, ${DENSIDAD})`, awaitPromise: true, returnByValue: true });
  const fondo = r.result?.result?.value;
  if (!fondo?.url) throw new Error('No se pudo dibujar el mapa: ' + JSON.stringify(r.result?.exceptionDetails ?? r.error ?? r));
  s.close();
  await writeFile(IMAGEN, Buffer.from(fondo.url.split(',')[1], 'base64'));
  const bordes = fondo.bordes.map(v => +v.toFixed(6)).join(', ');
  await writeFile(CONSTANTES, `/* Generado por tools/mapa-reporte.mjs: no editar a mano. */

/** Fondo del mapa del Perú de los reportes: imagen fija, tamaño en px de pantalla y bordes [oeste, sur, este, norte]. */
export const MAPA_PERU = { archivo: 'img/mapa-peru.jpg', ancho: ${ANCHO}, alto: ${ALTO}, bordes: [${bordes}] as [number, number, number, number] };
`);
  console.log(`Listo: public/img/mapa-peru.jpg (${Math.round(statSync(IMAGEN).size / 1024)} KB) y src/app/ui/mapa-peru.ts`);
} finally {
  navegador.kill();
  servidor.close();
  setTimeout(() => rmSync(perfil, { recursive: true, force: true }), 500);
}
