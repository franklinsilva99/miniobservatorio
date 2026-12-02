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
  /** Pie de página: los mismos enlaces oficiales que el observatorio (observatorio.senamhi.gob.pe, 2026-12-02). */
  pie: {
    enlaces: [
      { texto: 'Senamhi gob.pe', url: 'https://www.gob.pe/senamhi' },
      { texto: 'Página web anterior', url: 'https://www.senamhi.gob.pe/?p=monitoreo-regional' },
    ],
    apps: [
      { red: 'play', icono: 'bxl-play-store', nombre: 'Descargar la app del SENAMHI en Google Play', url: 'https://play.google.com/store/apps/details?id=pe.gob.senamhi.appv2&hl=es_PE' },
      { red: 'appstore', icono: 'bxl-apple', nombre: 'Descargar la app del SENAMHI en la App Store', url: 'https://apps.apple.com/pe/app/senamhi-peru-m%C3%B3vil/id6748597402' },
    ],
    redes: [
      { red: 'facebook', icono: 'bxl-facebook', nombre: 'Facebook', url: 'https://www.facebook.com/senamhiperu' },
      { red: 'instagram', icono: 'bxl-instagram', nombre: 'Instagram', url: 'https://www.instagram.com/senamhi_peru' },
      { red: 'tiktok', icono: 'bxl-tiktok', nombre: 'TikTok', url: 'https://www.tiktok.com/@senamhi_peru' },
      { red: 'x', icono: 'bxl-twitter', nombre: 'X (Twitter)', url: 'https://x.com/Senamhiperu' },
      { red: 'youtube', icono: 'bxl-youtube', nombre: 'YouTube', url: 'https://www.youtube.com/senamhiperu' },
      { red: 'linkedin', icono: 'bxl-linkedin', nombre: 'LinkedIn', url: 'https://www.linkedin.com/company/senamhi' },
    ],
  },
};
