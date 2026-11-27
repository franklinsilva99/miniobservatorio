/** Configuración del portal. La API se sirve desde el mismo dominio (nginx); en desarrollo, proxy.conf.json. */
export const CONFIG = {
  api: '/api',
  /** Cada cuánto se consultan avisos y estaciones (la API se refresca cada 60 s). */
  intervaloMs: 120_000,
  /** Espera máxima de cada petición. */
  timeoutMs: 10_000,
  institucion: {
    nombre: 'Servicio Nacional de Meteorología e Hidrología del Perú',
    contacto: 'Central telefónica y correo: por confirmar con la Unidad de Comunicaciones',
  },
};
