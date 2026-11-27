import { Routes } from '@angular/router';

/** Páginas generadas de antemano; la selección de estación o aviso va en la dirección (?estacion=, ?aviso=). */
export const routes: Routes = [
  { path: '', title: 'Portal de Contingencia · SENAMHI', loadComponent: () => import('./vistas/inicio/inicio').then(m => m.Inicio) },
  { path: 'hidrologia/monitoreo', title: 'Monitoreo hidrológico · Portal de Contingencia', loadComponent: () => import('./vistas/monitoreo/monitoreo').then(m => m.Monitoreo) },
  { path: 'hidrologia/avisos', title: 'Avisos hidrológicos · Portal de Contingencia', loadComponent: () => import('./vistas/avisos/avisos').then(m => m.Avisos) },
  { path: 'hidrologia/pronostico', title: 'Pronóstico hidrológico · Portal de Contingencia', loadComponent: () => import('./vistas/pronostico/pronostico').then(m => m.Pronostico) },
  { path: '**', redirectTo: '' },
];
