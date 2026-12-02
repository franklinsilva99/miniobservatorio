/** Tipos de la API pública (mismo contrato y envoltura que servicios.senamhi.gob.pe/api). */

export interface Respuesta<T> {
  status: boolean;
  message: string;
  data: T | null;
  trace: string | null;
  validations: unknown;
}

/** code: 0 sin nivel, 1 normal, 2 moderada, 3 fuerte, 4 extrema; colores oficiales del observatorio. */
export interface Nivel {
  code: number;
  name: string;
  colorBackground: string;
  colorText: string;
}

export interface Umbrales { yellow: number | null; orange: number | null; red: number | null; }

export interface AvisoPublico {
  id: number;
  number: number;
  title: string;
  status: 'Vigente' | 'Finalizado';
  startDate: string;
  endDate: string;
  emissionDate: string;
  stationCode: string;
  stationName: string;
  level: Nivel;
  term: string | null;
  waterBody: string | null;
  department: string | null;
  zoneCode: string | null;
  zoneName: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface AvisoDetalle {
  id: number;
  number: number;
  title: string;
  level: Nivel;
  waterBody: string | null;
  stationName: string | null;
  department: string | null;
  province: string | null;
  district: string | null;
  variable: Variable;
  unit: string | null;
  direction: 'AVENIDA' | 'VACIANTE' | null;
  lastReading: { value: number | null; date: string | null } | null;
  /** Entre los dos últimos datos de la serie del aviso. */
  trend: Tendencia | null;
  redThreshold: number | null;
  /** Umbrales con que se emitió: franjas del hidrograma. */
  thresholds: Umbrales | null;
  emissionDate: string | null;
  startDate: string | null;
  endDate: string | null;
  term: string | null;
  description: string[];
  hazard: string | null;
  /** Peligro de cada nivel (moderada, fuerte, extrema) para el selector de la página del aviso. */
  levels: { level: Nivel; danger: string }[];
  recommendation: string | null;
  /** Fin del eje del hidrograma (23:00 del día de inicio, como PHISIS): deja ver el tramo sin datos nuevos. */
  axisEnd: string | null;
  series: { date: string; value: number | null }[];
  populatedCenters: { name: string; district: string | null; province: string | null; department: string | null;
    latitude: number | null; longitude: number | null }[];
}

export type Variable = 'LEVEL' | 'FLOW';
export type Escala = 'HOURLY' | 'DAILY';
export type Transmision = 'UP_TO_DATE' | 'DELAYED' | 'NO_DATA';
export type Tendencia = 'RISING' | 'SLIGHT_RISE' | 'STABLE' | 'SLIGHT_FALL' | 'FALLING';

/** Último dato: state es el estado frente a los umbrales de la variable principal (caudal o, si no, nivel). */
export interface Lectura {
  date: string;
  level: number | null;
  flow: number | null;
  trend: Tendencia | null;
  anomaly: number | null;
  normalFlow: number | null;
  direction: 'AVENIDA' | 'VACIANTE' | null;
  thresholds: Umbrales | null;
  state: Nivel | null;
}

export interface EstacionPublica {
  stationCode: string;
  stationName: string;
  waterBodyType: string | null;
  waterBody: string | null;
  hydrographicRegion: string | null;
  department: string | null;
  province: string | null;
  district: string | null;
  zoneCode: string | null;
  zoneName: string | null;
  latitude: number | null;
  longitude: number | null;
  variables: Variable[];
  condition: Nivel;
  lastReadingDate: string | null;
  transmission: Transmision;
  reading: Lectura | null;
}

export interface Percentiles { p10: number | null; p25: number | null; p50: number | null; p75: number | null; p90: number | null; }

export interface PuntoHidrograma {
  date: string;
  value?: number | null;
  min?: number | null;
  max?: number | null;
  historicalMean?: number | null;
  previousYear?: number | null;
  percentiles?: Percentiles | null;
}

export interface HidrogramaPublico {
  stationCode: string;
  stationName: string;
  waterBody: string | null;
  direction: 'AVENIDA' | 'VACIANTE' | null;
  variable: Variable;
  unit: string;
  scale: Escala;
  from: string;
  to: string;
  thresholds: Umbrales | null;
  points: PuntoHidrograma[];
}

export interface PronosticoPublico {
  stationCode: string;
  stationName: string;
  waterBody: string | null;
  department: string | null;
  zoneCode: string | null;
  zoneName: string | null;
  latitude: number | null;
  longitude: number | null;
  /** m3/s o m; null si la estación no tiene emisión. */
  unit: string | null;
  /** null: estación habilitada sin emisión. */
  issueDate: string | null;
  endDate: string | null;
  current: boolean;
  /** El más grave de sus días (0 sin emisión). */
  level: Nivel;
  /** Promedio de los modelos y nivel de cada día pronosticado. */
  days: DiaPronosticado[];
}

export interface DiaPronosticado { date: string; mean: number | null; level: Nivel; }

export interface SeriePronostico {
  stationCode: string;
  stationName: string;
  variable: Variable;
  unit: string;
  direction: 'AVENIDA' | 'VACIANTE' | null;
  thresholds: Umbrales | null;
  points: { date: string; observed: number | null; mean: number | null; min: number | null; max: number | null; level: number | null }[];
}
