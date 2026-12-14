/** Productos del portal. Solo aparecen los que su sistema ya publica en contingencia (con datos). */
export type Dominio = 'hidro' | 'meteo';

export interface Producto {
  clave: 'hidro-monitoreo' | 'hidro-avisos' | 'hidro-pronostico' | 'meteo-avisos' | 'meteo-pronostico' | 'meteo-monitoreo';
  dominio: Dominio;
  nombre: string;
  ruta: string;
  icono: string;
}

export const PRODS: Producto[] = [
  { clave: 'hidro-monitoreo', dominio: 'hidro', nombre: 'Monitoreo hidrológico', ruta: '/hidrologia/monitoreo', icono: 'bx-pulse' },
  { clave: 'hidro-avisos', dominio: 'hidro', nombre: 'Avisos hidrológicos', ruta: '/hidrologia/avisos', icono: 'bx-water' },
  { clave: 'hidro-pronostico', dominio: 'hidro', nombre: 'Pronóstico hidrológico', ruta: '/hidrologia/pronostico', icono: 'bx-trending-up' },
  { clave: 'meteo-monitoreo', dominio: 'meteo', nombre: 'Monitoreo meteorológico', ruta: '/meteorologia/monitoreo', icono: 'bx-broadcast' },
  { clave: 'meteo-pronostico', dominio: 'meteo', nombre: 'Pronóstico meteorológico', ruta: '/meteorologia/pronostico', icono: 'bx-sun' },
  { clave: 'meteo-avisos', dominio: 'meteo', nombre: 'Avisos meteorológicos', ruta: '/meteorologia/avisos', icono: 'bx-cloud-lightning' },
];

/** Menús del encabezado, en el orden del observatorio. */
export const DOMINIOS: { clave: Dominio; nombre: string; icono: string; prefijo: string }[] = [
  { clave: 'meteo', nombre: 'Meteorología', icono: 'bx-cloud', prefijo: '/meteorologia' },
  { clave: 'hidro', nombre: 'Hidrología', icono: 'bx-droplet', prefijo: '/hidrologia' },
];
