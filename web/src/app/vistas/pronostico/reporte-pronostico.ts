/* Reporte PDF del pronóstico hidrológico diario (como el del observatorio): resumen del día del mapa, mapa del nivel
   pronosticado y tabla de cada estación con su valor y nivel en todos los días. */
import type { TableCell } from 'pdfmake/interfaces';
import { PronosticoPublico } from '../../core/modelo';
import type { Marcador } from '../../ui/mapa';
import { mapaPeru } from '../../ui/mapa-imagen';
import {
  datos, descargarReporte, fechaEmitido, fechaHora, isoADia, leyenda, mapa, nota, porZonal, seccion, sello, tabla,
} from '../../ui/reporte-pdf';
import { NIVELES, fmt, unidad } from '../../ui/util';
import { FilaDia } from './pronostico-dia';

const TODAS = 'Todas las direcciones zonales';

/** Lo que muestra la página de pronóstico en el día elegido. */
export interface DatosPronostico {
  todas: PronosticoPublico[];
  dias: string[];
  /** Día del mapa (aaaa-mm-dd). */
  dia: string | null;
  filas: FilaDia[];
  marcadores: Marcador[];
  emision: string | null;
  caudalMasAlto: FilaDia | null;
  recibido: Date | null;
}

export async function descargarReportePronostico(p: DatosPronostico): Promise<void> {
  const ahora = new Date();
  const imagen = await mapaPeru(p.marcadores).catch(() => null);
  const cuenta = (n: number) => p.filas.filter(x => x.n === n).length;
  const sobre = cuenta(2) + cuenta(3) + cuenta(4), dia = isoADia(p.dia);
  const celda = (x: PronosticoPublico, d: string): TableCell => {
    const v = x.days.find(y => y.date === d), n = v ? v.level.code || 1 : 0;
    if (v?.mean == null) return { text: '—', alignment: 'right', color: '#94a3b8' };
    return n >= 2 ? { text: fmt(v.mean), alignment: 'right', bold: true, fillColor: NIVELES[n].bg, color: NIVELES[n].tx }
      : { text: fmt(v.mean), alignment: 'right' };
  };
  const anchoDia = Math.max(42, Math.min(70, 230 / Math.max(1, p.dias.length)));

  await descargarReporte({
    archivo: `SENAMHI_PRONOSTICO_HIDROLOGICO_${sello(ahora)}`,
    producto: 'Pronóstico hidrológico diario',
    titulo: 'Pronóstico hidrológico diario',
    subtitulo: `Emisión del ${isoADia(p.emision)} · ${TODAS}`,
    banda: `Reporte · ${p.todas.length} estaciones`,
    emitido: fechaEmitido(ahora),
    etiqueta: sobre ? { texto: `${sobre} sobre umbral el ${dia}`, bg: '#dc2626', tx: '#ffffff' } : null,
    contenido: [
      seccion(1, 'Resumen'),
      datos([
        { t: 'Fecha de emisión', v: isoADia(p.emision) },
        { t: 'Día pronosticado en el mapa', v: dia },
        { t: 'Dirección zonal', v: TODAS },
        { t: 'Estaciones con pronóstico', v: String(p.todas.length) },
        { t: 'Con pronóstico ese día', v: String(p.filas.filter(x => x.n > 0).length) },
        { t: 'Sobre algún umbral ese día', v: String(sobre) },
        { t: 'Nivel rojo', v: String(cuenta(4)) },
        { t: 'Nivel naranja', v: String(cuenta(3)) },
        { t: 'Nivel amarillo', v: String(cuenta(2)) },
        { t: 'Nivel normal', v: String(cuenta(1)) },
        { t: 'Caudal más alto ese día', v: p.caudalMasAlto ? `${fmt(p.caudalMasAlto.d!.mean)} m³/s · ${p.caudalMasAlto.p.stationName}` : '—' },
        { t: 'Actualizado', v: fechaHora(p.recibido) },
      ]),
      mapa(seccion(2, `Nivel pronosticado · ${dia}`), imagen, [
        ...[4, 3, 2, 1].map(n => ({ texto: `${NIVELES[n].color} (${cuenta(n)})`, color: NIVELES[n].bg })),
        { texto: `Sin pronóstico ese día (${cuenta(0)})`, color: '#ffffff', forma: 'vacio' as const },
      ]),
      seccion(3, 'Pronóstico por estación'),
      tabla(['Estación', 'Dirección zonal', 'Unidad', ...p.dias.map(d => isoADia(d).slice(0, 5))],
        [...p.todas].sort(porZonal).map(x => [x.stationName, x.zoneName ?? '—', unidad(x.unit) || '—', ...p.dias.map(d => celda(x, d))]),
        ['*', 96, 40, ...p.dias.map(() => anchoDia)], p.dias.map((_, i) => i + 3)),
      leyenda([2, 3, 4].map(n => ({ texto: NIVELES[n].color, color: NIVELES[n].bg, forma: 'cuadro' as const }))
        .concat({ texto: '— Sin pronóstico ese día', color: '#ffffff', forma: 'cuadro' as const })),
      seccion(4, 'Notas'),
      nota('El pronóstico se emite una vez al día y es referencial. Cada valor es el promedio de los modelos hidrológicos del último '
        + 'pronóstico de la estación; su color resulta de comparar el valor esperado con los umbrales amarillo, naranja y rojo.'),
      seccion(5, 'Procedencia del dato'),
      datos([
        { t: 'Entidad emisora', v: 'SENAMHI' },
        { t: 'Sistema de origen', v: 'PHISIS · Plataforma Hidrológica de Información Sistematizada e Integrada del SENAMHI' },
        { t: 'Producto', v: 'Pronóstico hidrológico diario' },
        { t: 'Ámbito del reporte', v: TODAS },
        { t: 'Canal de difusión', v: 'Portal de Contingencia del SENAMHI' },
        { t: 'Visor en línea', v: location.origin + location.pathname },
      ]),
    ],
  });
}
