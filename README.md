# Mini Observatorio · Portal de Contingencia del SENAMHI

Canal alterno de difusión de los productos hidrometeorológicos del SENAMHI (monitoreo, pronóstico y avisos de
meteorología e hidrología), pensado para seguir funcionando cuando los sistemas centrales no están disponibles.

## Contenido

| Carpeta | Contenido |
|---|---|
| [`web/`](web/) | Portal en Angular: código fuente, configuración de nginx y herramientas de desarrollo. Ver [`web/README.md`](web/README.md). |

## Ver el portal

```bash
cd web
npm install
npx ng serve            # http://localhost:4202
```

Requiere los servicios públicos de hidrología (`phisis-publico`) y de meteorología; detalles en [`web/README.md`](web/README.md).
Los mapas base (`web/public/mapa/*.pmtiles`) no se suben a git: se generan con [`web/tools/mapa-base.md`](web/tools/mapa-base.md).
