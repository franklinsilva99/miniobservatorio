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

Requiere `phisis-publico` levantado (puerto 8097).

## Páginas

| Ruta | Contenido |
|---|---|
| `/` | Inicio: situación hidrológica, mapa, aviso más grave, pronóstico, estaciones sobre umbral |
| `/hidrologia/monitoreo?estacion=` | Estado, estaciones, mapa, indicadores y ficha con hidrograma |
| `/hidrologia/avisos?aviso=` | Avisos publicados, panel corto del aviso elegido e histórico por año |
| `/hidrologia/avisos/{id}` | Aviso completo: detalle, niveles de peligro, áreas, mapa con centros poblados, hidrograma y reporte (se arma en el navegador) |
| `/hidrologia/pronostico?estacion=` | Estaciones con pronóstico vigente y su serie |

Meteorología aparecerá cuando su sistema publique su API (`src/app/core/productos.ts`).

## Estructura

- `core/`: datos de la API, modelo y estado del portal.
- `public/mapa`, `public/geo`: mapa base, fuentes, íconos y límites departamentales.
- `ui/`: formato, mapa (`mapa.ts`, `mapa-estilo.ts`), gráficos y etiquetas.
- `vistas/`: inicio, monitoreo, avisos y pronóstico.
