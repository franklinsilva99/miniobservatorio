import { Marcador } from '../ui/mapa';
import { estilo, fmt, titulo, unidad } from '../ui/util';
import { estado } from './hidro.service';
import { AvisoPublico, EstacionPublica, PronosticoPublico } from './modelo';

/** Valor principal de la lectura: caudal si existe, si no nivel. */
export function valorPrincipal(e: EstacionPublica): string | null {
  const r = e.reading;
  if (!r) return null;
  return r.flow != null ? `${fmt(r.flow)} m³/s` : r.level != null ? `${fmt(r.level)} m` : null;
}

export const marcadorEstacion = (e: EstacionPublica): Marcador | null => e.latitude == null || e.longitude == null ? null : {
  id: 'e-' + e.stationCode, lat: e.latitude, lon: e.longitude, forma: 'punto', fondo: estilo(estado(e)).bg,
  apagado: estado(e) === 0, valor: valorPrincipal(e) ?? undefined,
  titulo: `${titulo(e.stationName)} · ${titulo(e.waterBodyType)} ${titulo(e.waterBody)} · ${estilo(estado(e)).color}`,
};

export const marcadorAviso = (a: AvisoPublico): Marcador | null => a.latitude == null || a.longitude == null ? null : {
  id: 'a-' + a.id, lat: a.latitude, lon: a.longitude, forma: 'aviso', fondo: estilo(a.level).bg,
  titulo: `${titulo(a.stationName)} · Aviso N° ${a.number} · ${a.level.name}`,
};

export const marcadorPronostico = (p: PronosticoPublico): Marcador | null => p.latitude == null || p.longitude == null ? null : {
  id: 'p-' + p.stationCode, lat: p.latitude, lon: p.longitude, forma: 'pronostico', fondo: estilo(p.level).bg,
  titulo: `${titulo(p.stationName)} · Pronóstico ${p.level.name}`,
};

export const sinNulos = <T>(xs: (T | null)[]) => xs.filter((x): x is T => x != null);
export { unidad };
