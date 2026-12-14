// Datos de PRUEBA de meteorología (no son del sistema de pronóstico): ~30 zonas con 3 días y 3 avisos cuyos polígonos
// son departamentos completos. Sirven para ver el portal con volumen parecido al real. Uso: node tools/meteo-mock.mjs 8088 --demo
import { readFileSync } from 'node:fs';

const deps = JSON.parse(readFileSync(new URL('../public/geo/departamentos.geojson', import.meta.url), 'utf8')).features;
const sobre = data => ({ status: true, message: null, data, trace: null, validations: null });
const NIVEL = {
  2: { code: 2, name: 'Moderada', colorBackground: '#ffff00', colorText: '#000000' },
  3: { code: 3, name: 'Fuerte', colorBackground: '#ffa500', colorText: '#ffffff' },
  4: { code: 4, name: 'Extrema', colorBackground: '#ff0000', colorText: '#ffffff' },
};

/* ---------- fechas en hora de Lima ---------- */
const hoyLima = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
const masDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dmy = iso => iso.split('-').reverse().join('/');
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const largo = iso => { const d = new Date(iso + 'T12:00:00Z'); return `${DIAS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`; };
const pestana = iso => { const d = new Date(iso + 'T12:00:00Z'); return `${DIAS[d.getUTCDay()].slice(0, 3)}. ${d.getUTCDate()}`; };

/* ---------- pronóstico: zona, código de departamento, lat, lon, región ---------- */
const ZONAS = [
  ['LIMA OESTE / CALLAO', '15', -12.065, -77.126, 'costa'], ['LIMA ESTE', '15', -12.03, -76.92, 'costa'], ['HUACHO', '15', -11.11, -77.61, 'costa'],
  ['CHOSICA', '15', -11.94, -76.69, 'valle'], ['MATUCANA', '15', -11.84, -76.38, 'sierra'], ['ICA', '11', -14.07, -75.73, 'costa'],
  ['NASCA', '11', -14.83, -74.94, 'costa'], ['AREQUIPA', '04', -16.40, -71.54, 'valle'], ['TACNA', '23', -18.01, -70.25, 'costa'],
  ['MOQUEGUA', '18', -17.19, -70.93, 'valle'], ['PIURA', '20', -5.19, -80.63, 'norte'], ['TUMBES', '24', -3.57, -80.45, 'norte'],
  ['CHICLAYO', '14', -6.77, -79.84, 'norte'], ['TRUJILLO', '13', -8.11, -79.03, 'costa'], ['CHIMBOTE', '02', -9.07, -78.59, 'costa'],
  ['HUARAZ', '02', -9.53, -77.53, 'sierra'], ['CAJAMARCA', '06', -7.16, -78.51, 'sierra'], ['JAEN', '06', -5.71, -78.81, 'selva'],
  ['CHACHAPOYAS', '01', -6.23, -77.87, 'valle'], ['BAGUA GRANDE', '01', -5.76, -78.44, 'selva'], ['MOYOBAMBA', '22', -6.03, -76.97, 'selva'],
  ['TARAPOTO', '22', -6.49, -76.36, 'selva'], ['IQUITOS', '16', -3.75, -73.25, 'selva'], ['YURIMAGUAS', '16', -5.90, -76.12, 'selva'],
  ['PUCALLPA', '25', -8.38, -74.55, 'selva'], ['HUANUCO', '10', -9.93, -76.24, 'valle'], ['CERRO DE PASCO', '19', -10.68, -76.26, 'altiplano'],
  ['HUANCAYO', '12', -12.07, -75.21, 'sierra'], ['LA OROYA', '12', -11.52, -75.90, 'altiplano'], ['HUANCAVELICA', '09', -12.79, -74.97, 'altiplano'],
  ['AYACUCHO', '05', -13.16, -74.22, 'sierra'], ['ABANCAY', '03', -13.63, -72.88, 'valle'], ['CUSCO', '08', -13.53, -71.97, 'sierra'],
  ['PUERTO MALDONADO', '17', -12.59, -69.19, 'selva'], ['PUNO', '21', -15.84, -70.02, 'altiplano'], ['JULIACA', '21', -15.50, -70.13, 'altiplano'],
];
const CLIMA = {
  costa: { min: 18, max: 26, icono: ['003', '002', '004'], texto: 'Cielo nublado parcial durante el día.' },
  norte: { min: 22, max: 32, icono: ['002', '003', '011'], texto: 'Cielo con nubes dispersas a nublado parcial; lluvia ligera aislada por la tarde.' },
  valle: { min: 12, max: 25, icono: ['002', '003', '017'], texto: 'Cielo nublado parcial variando a cielo con nubes dispersas.' },
  sierra: { min: 4, max: 19, icono: ['017', '018', '003'], texto: 'Cielo nublado parcial con lluvia ligera por la tarde.' },
  altiplano: { min: -3, max: 15, icono: ['018', '021', '017'], texto: 'Cielo nublado con precipitación sólida aislada por la tarde.' },
  selva: { min: 21, max: 31, icono: ['011', '019', '010'], texto: 'Cielo nublado parcial variando a cielo cubierto con lluvia moderada.' },
};

export function pronosticos() {
  const hoy = hoyLima();
  return sobre(ZONAS.map(([nombre, dep, lat, lon, region], i) => {
    const c = CLIMA[region];
    const dias = [0, 1, 2].map(k => ({
      d_fec_diapron: masDias(hoy, k), n_tem_max: String(c.max + ((i + k * 2) % 5) - 1), n_tem_min: String(c.min + ((i + k) % 3) - 1),
      v_cod_icono: c.icono[(i + k) % c.icono.length], v_des_pron: c.texto,
    }));
    return { c_cod_zona: String(100 + i).padStart(4, '0'), v_cod_dep: dep, v_nom_zona: nombre, n_lat_sig: String(lat), n_lon_sig: String(lon),
      v_cod_icono: dias[0].v_cod_icono, d_fec_pron: dmy(hoy), pronostico: dias };
  }));
}

/* ---------- avisos: número, título, nivel por día [{código de departamento: nivel}], desde (días desde hoy) ---------- */
const AVISOS = [
  [512, 'INCREMENTO DE VIENTO EN LA COSTA', 1, [{ 15: 3, 11: 3, 23: 2, 18: 2 }, { 15: 2, 11: 3 }]],
  [511, 'LLOVIZNA EN LA COSTA CENTRO Y SUR', 1, [{ 15: 2, 11: 2, 4: 2 }, { 15: 3, 11: 2 }, { 15: 2 }]],
  [510, 'PRECIPITACIONES EN LA COSTA NORTE Y SIERRA NORTE Y CENTRO', 0, [{ 20: 4, 14: 4, 24: 3, 13: 3, 6: 2 }, { 20: 4, 14: 3, 13: 3, 2: 2 }, { 20: 3, 6: 2 }]],
];
const dep = cod => deps.find(f => String(f.properties.CODDEP).padStart(2, '0') === String(cod).padStart(2, '0'));
const caja = geom => {
  const xs = [], ys = [];
  JSON.stringify(geom.coordinates).replace(/\[(-?[\d.]+),(-?[\d.]+)\]/g, (_, x, y) => { xs.push(+x); ys.push(+y); return ''; });
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function aviso([numero, titulo, desde, dias]) {
  const hoy = hoyLima(), ini = masDias(hoy, desde), fin = masDias(ini, dias.length - 1);
  const nivel = Math.max(...dias.flatMap(d => Object.values(d)));
  const estado = desde <= 0 ? 'Vigente' : 'Emitido';
  return { id: id(numero), number: numero, year: +hoy.slice(0, 4), title: titulo, status: estado, cancelled: false,
    emissionDate: `${dmy(masDias(hoy, -1))} 14:10 horas`, startDate: `${dmy(ini)} 00:00 horas`, endDate: `${dmy(fin)} 23:59 horas`,
    durationHours: 24 * dias.length, level: NIVEL[nivel], _dias: dias, _ini: ini, _fin: fin };
}
const publico = a => Object.fromEntries(Object.entries(a).filter(([k]) => !k.startsWith('_')));
const todos = () => AVISOS.map(aviso);

export const avisos = () => sobre(todos().map(publico));

export function detalle(idAviso) {
  const a = todos().find(x => x.id === idAviso) ?? todos()[0];
  const leyendas = JSON.parse(readFileSync(new URL('./meteo-ejemplos/weather-warning-detail.json', import.meta.url), 'utf8')).data.legends;
  const maps = a._dias.map((niveles, i) => {
    const fecha = masDias(a._ini, i), n = Math.max(...Object.values(niveles));
    const ds = Object.keys(niveles).map(dep).filter(Boolean);
    const cajas = ds.map(f => caja(f.geometry));
    return { id: id(a.number * 10 + i), title: pestana(fecha), description: `Día ${i + 1} del aviso de prueba.`, date: largo(fecha),
      startHour: '00:00 horas', endHour: '23:59 horas', mapNumber: i + 1, level: NIVEL[n], finished: false, cancelled: false,
      pmtilesUrl: null, sourceLayer: null, maxZoom: null,
      bbox: [Math.min(...cajas.map(c => c[0])), Math.min(...cajas.map(c => c[1])), Math.max(...cajas.map(c => c[2])), Math.max(...cajas.map(c => c[3]))],
      downloads: Object.fromEntries(['geojson', 'kml', 'shp'].map(f => [f, `/api/v1/public/risks/weather-warnings/${a.id}/maps/${i + 1}/download?format=${f}`])),
      departments: ds.map((f, k) => { const [o, s, e, nn] = cajas[k]; return { id: String(f.properties.CODDEP).padStart(2, '0'), name: f.properties.DEPARTAMEN, boundingBox: [s, o, nn, e], provinces: [] }; }) };
  });
  return sobre({ legends: leyendas, weatherWarning: { ...publico(a), numberTitle: `Aviso N° ${a.number}`, description: `${a.title.toLowerCase()} (aviso de prueba).`,
    publicationDate: a.emissionDate, startDate: `${largo(a._ini)} a las 00:00 horas`, endDate: `${largo(a._fin)} a las 23:59 horas`, maps } });
}

export function poligonos(idAviso, mapa) {
  const a = todos().find(x => x.id === idAviso) ?? todos()[0];
  const niveles = a._dias[mapa - 1] ?? {};
  return { type: 'FeatureCollection', features: Object.entries(niveles).map(([cod, n]) => {
    const f = dep(cod);
    return f && { type: 'Feature', properties: { nivel: `Nivel ${n}`, nro_aviso: a.number, nro_mapa: mapa }, geometry: f.geometry };
  }).filter(Boolean) };
}

/* ---------- observaciones en tiempo real: una estación de PRUEBA por zona, con la hora en punto actual ---------- */
const RUMBOS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
export function observaciones() {
  const ahora = new Date(Date.now() - 5 * 3600e3);
  const hora = ahora.getUTCHours(), dia = ahora.toISOString().slice(0, 10);
  const momento = `${dia}T${String(hora).padStart(2, '0')}:00:00-05:00`;
  // Ciclo del día: mínima al amanecer (6 h), máxima a las 14 h.
  const fase = x => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, (x - 6) / 8)))) / 2;
  return sobre(ZONAS.map(([nombre, , lat, lon, region], i) => {
    const c = CLIMA[region], t = h => +(c.min + (c.max - c.min) * fase(h) + ((i % 3) - 1) * .4).toFixed(1);
    const dir = (i * 47) % 360, sinDato = i % 11 === 7;
    return {
      stationCode: 'PRUEBA' + String(i + 1).padStart(2, '0'), stationName: 'Estación de prueba ' + nombre.toLowerCase().replace(/(^|[\s/])\S/g, s => s.toUpperCase()),
      lat: +(lat + .03).toFixed(5), lon: +(lon - .02).toFixed(5), altitude: 100 + i * 97, observedAt: momento,
      temperature: sinDato ? null : t(hora), maxTemperatureToday: t(Math.min(hora, 14)), minTemperatureToday: t(6),
      humidity: sinDato ? null : 55 + (i * 7) % 40, precipitation: region === 'selva' || region === 'sierra' ? +((i % 4) * .6).toFixed(1) : 0,
      windSpeed: +(3 + (i * 5) % 22).toFixed(1), windDirection: dir, windDirectionName: RUMBOS[Math.round(dir / 22.5) % 16],
    };
  }));
}

/* ---------- serie de una estación: lecturas horarias de PRUEBA que terminan en su última observación ---------- */
// Ciclo diario alrededor de la última lectura, un hueco de 3 h y algunas marcas M, para ver cómo los dibuja el portal.
export function serieSintetica(est, horas) {
  const fin = Date.parse(est.observedAt), desde = fin - horas * 3600e3, pts = [];
  const iso = t => new Date(t - 5 * 3600e3).toISOString().slice(0, 19) + '-05:00';
  const t0 = est.temperature ?? 15, h0 = est.humidity ?? 70, v0 = est.windSpeed ?? 8;
  const hora = t => new Date(t - 5 * 3600e3).getUTCHours() + new Date(t).getUTCMinutes() / 60;
  const ciclo = t => Math.cos((hora(t) - 14) / 24 * 2 * Math.PI);
  let k = 0;
  for (let t = Math.ceil(desde / 3600e3) * 3600e3; t <= fin; t += 3600e3, k++) {
    if ((fin - t) / 3600e3 >= 9 && (fin - t) / 3600e3 < 12) continue;
    const c = ciclo(t) - ciclo(fin), dir = ((est.windDirection ?? 180) + k * 13) % 360;
    const malo = k % 17 === 5;
    pts.push({
      observedAt: iso(t), temperature: +(t0 + 5 * c).toFixed(1), humidity: Math.max(5, Math.min(100, Math.round(h0 - 18 * c))),
      precipitation: k % 9 === 3 ? +((k % 4) * .7 + .2).toFixed(1) : 0, windSpeed: +Math.max(0, v0 + 4 * Math.sin(k / 3)).toFixed(1),
      windDirection: dir, windDirectionName: RUMBOS[Math.round(dir / 22.5) % 16],
      quality: { temperature: malo ? 'M' : 'B', humidity: 'B', precipitation: 'B', windSpeed: 'B', windDirection: 'B' }, checks: [],
    });
  }
  return { stationCode: est.stationCode, stationName: est.stationName, lat: est.lat, lon: est.lon, altitude: est.altitude,
    from: iso(desde), to: iso(fin), points: pts };
}
