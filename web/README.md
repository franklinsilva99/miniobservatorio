# Portal de Contingencia · web (Angular)

Portal público que reemplaza al frontend estático de `../portal/`, con el diseño del Observatorio Nacional (cabecera, tarjetas, íconos Boxicons y tipografía Roboto incluidos en el proyecto). Solo muestra los productos que ya se publican (hoy hidrología, con `phisis-publico`).

## Arquitectura

- Angular 21 con páginas generadas de antemano (`outputMode: static`): el resultado son archivos que sirve nginx, sin servidor Node.
- Datos en el navegador desde la API del mismo dominio (`/api/...`), consulta cada 2 min y última copia guardada en el navegador.
- Mapa con MapLibre sobre un mapa base del Perú servido por el propio portal (OpenStreetMap en `public/mapa`, ver `tools/mapa-base.md`) y límites del INEI; gráficos en SVG. Sin teselas ni servicios de terceros.
- Producción: `nginx/portal.conf` (TLS, caché que sirve lo último válido, límite por IP).
- Documento completo: arquitectura del portal público (artifact "Portal público PHISIS").

## Desarrollo

```bash
npm install
npx ng serve            # http://localhost:4202, /api → http://localhost:8097 (proxy.conf.json)
npx ng build            # dist/web/browser
```

Requiere `phisis-publico` levantado (puerto 8097). Meteorología (`/api/v1/public`) va al puerto 8099: sin su sistema,
`node tools/meteo-mock.mjs` sirve las respuestas de ejemplo de `tools/meteo-ejemplos` (entregadas por su equipo);
con `--demo`, datos de PRUEBA con más volumen (`tools/meteo-demo.mjs`: 36 zonas y 3 avisos con polígonos por departamento).

## Páginas

| Ruta | Contenido |
|---|---|
| `/` | Inicio: situación hidrológica, mapa (capas de monitoreo, avisos, tiempo y pronóstico; polígonos del aviso meteorológico), aviso meteorológico más grave, pronóstico 3 días, aviso hidrológico, estaciones sobre umbral |
| `/hidrologia/monitoreo?estacion=` | Estado, estaciones, mapa, indicadores y ficha con hidrograma |
| `/hidrologia/avisos?aviso=` | Avisos publicados, panel corto del aviso elegido e histórico por año |
| `/hidrologia/avisos/{id}` | Aviso completo: detalle, niveles de peligro, áreas, mapa con centros poblados, hidrograma y reporte (se arma en el navegador) |
| `/hidrologia/pronostico?estacion=` | Estaciones con pronóstico vigente y su serie |
| `/meteorologia/avisos?aviso=` | Avisos meteorológicos recientes, polígonos del aviso en el mapa, panel corto e histórico por año |
| `/meteorologia/avisos/{id}` | Aviso meteorológico completo: un día por pestaña, peligro y recomendación, polígonos, departamentos y provincias, descargas (se arma en el navegador) |

| `/meteorologia/pronostico?zona=` | Pronóstico meteorológico por localidad: días en pestañas, departamento, ícono, máxima y mínima en el mapa y ficha de la localidad |

Cada producto aparece solo si su sistema responde (`src/app/core/productos.ts`). Íconos oficiales del tiempo en `public/img/meteo-iconos` (los mismos del sistema de pronóstico).

## Estructura

- `core/`: datos de la API, modelo y estado del portal.
- `public/mapa`, `public/geo`: mapa base, fuentes, íconos y límites departamentales.
- `ui/`: formato, mapa (`mapa.ts`, `mapa-estilo.ts`), gráficos y etiquetas.
- `vistas/`: inicio, monitoreo, avisos y pronóstico.
