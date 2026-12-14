/* Reporte PDF de un día de un aviso meteorológico, como el del observatorio: resumen, mapa del día con sus polígonos,
   niveles de peligro, días del aviso, ámbito territorial del día y procedencia del dato. */
import type { Content } from 'pdfmake/interfaces';
import { AvisoMeteoDetalle, MapaAvisoMeteo, PoligonosAviso } from '../../core/modelo-meteo';
import { mapaAviso } from '../../ui/mapa-imagen';
import { celdaNivel, datos, descargarReporte, FilaDato, mapa, recuadro, seccion, tabla } from '../../ui/reporte-pdf';

export interface DatosAvisoMeteo {
  d: AvisoMeteoDetalle;
  dia: MapaAvisoMeteo;
  poligonos: PoligonosAviso | null;
}

/** «mar. 15» → «MAR_15» para el nombre del archivo. */
const paraArchivo = (t: string) => t.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').toUpperCase();

export async function descargarReporteAvisoMeteo({ d, dia, poligonos }: DatosAvisoMeteo): Promise<void> {
  const a = d.weatherWarning;
  const imagen = poligonos ? await mapaAviso(poligonos).catch(() => null) : null;
  const provincias = dia.departments.reduce((s, x) => s + x.provinces.length, 0);
  const horario = (m: MapaAvisoMeteo) => `${m.startHour} a ${m.endHour}`;
  const leyendas = [...d.legends].sort((x, y) => x.code - y.code);
  const recomendacion = d.legends.find(l => l.code === dia.level.code)?.advice;
  const origen = location.origin;
  let n = 0;
  const sec = (texto: string) => seccion(++n, texto);

  const resumen: FilaDato[] = [
    { t: 'Ámbito del informe', v: 'Nacional' },
    { t: 'Día retratado', v: `${dia.title} · ${dia.date}` },
    { t: 'Horario', v: horario(dia) },
    { t: 'Nivel de peligro del día', v: dia.level.name },
    { t: 'Nivel máximo del aviso', v: a.level.name },
    { t: 'Departamentos alcanzados en el día', v: String(dia.departments.length) },
    { t: 'Provincias alcanzadas en el día', v: String(provincias) },
    { t: 'Días del aviso', v: String(a.maps.length) },
    { t: 'Inicio de vigencia', v: a.startDate },
    { t: 'Fin de vigencia', v: a.endDate },
    ...(a.cancelled ? [{ t: 'Estado', v: 'Aviso cancelado' }] : dia.cancelled ? [{ t: 'Estado del día', v: 'Cancelado' }] : []),
  ];

  const contenido: Content[] = [
    sec('Resumen'), datos(resumen),
    ...(recomendacion ? [{ text: '', margin: [0, 6, 0, 0] } as Content, recuadro('Recomendación para el nivel vigente', recomendacion)] : []),
    { text: '', pageBreak: 'after' },
    mapa(sec(`Mapa del aviso · ${dia.title}`), imagen, leyendas.map(l => ({
      texto: l.code === dia.level.code ? `${l.name} (día)` : l.name, color: l.colorBackground, forma: 'cuadro' as const,
    })), imagen && imagen.alto > imagen.ancho ? 440 : 300),
    sec('Niveles de peligro, descripción y recomendación'),
    tabla(['Nivel', 'Días', 'Descripción del peligro', 'Recomendación'],
      leyendas.map(l => [celdaNivel(l.name, l.colorBackground, l.colorText), { text: String(a.maps.filter(m => m.level.code === l.code).length),
        alignment: 'center' }, l.danger, l.advice]),
      [70, 36, '*', '*']),
    sec('Días del aviso'),
    tabla(['Día', 'Fecha', 'Horario', 'Nivel', 'Dptos.'],
      a.maps.map(m => [{ text: m.title, bold: true }, m.cancelled ? `${m.date} (cancelado)` : m.date, horario(m),
        celdaNivel(m.level.name, m.level.colorBackground, m.level.colorText), { text: String(m.departments.length), alignment: 'center' }]),
      [52, '*', 110, 62, 40]),
    sec(`Ámbito territorial alcanzado · ${dia.title}`),
    tabla(['Departamento', 'Prov.', 'Provincias alcanzadas'],
      [...dia.departments].sort((x, y) => x.name.localeCompare(y.name, 'es')).map(x => [{ text: x.name, bold: true },
        { text: String(x.provinces.length), alignment: 'center' }, x.provinces.map(p => p.name).sort((p, q) => p.localeCompare(q, 'es')).join(', ')]),
      [110, 36, '*']),
    sec('Procedencia del dato y descargas'),
    datos([
      { t: 'Entidad emisora', v: 'SENAMHI' },
      { t: 'Producto', v: `Aviso meteorológico N.º ${a.number}` },
      { t: 'Título', v: a.title.toUpperCase() },
      { t: 'Fecha de emisión', v: a.emissionDate },
      { t: 'Vigencia', v: `${a.startDate} — ${a.endDate}` },
      { t: 'Mapa del día', v: String(dia.mapNumber) },
      { t: 'Polígonos (GeoJSON)', v: origen + dia.downloads.geojson },
      { t: 'Polígonos (KML)', v: origen + dia.downloads.kml },
      { t: 'Polígonos (Shapefile)', v: origen + dia.downloads.shp },
      { t: 'Visor en línea', v: origen + location.pathname },
    ]),
  ];

  await descargarReporte({
    archivo: `SENAMHI_Aviso_Meteorologico_${a.number}_${paraArchivo(dia.title)}`,
    producto: `Aviso meteorológico N.º ${a.number} · ${dia.title}`,
    titulo: 'Aviso meteorológico',
    subtitulo: 'Aviso meteorológico por evento peligroso · Ámbito nacional',
    banda: `Aviso N.º ${a.number}`,
    emitido: a.emissionDate,
    etiqueta: { texto: `Nivel ${a.level.name}`, bg: a.level.colorBackground, tx: a.level.colorText },
    contenido,
  });
}
