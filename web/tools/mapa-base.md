# Mapa base del portal

El mapa se sirve desde el propio portal. No usa teselas ni servicios de terceros, así que sigue funcionando aunque la sede central o internet fallen.

| Archivo | Contenido | En git |
|---|---|---|
| `public/mapa/peru.pmtiles` | Teselas vectoriales de OpenStreetMap (Protomaps) del Perú y alrededores, zoom 0–11 (≈126 MB; más allá se amplía la última tesela) | No |
| `public/mapa/contexto.pmtiles` | Contexto regional (Sudamérica y Pacífico), zoom 0–6 (≈5 MB): rellena las pantallas anchas | No |
| `public/mapa/relieve.pmtiles` | Elevación del Perú (Mapterhorn, terrarium), zoom 0–9 (≈116 MB): sombreado del relieve | No |
| `public/mapa/fuentes/` | Fuentes Noto Sans para las etiquetas (rangos latinos) | Sí |
| `public/mapa/sprites/` | Íconos del mapa base (claro y oscuro) | Sí |
| `public/geo/centros-poblados.geojson` | Centros poblados del Censo 2017 (INEI, servicio de la ANA) hasta el nivel distrital: el principal de cada distrito y las ciudades (1 917 puntos, ≈230 KB) | Sí |
| `public/geo/pueblos.geojson` | Los demás centros poblados de 100 habitantes o más (19 917 puntos, ≈2,4 MB; 370 KB comprimido). Se descarga al acercarse (zoom 9) y, si dos nombres chocan, se muestra el más poblado | Sí |
| `public/geo/departamentos.geojson` | Límites departamentales del INEI publicados por la ANA (misma copia que `Frontend/src/assets/geo`) | Sí |
| `public/img/mapa-peru.jpg` | Mapa del Perú de los reportes PDF de monitoreo y pronóstico, ya dibujado (≈280 KB). Sus bordes están en `src/app/ui/mapa-peru.ts` | Sí |

Si falta `peru.pmtiles`, el mapa muestra solo el agua, la tierra y los departamentos. Sin `relieve.pmtiles` el mapa funciona igual, sin sombreado.

## Generar o actualizar `peru.pmtiles`

1. Descarga `pmtiles` (go-pmtiles) desde https://github.com/protomaps/go-pmtiles/releases.
2. Elige una versión diaria del planeta en https://maps.protomaps.com/builds (formato `AAAAMMDD`).
3. Extrae solo el recorte. Se descargan unos 130 MB, no el planeta completo:

```bash
pmtiles extract https://build.protomaps.com/AAAAMMDD.pmtiles public/mapa/peru.pmtiles --bbox=-92,-26,-58,8 --maxzoom=11
```

```bash
pmtiles extract https://build.protomaps.com/AAAAMMDD.pmtiles public/mapa/contexto.pmtiles --bbox=-130,-50,-20,25 --maxzoom=6
```

Relieve (sin versión diaria):

```bash
pmtiles extract https://download.mapterhorn.com/planet.pmtiles public/mapa/relieve.pmtiles --bbox=-82.5,-19.5,-67.5,1.5 --maxzoom=9
```

Versión actual: 20261130. El recorte de contexto debe coincidir con `LIMITES` en `src/app/ui/mapa-estilo.ts`.

## Centros poblados

```bash
node tools/centros-poblados.mjs
```

El script descarga los 94 922 centros poblados del servicio `ONRH/CCPP_2017` de la ANA en páginas de 2 000. Además, corrige la Ñ, que el servicio entrega como «?», deja los números romanos en mayúscula y separa el más poblado de cada distrito y las ciudades (`centros-poblados.geojson`) de los demás pueblos de 100 habitantes o más (`pueblos.geojson`). Los nombres vienen sin tildes desde la fuente.

## Mapa de los reportes PDF

Los reportes de monitoreo y pronóstico dibujan las estaciones sobre `public/img/mapa-peru.jpg`, que es el mismo mapa base del portal ya dibujado. Por eso se descargan al instante. El mapa del reporte de un aviso sí se dibuja en el navegador, al abrir la página del aviso.

Regenerar la imagen solo si cambian el mapa base, su estilo o el tamaño del mapa del reporte:

```bash
node tools/mapa-reporte.mjs
```

Requiere `public/mapa/peru.pmtiles`, Node 22 o superior y Chrome o Edge (si no están en la ruta habitual, su ruta va en la variable `CHROME`). Usa el esbuild que instala Angular. Actualiza la imagen y `src/app/ui/mapa-peru.ts`; los dos archivos se suben juntos a git.

## Fuentes y sprites

Se descargan de https://github.com/protomaps/basemaps-assets:

- `fonts/Noto Sans {Regular,Medium,Italic}/{0-255,256-511,8192-8447}.pbf`
- `sprites/v4/{light,dark}{,@2x}.{json,png}`

## Producción

nginx sirve `peru.pmtiles` con peticiones por rangos (`Range`), que es su comportamiento por defecto para archivos estáticos. Ver `nginx/portal.conf`, ubicación `/mapa/`.

Atribución obligatoria: © OpenStreetMap y © Mapterhorn. El mapa la muestra en la esquina inferior derecha.
