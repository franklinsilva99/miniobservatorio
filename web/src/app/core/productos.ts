/** Productos del portal. Solo aparecen los que su sistema ya publica en contingencia (con datos). */
export type Dominio = 'hidro' | 'meteo';

export interface Producto {
  clave: 'hidro-monitoreo' | 'hidro-avisos' | 'hidro-pronostico';
  dominio: Dominio;
  nombre: string;
  ruta: string;
  icono: string;
}

export const PRODS: Producto[] = [
  { clave: 'hidro-monitoreo', dominio: 'hidro', nombre: 'Monitoreo hidrológico', ruta: '/hidrologia/monitoreo', icono: 'bx-pulse' },
  { clave: 'hidro-avisos', dominio: 'hidro', nombre: 'Avisos hidrológicos', ruta: '/hidrologia/avisos', icono: 'bx-water' },
  { clave: 'hidro-pronostico', dominio: 'hidro', nombre: 'Pronóstico hidrológico', ruta: '/hidrologia/pronostico', icono: 'bx-trending-up' },
];
