import { Routes } from '@angular/router';

/** Páginas generadas de antemano; la selección de estación o aviso va en la dirección (?estacion=, ?aviso=).
 *  La página completa de un aviso (/hidrologia/avisos/:id) se arma en el navegador: hay un aviso nuevo cada hora. */
export const routes: Routes = [
  { path: '', title: 'Portal de Contingencia · SENAMHI', loadComponent: () => import('./vistas/inicio/inicio').then(m => m.Inicio) },
  { path: 'hidrologia/monitoreo', title: 'Monitoreo hidrológico · Portal de Contingencia', loadComponent: () => import('./vistas/monitoreo/monitoreo').then(m => m.Monitoreo) },
  { path: 'hidrologia/avisos', title: 'Avisos hidrológicos · Portal de Contingencia', loadComponent: () => import('./vistas/avisos/avisos').then(m => m.Avisos) },
  { path: 'hidrologia/avisos/:id', title: 'Aviso hidrológico · Portal de Contingencia', loadComponent: () => import('./vistas/aviso/aviso').then(m => m.Aviso) },
  { path: 'hidrologia/pronostico', title: 'Pronóstico hidrológico · Portal de Contingencia', loadComponent: () => import('./vistas/pronostico/pronostico').then(m => m.Pronostico) },
  { path: 'meteorologia/pronostico', title: 'Pronóstico meteorológico · Portal de Contingencia', loadComponent: () => import('./vistas/meteo-pronostico/meteo-pronostico').then(m => m.MeteoPronostico) },
  /* Monitoreo en tiempo real como el observatorio: una página por variable (investigadores/tiempo/temperatura, …). */
  { path: 'meteorologia/monitoreo', pathMatch: 'full', redirectTo: 'meteorologia/monitoreo/temperatura' },
  ...(['temperatura', 'humedad', 'precipitacion', 'viento'] as const).map(v => ({
    path: `meteorologia/monitoreo/${v}`, data: { variable: v },
    title: `Monitoreo meteorológico · ${({ temperatura: 'Temperatura', humedad: 'Humedad relativa', precipitacion: 'Precipitación', viento: 'Viento' })[v]} · Portal de Contingencia`,
    loadComponent: () => import('./vistas/meteo-monitoreo/meteo-monitoreo').then(m => m.MeteoMonitoreo),
  })),
  { path: 'meteorologia/avisos', title: 'Avisos meteorológicos · Portal de Contingencia', loadComponent: () => import('./vistas/meteo-avisos/meteo-avisos').then(m => m.MeteoAvisos) },
  { path: 'meteorologia/avisos/:id', title: 'Aviso meteorológico · Portal de Contingencia', loadComponent: () => import('./vistas/meteo-aviso/meteo-aviso').then(m => m.MeteoAviso) },
  { path: '**', redirectTo: '' },
];
