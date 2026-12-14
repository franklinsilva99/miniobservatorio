/* Reportes en PDF con el formato de los del observatorio: logos, título rojo, franja con el número de estaciones o del
   aviso, secciones numeradas, tablas de encabezado azul y pie con número de página. Se arman en el navegador con pdfmake
   (MIT), que se carga recién al pedir el primer reporte; el archivo se descarga directo en cualquier navegador. */
import type { Column, Content, ContentTable, ContentText, TableCell, TDocumentDefinitions, TVirtualFileSystem } from 'pdfmake/interfaces';
import type { ImagenMapa } from './mapa-imagen';

const TZ = { timeZone: 'America/Lima' } as const;
const AZUL = '#0047bb', ROJO = '#c8102e', TINTA = '#1f2937', SUAVE = '#64748b', LINEA = '#cbd5e1';
/** Ancho útil de la página A4 (595 pt) con márgenes de 40 pt. */
export const ANCHO_PAGINA = 515;

/** Etiqueta de color de la franja: «9 SOBRE UMBRAL», «NIVEL EXTREMA». */
export interface Etiqueta { texto: string; bg: string; tx: string; }
export interface FilaDato { t: string; v: string; }

export interface Reporte {
  /** Nombre del archivo sin «.pdf». */
  archivo: string;
  /** Producto en el pie de página: «Monitoreo hidrológico». */
  producto: string;
  titulo: string;
  subtitulo: string;
  banda: string;
  emitido: string;
  etiqueta?: Etiqueta | null;
  contenido: Content[];
}

/* ---------- fechas como el observatorio ---------- */

/** «4 de diciembre de 2026 a las 9:15 a. m.» */
export const generadoEl = (d: Date) => `${d.toLocaleDateString('es-PE', { ...TZ, day: 'numeric', month: 'long', year: 'numeric' })} a las ${
  d.toLocaleTimeString('es-PE', { ...TZ, hour: 'numeric', minute: '2-digit', hour12: true })}`;
/** «04 de diciembre de 2026» */
export const fechaEmitido = (d: Date) => d.toLocaleDateString('es-PE', { ...TZ, day: '2-digit', month: 'long', year: 'numeric' });
/** «02/12/2026, 11:17 a. m.» */
export const fechaHora = (d: Date | null) => d ? d.toLocaleString('es-PE', { ...TZ, day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hour12: true }) : '—';
/** «viernes, 27 de noviembre de 2026 a las 06:00 horas» */
export const fechaHoras = (d: Date | null) => d ? `${d.toLocaleDateString('es-PE', { ...TZ, weekday: 'long', day: '2-digit', month: 'long',
  year: 'numeric' })} a las ${d.toLocaleTimeString('es-PE', { ...TZ, hour: '2-digit', minute: '2-digit', hour12: false })} horas` : '—';
/** «2026-12-02» → «02/12/2026». */
export const isoADia = (t: string | null | undefined) => t ? `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)}` : '—';
/** «20261204» para el nombre del archivo. */
export const sello = (d: Date) => d.toLocaleDateString('en-CA', TZ).replaceAll('-', '');

/** Orden del observatorio: por dirección zonal (01, 02… 13) y luego por nombre. */
export const porZonal = <T extends { zoneCode: string | null; stationName: string }>(a: T, b: T) =>
  (a.zoneCode ?? '99').localeCompare(b.zoneCode ?? '99', undefined, { numeric: true }) || a.stationName.localeCompare(b.stationName);

/* ---------- bloques del reporte ---------- */

/** Título de sección numerado y subrayado; no queda suelto al pie de una página (ver pageBreakBefore). */
export const seccion = (n: number, titulo: string): Content => ({
  stack: [
    { text: `${n}. ${titulo}`.toUpperCase(), bold: true, fontSize: 10.5, color: AZUL },
    { canvas: [{ type: 'line', x1: 0, y1: 3, x2: ANCHO_PAGINA, y2: 3, lineWidth: 0.6, lineColor: LINEA }] },
  ],
  margin: [0, 14, 0, 7], headlineLevel: 1,
});

/** Tabla de dos columnas (dato · valor) del resumen y de la procedencia. */
export const datos = (filas: FilaDato[]): Content => ({
  table: { dontBreakRows: true, widths: ['32%', '*'], body: filas.map(f => [{ text: f.t, bold: true, fillColor: '#f8fafc' }, f.v]) },
  layout: rejilla(5, 4),
});

/** Celda con el color de un nivel (estado, umbral pronosticado). */
export const celdaNivel = (texto: ContentText['text'], bg: string, tx: string): TableCell =>
  bg === 'transparent' || bg === '#ffffff' ? { text: texto } : { text: texto, fillColor: bg, color: tx, bold: true, alignment: 'center' };

/** Tabla de encabezado azul que se repite en cada página. derecha: índices de columnas numéricas (celdas de texto). */
export function tabla(encabezado: string[], filas: TableCell[][], anchos: (string | number)[], derecha: number[] = []): ContentTable {
  const cab = encabezado.map((t, i): TableCell => ({ text: t, bold: true, color: '#ffffff', fillColor: AZUL,
    alignment: derecha.includes(i) ? 'right' : 'left' }));
  const cuerpo = filas.map(f => f.map((c, i): TableCell => derecha.includes(i) && typeof c === 'string' ? { text: c, alignment: 'right' } : c));
  return { table: { headerRows: 1, dontBreakRows: true, widths: anchos, body: [cab, ...cuerpo] }, layout: rejilla(4, 3) };
}

const rejilla = (h: number, v: number) => ({
  hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => LINEA, vLineColor: () => LINEA,
  paddingLeft: () => h, paddingRight: () => h, paddingTop: () => v, paddingBottom: () => v,
});

export const parrafo = (texto: string): Content => ({ text: texto, alignment: 'justify', lineHeight: 1.3, margin: [0, 0, 0, 6] });
export const nota = (texto: string): Content => ({ text: texto, color: SUAVE, fontSize: 8, lineHeight: 1.3, margin: [0, 2, 0, 4] });

/** Recuadro verde de la recomendación del aviso. */
export const recuadro = (titulo: string, texto: string): Content => ({
  table: { widths: ['*'], body: [[{ stack: [{ text: titulo.toUpperCase(), bold: true, fontSize: 7.5, color: '#166534', margin: [0, 0, 0, 3] }, texto],
    fillColor: '#f0fdf4' }]] },
  layout: { hLineColor: () => '#86efac', vLineColor: () => '#86efac', hLineWidth: () => 0.8, vLineWidth: () => 0.8,
    paddingLeft: () => 9, paddingRight: () => 9, paddingTop: () => 7, paddingBottom: () => 7 },
  margin: [0, 4, 0, 0],
});

/** Elemento de leyenda: círculo de color (borde punteado si no tiene dato) o cuadro. */
export interface ItemLeyenda { texto: string; color: string; forma?: 'circulo' | 'cuadro' | 'vacio'; }

/** Leyenda centrada en una línea. */
export function leyenda(items: ItemLeyenda[]): Content {
  const simbolo = (i: ItemLeyenda): Column => ({
    canvas: [i.forma === 'cuadro'
      ? { type: 'rect', x: 0, y: 1, w: 9, h: 9, color: i.color, lineColor: '#64748b', lineWidth: 0.5 }
      : { type: 'ellipse', x: 4.5, y: 5.5, r1: 4.5, r2: 4.5, color: i.forma === 'vacio' ? '#ffffff' : i.color, lineColor: '#475569',
        lineWidth: 0.6, ...(i.forma === 'vacio' ? { dash: { length: 1.5 } } : {}) }],
    width: 9,
  });
  return {
    columns: [{ text: '', width: '*' }, ...items.flatMap((i): Column[] => [simbolo(i), { text: i.texto, width: 'auto', margin: [3, 0, 12, 0] }]),
      { text: '', width: '*' }],
    columnGap: 0, margin: [0, 6, 0, 0], fontSize: 8,
  };
}

/**
 * Sección del mapa: título, imagen al ancho de la página (o hasta el alto indicado) y leyenda, siempre juntos en una
 * página. Si no se pudo dibujar, una nota.
 */
export function mapa(titulo: Content, img: ImagenMapa | null, items: ItemLeyenda[], altoMax = 560): Content {
  if (!img) return [titulo, nota('No se pudo generar el mapa en este equipo; el resto del reporte está completo.')];
  const ancho = Math.min(ANCHO_PAGINA, altoMax * img.ancho / img.alto);
  return { stack: [titulo, { image: img.url, width: ancho, alignment: 'center' }, leyenda(items)], unbreakable: true };
}

/* ---------- documento ---------- */

/** Arma y descarga el PDF. Los logos y pdfmake se cargan una vez y quedan en memoria. */
export async function descargarReporte(r: Reporte): Promise<void> {
  const [pdfMake, logos] = await Promise.all([libreria(), cargarLogos()]);
  const generado = new Date();
  const pie = `SENAMHI · ${r.producto} · Documento generado el ${generadoEl(generado)}`;
  const doc: TDocumentDefinitions = {
    pageSize: 'A4', pageMargins: [40, 36, 40, 54],
    info: { title: r.archivo, author: 'SENAMHI', subject: r.producto, creator: 'Portal de Contingencia del SENAMHI' },
    defaultStyle: { font: 'Roboto', fontSize: 8.5, color: TINTA, lineHeight: 1.15 },
    footer: (pagina, paginas) => ({
      margin: [40, 10, 40, 0], fontSize: 7, color: SUAVE,
      stack: [
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: ANCHO_PAGINA, y2: 0, lineWidth: 0.6, lineColor: LINEA }], margin: [0, 0, 0, 4] },
        { columns: [{ text: pie, width: '*' }, { text: `Página ${pagina} de ${paginas}`, width: 'auto' }] },
        'Documento generado automáticamente a partir de la información oficial vigente. Ante discrepancia, prevalece lo publicado por el SENAMHI.',
      ],
    }),
    /* Un título de sección en el último sexto de la página pasa a la siguiente junto con su contenido. */
    pageBreakBefore: nodo => nodo.headlineLevel === 1 && nodo.startPosition.verticalRatio > 0.84,
    content: [cabecera(r, logos), ...r.contenido],
  };
  await pdfMake.createPdf(doc).download(`${r.archivo}.pdf`);
}

function cabecera(r: Reporte, logos: Logos): Content[] {
  const e = r.etiqueta;
  return [
    { columns: [{ image: logos.minam, width: 150 }, { text: '', width: '*' }, { image: logos.senamhi, width: 92 }], margin: [0, 0, 0, 10] },
    { canvas: [{ type: 'rect', x: 0, y: 0, w: ANCHO_PAGINA * 0.28, h: 2.6, color: '#f5c400' },
      { type: 'rect', x: ANCHO_PAGINA * 0.28, y: 0, w: ANCHO_PAGINA * 0.72, h: 2.6, color: AZUL }] },
    { text: 'MINISTERIO DEL AMBIENTE · SERVICIO NACIONAL DE METEOROLOGÍA E HIDROLOGÍA DEL PERÚ', fontSize: 7.5, color: SUAVE, margin: [0, 10, 0, 3] },
    { text: r.titulo.toUpperCase(), fontSize: 19, bold: true, color: ROJO },
    { text: r.subtitulo, fontSize: 10, color: SUAVE, margin: [0, 2, 0, 10] },
    {
      table: { widths: ['auto', '*', 'auto'], body: [[
        { text: r.banda.toUpperCase(), bold: true, fontSize: 10.5 },
        { text: `Emitido: ${r.emitido}`, color: SUAVE, margin: [8, 1, 0, 0] },
        e ? { text: e.texto.toUpperCase(), bold: true, noWrap: true, color: e.tx, fillColor: e.bg, margin: [6, 1, 6, 1] } : { text: '' },
      ]] },
      layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: (i: number) => i === 0 ? 10 : 4, paddingRight: (i: number) => i === 2 ? 10 : 4,
        paddingTop: () => 8, paddingBottom: () => 8, fillColor: () => '#f1f5f9' },
    },
  ];
}

/* ---------- recursos ---------- */

type PdfMake = typeof import('pdfmake/build/pdfmake');
let pdfmake: Promise<PdfMake> | null = null;

function libreria(): Promise<PdfMake> {
  return pdfmake ??= Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')]).then(([m, f]) => {
    /* Paquetes CommonJS: el objeto llega en «default». */
    const p = ((m as unknown as { default?: PdfMake }).default ?? m) as PdfMake;
    p.addVirtualFileSystem((f as unknown as { default?: TVirtualFileSystem }).default ?? (f as unknown as TVirtualFileSystem));
    return p;
  }).catch(e => { pdfmake = null; throw e; });
}

interface Logos { minam: string; senamhi: string; }
let logos: Promise<Logos> | null = null;

/** Logos del portal en data URL; el SVG del SENAMHI se pasa a PNG con buena resolución. */
function cargarLogos(): Promise<Logos> {
  return logos ??= Promise.all([comoDataUrl('img/logo-minam.jpg'), svgAPng('img/logo-senamhi.svg', 460)])
    .then(([minam, senamhi]) => ({ minam, senamhi })).catch(e => { logos = null; throw e; });
}

async function comoDataUrl(ruta: string): Promise<string> {
  const b = await (await fetch(new URL(ruta, document.baseURI))).blob();
  return new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = mal; r.readAsDataURL(b); });
}

async function svgAPng(ruta: string, ancho: number): Promise<string> {
  const img = new Image();
  img.src = new URL(ruta, document.baseURI).href;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = Math.round(ancho * img.naturalHeight / img.naturalWidth);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

/** Hidrograma SVG del portal listo para el PDF: los estilos de sus clases pasan a atributos. */
export function svgParaPdf(svg: string): string {
  return svg
    .replace(/ width="100%"/, '').replace(/ role="img"| aria-label="[^"]*"| class="grafico"/g, '')
    .replaceAll('class="g-eje"', 'fill="#475569" font-size="10"')
    .replaceAll('class="g-grid"', 'stroke="#e2e8f0" stroke-width="1"')
    .replaceAll('class="g-corte"', 'stroke="#94a3b8" stroke-width="1" stroke-dasharray="4 3"')
    .replaceAll('class="g-umbral"', 'font-size="10" font-weight="bold"')
    .replaceAll('class="g-rot"', 'fill="#1f2937" font-size="9"');
}
