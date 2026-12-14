/** Tipos de la API pública de meteorología (sistema de pronóstico de contingencia), con el formato del observatorio
 *  (servicios.senamhi.gob.pe/api/risks/weather-warnings). Ejemplos reales en tools/meteo-ejemplos. */
import type { FeatureCollection } from 'geojson';
import { Nivel } from './modelo';

/** Emitido: publicado y aún no empieza; Vigente: en curso; Finalizado: terminó (los recientes incluyen 30 días). */
export type EstadoAvisoMeteo = 'Emitido' | 'Vigente' | 'Finalizado';

export interface AvisoMeteo {
  /** UUID del sistema de meteorología (en el observatorio es un número). */
  id: string;
  number: number;
  year: number;
  title: string;
  status: EstadoAvisoMeteo;
  cancelled: boolean;
  /** «dd/MM/yyyy HH:mm horas», hora de Lima. */
  emissionDate: string;
  startDate: string;
  endDate: string;
  durationHours: number;
  level: Nivel;
}

/** Nivel de la leyenda con su peligro y recomendación. */
export interface LeyendaMeteo extends Nivel {
  danger: string;
  advice: string;
}

export interface ZonaAfectada {
  id: string;
  name: string;
  /** [sur, oeste, norte, este], como el observatorio. */
  boundingBox: [number, number, number, number] | null;
}

export interface DepartamentoAfectado extends ZonaAfectada {
  provinces: ZonaAfectada[];
}

/** Un día (mapa) del aviso. */
export interface MapaAvisoMeteo {
  id: string;
  /** Pestaña: «sáb. 12». */
  title: string;
  description: string | null;
  /** Fecha larga: «sábado, 12 de diciembre de 2026». */
  date: string;
  startHour: string;
  endHour: string;
  mapNumber: number;
  level: Nivel;
  finished: boolean;
  cancelled: boolean;
  /** [oeste, sur, este, norte]. */
  bbox: [number, number, number, number] | null;
  /** Rutas relativas al dominio (/api/v1/public/...). */
  downloads: { geojson: string; kml: string; shp: string };
  departments: DepartamentoAfectado[];
}

export interface AvisoMeteoDetalle {
  legends: LeyendaMeteo[];
  weatherWarning: Omit<AvisoMeteo, 'startDate' | 'endDate'> & {
    numberTitle: string;
    description: string | null;
    publicationDate: string;
    /** Fechas largas: «sábado, 12 de diciembre de 2026 a las 00:00 horas». */
    startDate: string;
    endDate: string;
    maps: MapaAvisoMeteo[];
  };
}

/** Polígonos de un día: una entidad por nivel; `n` (2 a 4) se agrega al leerlos. */
export type PoligonosAviso = FeatureCollection;

/** Pronóstico de una localidad, como Json_pron_SENAMHI.json del observatorio: valores como texto. */
export interface PronosticoMeteo {
  c_cod_zona: string;
  v_cod_dep: string;
  v_nom_zona: string;
  n_lat_sig: string;
  n_lon_sig: string;
  /** Ícono del primer día. */
  v_cod_icono: string;
  /** Publicación de la ronda: «dd/MM/yyyy». */
  d_fec_pron: string;
  pronostico: DiaMeteo[];
}

export interface DiaMeteo {
  /** aaaa-mm-dd */
  d_fec_diapron: string;
  n_tem_max: string;
  n_tem_min: string;
  v_cod_icono: string;
  v_des_pron: string;
}

/** Json_pron_dep.json del observatorio. */
export interface DepartamentoMeteo {
  cod_dep: string;
  cod_chr: string;
  nom_dep: string;
}

/** Imagen local del ícono oficial (001 → img/meteo-iconos/icon001.png). */
export const iconoMeteo = (codigo: string | null | undefined) => codigo ? `img/meteo-iconos/icon${codigo.padStart(3, '0')}.png` : null;

/** Última observación de una estación automática (GET /observations/latest): dato crudo de SIREDA, sin validar. */
export interface ObservacionMeteo {
  stationCode: string;
  stationName: string;
  lat: number;
  lon: number;
  altitude: number | null;
  /** ISO 8601 con -05:00 */
  observedAt: string;
  temperature: number | null;
  maxTemperatureToday: number | null;
  minTemperatureToday: number | null;
  /** % */
  humidity: number | null;
  /** mm/h */
  precipitation: number | null;
  /** km/h */
  windSpeed: number | null;
  /** grados */
  windDirection: number | null;
  windDirectionName: string | null;
  /** Suma de la lluvia válida de las últimas 24 h (mm). */
  precipitation24h?: number | null;
  /** Marca de SIREDA por variable (B, M o null); su significado aún no está confirmado: no se filtra. */
  quality?: CalidadMeteo;
  /** Controles simples que anularon algún valor, p. ej. «salto:temperature». */
  checks?: string[];
}

export type VariableObs = 'temperature' | 'humidity' | 'precipitation' | 'windSpeed' | 'windDirection';
export type CalidadMeteo = Partial<Record<VariableObs, string | null>>;

/** Lectura de la serie de una estación (GET /observations/stations/{código}/series?hours=). */
export interface PuntoObservacion {
  observedAt: string;
  temperature: number | null;
  humidity: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  windDirectionName: string | null;
  quality?: CalidadMeteo;
  checks?: string[];
}

export interface SerieObservacion {
  stationCode: string;
  stationName: string;
  lat: number;
  lon: number;
  altitude: number | null;
  from: string;
  to: string;
  points: PuntoObservacion[];
}
