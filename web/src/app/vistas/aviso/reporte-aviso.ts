/* Reporte PDF de un aviso hidrológico (como el del observatorio): resumen, descripción y recomendación, mapa de la
   estación y sus centros poblados, hidrograma, últimas lecturas, niveles de peligro, áreas de afectación y procedencia. */
import type { Content } from 'pdfmake/interfaces';
import { AvisoDetalle, AvisoPublico } from '../../core/modelo';
import type { Marcador } from '../../ui/mapa';
import { Encuadre, mapaZona } from '../../ui/mapa-imagen';
import {
  ANCHO_PAGINA, FilaDato, celdaNivel, datos, descargarReporte, fechaHoras, leyenda, mapa, nota, parrafo, recuadro, seccion, svgParaPdf, tabla,
} from '../../ui/reporte-pdf';
import { TENDENCIA, fmt, leerFecha, leerIso, rio, titulo, unidad } from '../../ui/util';
import { COLOR_FRANJA, graficoAviso, registro } from '../avisos/hidrograma-aviso';

/** Lecturas de la tabla: las últimas del periodo (la serie completa está en el hidrograma). */
const LECTURAS = 24;

export interface DatosAviso {
  d: AvisoDetalle;
  publico: AvisoPublico | null;
  marcadores: Marcador[];
  encuadre: Encuadre | null;
}

export async function descargarReporteAviso({ d, publico, marcadores, encuadre }: DatosAviso): Promise<void> {
  const imagen = encuadre ? await mapaZona(encuadre, marcadores).catch(() => null) : null;
  const u = unidad(d.unit), variable = d.variable === 'FLOW' ? 'Caudal' : 'Nivel';
  const inicio = publico ? fechaHoras(leerFecha(publico.startDate)) : d.startDate ?? '—';
  const fin = publico ? fechaHoras(leerFecha(publico.endDate)) : d.endDate ?? '—';
  const emitido = publico?.emissionDate ?? d.emissionDate ?? '—';
  const conValor = (v: number | null | undefined) => v == null ? '—' : `${fmt(v)} ${u}`;
  const ubicacion = [d.district, d.province, d.department].filter(Boolean);
  const lecturas = d.series.filter(p => p.value != null).slice(-LECTURAS);
  const grafico = graficoAviso(d, 760, 300);
  const t = d.thresholds;
  let n = 0;
  const sec = (texto: string) => seccion(++n, texto);

  const resumen: FilaDato[] = [
    { t: 'Cuerpo de agua', v: rio(d.waterBody) },
    { t: 'Estación de monitoreo', v: d.stationName ?? '—' },
    { t: 'Ubicación', v: ubicacion.join(' · ') || '—' },
    { t: 'Dirección zonal', v: publico?.zoneName ?? '—' },
    { t: 'Nivel de peligro', v: d.level.name },
    { t: 'Estado del aviso', v: publico?.status ?? '—' },
    { t: 'Tendencia', v: d.trend ? TENDENCIA[d.trend].texto : '—' },
    { t: 'Última lectura', v: registro(d.lastReading?.date) },
    { t: `${variable} de la última lectura`, v: conValor(d.lastReading?.value) },
    { t: 'Umbral rojo', v: conValor(t?.red ?? d.redThreshold) },
    { t: 'Plazo del aviso', v: [d.term, titulo(d.direction)].filter(Boolean).join(' · ') || '—' },
    { t: 'Inicio de vigencia', v: inicio },
    { t: 'Fin de vigencia', v: fin },
    { t: 'Áreas potencialmente afectadas', v: String(d.populatedCenters.length) },
  ];

  const contenido: Content[] = [
    sec('Resumen'), datos(resumen), { text: '', margin: [0, 4, 0, 0] },
    ...d.description.map(parrafo),
    ...(d.recommendation ? [recuadro('Recomendación para el nivel vigente', d.recommendation)] : []),
  ];
  if (encuadre) {
    contenido.push(mapa(sec(`Mapa del aviso · ${d.stationName ?? ''}`), imagen, [
      { texto: `Estación ${d.stationName ?? ''}`, color: d.level.colorBackground },
      ...(d.populatedCenters.length ? [{ texto: `Centros poblados (${d.populatedCenters.length})`, color: '#1d4ed8', forma: 'cuadro' as const }] : []),
    ], 330));
  }
  if (grafico) {
    contenido.push(sec('Hidrograma'), {
      stack: [
        { svg: svgParaPdf(grafico.svg), width: ANCHO_PAGINA },
        leyenda([
          ...(t ? [{ texto: 'Umbral amarillo', color: COLOR_FRANJA.yellow, forma: 'cuadro' as const },
            { texto: 'Umbral naranja', color: COLOR_FRANJA.orange, forma: 'cuadro' as const },
            { texto: 'Umbral rojo', color: COLOR_FRANJA.red, forma: 'cuadro' as const }] : []),
          { texto: `${variable} (${u})`, color: '#1e3a8a' },
        ]),
        nota(`${variable} del ${rio(d.waterBody)} en ${u}${t ? ', con las bandas de umbral amarillo, naranja y rojo' : ''}.`),
      ],
      unbreakable: true,
    });
  }
  if (lecturas.length) {
    contenido.push(sec('Últimas lecturas de la estación'), nota(`Últimas ${lecturas.length} lecturas de la serie del aviso.`),
      tabla(['Fecha y hora', `${variable} (${u})`, 'Amarillo', 'Naranja', 'Rojo'],
        lecturas.map(p => [fechaHoras(leerIso(p.date)), { text: fmt(p.value), bold: true, alignment: 'right' }, fmt(t?.yellow), fmt(t?.orange), fmt(t?.red ?? d.redThreshold)]),
        ['*', 80, 60, 60, 60], [1, 2, 3, 4]));
  }
  if (d.levels.length) {
    contenido.push(sec('Niveles de peligro y descripción'), tabla(['Nivel', 'Descripción del peligro'],
      d.levels.map(l => [celdaNivel(l.level.code === d.level.code ? [l.level.name, { text: '\n(nivel vigente)', fontSize: 7 }] : l.level.name,
        l.level.colorBackground, l.level.colorText), l.danger]),
      [90, '*']));
  }
  if (d.populatedCenters.length) {
    contenido.push(sec('Potenciales áreas de afectación'), tabla(['Centro poblado', 'Distrito', 'Latitud', 'Longitud'],
      d.populatedCenters.map(c => [{ text: c.name, bold: true }, c.district ?? '—', fmt(c.latitude, 5), fmt(c.longitude, 5)]),
      ['*', '*', 70, 70], [2, 3]));
  }
  contenido.push(sec('Procedencia del dato'), datos([
    { t: 'Entidad emisora', v: 'SENAMHI' },
    { t: 'Producto', v: `Aviso hidrológico N.º ${d.number}` },
    { t: 'Título', v: d.title },
    { t: 'Fecha de emisión', v: emitido },
    { t: 'Vigencia', v: `${inicio} — ${fin}` },
    { t: 'Estación', v: d.stationName ?? '—' },
    { t: 'Coordenadas de la estación', v: publico?.latitude != null && publico.longitude != null
      ? `${fmt(publico.latitude, 5)}, ${fmt(publico.longitude, 5)}` : '—' },
    { t: 'Sistema de origen', v: 'PHISIS · Plataforma Hidrológica de Información Sistematizada e Integrada del SENAMHI' },
    { t: 'Visor en línea', v: location.origin + location.pathname },
  ]));

  await descargarReporte({
    archivo: `SENAMHI_Aviso_Hidrologico_${d.number}_${(d.stationName ?? '').normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}`,
    producto: `Aviso hidrológico N.º ${d.number} · ${d.stationName ?? ''}`,
    titulo: 'Aviso hidrológico',
    subtitulo: [rio(d.waterBody), `Estación ${d.stationName ?? ''}`, ubicacion.join(', ')].filter(Boolean).join(' · '),
    banda: `Aviso N.º ${d.number}`,
    emitido,
    etiqueta: { texto: `Nivel ${d.level.name}`, bg: d.level.colorBackground, tx: d.level.colorText },
    contenido,
  });
}
