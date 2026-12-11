import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  /* Un aviso por dirección: no se puede generar de antemano; nginx entrega index.html y se arma en el navegador. */
  { path: 'hidrologia/avisos/:id', renderMode: RenderMode.Client },
  { path: 'meteorologia/avisos/:id', renderMode: RenderMode.Client },
  {
    path: '**',
    renderMode: RenderMode.Prerender
  }
];
