/* Reporte PDF de monitoreo hidrológico (como el del observatorio): resumen, mapa de estados, estaciones sobre umbral y
   estado de toda la red por dirección zonal. */
import type { TableCell } from 'pdfmake/interfaces';
import { HidroService, estado } from '../../core/hidro.service';
import { marcadorEstacion, sinNulos, valorPrincipal } from '../../core/marcadores';
import { EstacionPublica } from '../../core/modelo';
import { mapaPeru } from '../../ui/mapa-imagen';
import {
  celdaNivel, datos, descargarReporte, fechaEmitido, fechaHora, mapa, nota, porZonal, seccion, sello, tabla,
} from '../../ui/reporte-pdf';
import { NIVELES, TENDENCIA, fmt, leerFecha } from '../../ui/util';

const TODAS = 'Todas las direcciones zonales';

export async function descargarReporteMonitoreo(H: HidroService): Promise<void> {
  const ahora = new Date(), estaciones = H.estaciones();
  const imagen = await mapaPeru(sinNulos(estaciones.map(marcadorEstacion))).catch(() => null);
  const cuenta = (n: number) => H.porEstado().find(x => x.n === n)?.c ?? 0;
  const alto = H.caudalMasAlto(), sobre = H.sobreUmbral();
  const estadoCelda = (e: EstacionPublica): TableCell => {
    const n = estado(e);
    return n ? celdaNivel(NIVELES[n].color, NIVELES[n].bg, NIVELES[n].tx) : { text: 'Sin dato', color: '#64748b' };
  };
  const ultimo = (e: EstacionPublica) => fechaHora(leerFecha(e.reading?.date));

  await descargarReporte({
    archivo: `SENAMHI_MONITOREO_HIDROLOGICO_${sello(ahora)}`,
    producto: 'Monitoreo hidrológico',
    titulo: 'Monitoreo hidrológico',
    subtitulo: `Estaciones · ${TODAS}`,
    banda: `Reporte · ${estaciones.length} estaciones`,
    emitido: fechaEmitido(ahora),
    etiqueta: sobre.length ? { texto: `${sobre.length} sobre umbral`, bg: '#dc2626', tx: '#ffffff' } : null,
    contenido: [
      seccion(1, 'Resumen'),
      datos([
        { t: 'Actualizado', v: fechaHora(H.datos.estaciones.recibido()) },
        { t: 'Última lectura de la red', v: fechaHora(H.ultimaLectura()) },
        { t: 'Dirección zonal', v: TODAS },
        { t: 'Estaciones', v: String(estaciones.length) },
        { t: 'Con dato reciente', v: String(H.conDato()) },
        { t: 'Sobre umbral', v: String(sobre.length) },
        { t: 'Estado rojo', v: String(cuenta(4)) },
        { t: 'Estado naranja', v: String(cuenta(3)) },
        { t: 'Estado amarillo', v: String(cuenta(2)) },
        { t: 'Estado normal', v: String(cuenta(1)) },
        { t: 'Sin dato reciente', v: String(cuenta(0)) },
        { t: 'Caudal más alto del reporte', v: alto ? `${fmt(alto.reading!.flow)} m³/s · ${alto.stationName}` : '—' },
      ]),
      mapa(seccion(2, 'Estado de las estaciones'), imagen, [
        ...[4, 3, 2, 1].map(n => ({ texto: `${NIVELES[n].color} (${cuenta(n)})`, color: NIVELES[n].bg })),
        { texto: `Sin dato reciente (${cuenta(0)})`, color: '#ffffff', forma: 'vacio' as const },
      ]),
      seccion(3, 'Estaciones sobre umbral'),
      sobre.length
        ? tabla(['Estación', 'Dirección zonal', 'Cuerpo de agua', 'Estado', 'Lectura', 'Último dato'],
          sobre.map(e => [e.stationName, e.zoneName ?? '—', [e.waterBodyType, e.waterBody].filter(Boolean).join(' '), estadoCelda(e),
            valorPrincipal(e) ?? '—', ultimo(e)]), ['*', 96, '*', 50, 70, 92], [4])
        : nota('Ninguna estación supera sus umbrales con su último dato.'),
      seccion(4, 'Estado de la red'),
      tabla(['Estación', 'Dirección zonal', 'Estado', 'Lectura', 'Tendencia', 'Último dato'],
        [...estaciones].sort(porZonal).map(e => [e.stationName, e.zoneName ?? '—', estadoCelda(e), valorPrincipal(e) ?? '—',
          e.reading?.trend ? TENDENCIA[e.reading.trend].texto : '—', ultimo(e)]), ['*', 96, 50, 74, 66, 92], [3]),
      seccion(5, 'Notas'),
      nota('Información en tiempo casi real, sujeta a revisión y validación. El estado de cada estación resulta de comparar su último '
        + 'dato (caudal o, si no tiene, nivel) con sus umbrales amarillo, naranja y rojo; sin umbrales definidos figura como normal.'),
      seccion(6, 'Procedencia del dato'),
      datos([
        { t: 'Entidad emisora', v: 'SENAMHI' },
        { t: 'Sistema de origen', v: 'PHISIS · Plataforma Hidrológica de Información Sistematizada e Integrada del SENAMHI' },
        { t: 'Producto', v: 'Monitoreo hidrológico' },
        { t: 'Ámbito del reporte', v: TODAS },
        { t: 'Canal de difusión', v: 'Portal de Contingencia del SENAMHI' },
        { t: 'Visor en línea', v: location.origin + location.pathname },
      ]),
    ],
  });
}
