import { Injectable, computed, inject } from '@angular/core';
import { leerFecha } from '../ui/util';
import { DatosService, Recurso } from './datos.service';
import { AvisoPublico, EstacionPublica, Nivel } from './modelo';
import { AvisoMeteo } from './modelo-meteo';
import { PRODS, Producto } from './productos';

/** Indicadores de hidrología derivados de la API (los mismos que muestra el observatorio). */
@Injectable({ providedIn: 'root' })
export class HidroService {
  readonly datos = inject(DatosService);

  readonly estaciones = computed(() => this.datos.estaciones.datos() ?? []);
  readonly avisos = computed(() => [...(this.datos.avisos.datos() ?? [])].sort(porGravedad));
  /** Estaciones habilitadas para pronóstico: con su último pronóstico (vigente o no) o sin emisión. */
  readonly pronosticosTodos = computed(() => this.datos.pronosticos.datos() ?? []);
  /** Solo pronósticos vigentes, del más grave al menos grave (inicio). */
  readonly pronosticos = computed(() => this.pronosticosTodos().filter(p => p.current).sort((a, b) => b.level.code - a.level.code));

  /** Estado frente al umbral; sin lectura o sin umbrales cuenta como 0 (sin dato) o 1 (normal). */
  readonly sobreUmbral = computed(() => this.estaciones().filter(e => estado(e) >= 2).sort((a, b) => estado(b) - estado(a)));
  readonly conDato = computed(() => this.estaciones().filter(e => e.transmission === 'UP_TO_DATE').length);
  readonly conLectura = computed(() => this.estaciones().filter(e => e.reading).length);
  readonly enAscenso = computed(() => this.estaciones().filter(e => e.reading?.trend === 'RISING' || e.reading?.trend === 'SLIGHT_RISE').length);
  readonly porEstado = computed(() => [4, 3, 2, 1, 0].map(n => ({ n, c: this.estaciones().filter(e => estado(e) === n).length })));
  readonly caudalMasAlto = computed(() => this.estaciones().filter(e => e.reading?.flow != null)
    .sort((a, b) => b.reading!.flow! - a.reading!.flow!)[0] ?? null);
  /** Hora del dato más reciente de la red. */
  readonly ultimaLectura = computed(() => this.estaciones().map(e => leerFecha(e.reading?.date)).filter((d): d is Date => !!d)
    .sort((a, b) => b.getTime() - a.getTime())[0] ?? null);
  readonly avisosPorNivel = computed(() => [4, 3, 2].map(n => ({ n, c: this.avisos().filter(a => a.level.code === n).length })));

  /** Productos con datos: los demás no se muestran. */
  readonly disponibles = computed<Producto[]>(() => PRODS.filter(p => !!this.recurso(p).datos()));

  /** Avisos meteorológicos recientes: primero los que siguen en curso o por empezar, del más grave al menos grave. */
  readonly avisosMeteo = computed(() => [...(this.datos.avisosMeteo.datos() ?? [])].sort((a, b) =>
    Number(finalizado(a)) - Number(finalizado(b)) || b.level.code - a.level.code || b.number - a.number));
  readonly avisosMeteoActivos = computed(() => this.avisosMeteo().filter(a => !finalizado(a)));

  recurso(p: Producto): Recurso<unknown> {
    switch (p.clave) {
      case 'hidro-avisos': return this.datos.avisos;
      case 'hidro-monitoreo': return this.datos.estaciones;
      case 'hidro-pronostico': return this.datos.pronosticos;
      case 'meteo-avisos': return this.datos.avisosMeteo;
      case 'meteo-pronostico': return this.datos.pronosticosMeteo;
      case 'meteo-monitoreo': return this.datos.observacionesMeteo;
    }
  }

  estacion(codigo: string | null | undefined): EstacionPublica | null {
    return codigo ? this.estaciones().find(e => e.stationCode === codigo) ?? null : null;
  }
}

/** 0 sin dato, 1 normal, 2..4 moderada, fuerte, extrema según la lectura frente a sus umbrales. */
export const estado = (e: EstacionPublica) => !e.reading ? 0 : e.reading.state?.code ?? 1;
export const nivelEstado = (e: EstacionPublica): Nivel | null => e.reading?.state ?? null;
/** Aviso meteorológico que ya terminó o fue cancelado. */
export const finalizado = (a: AvisoMeteo) => a.status === 'Finalizado' || a.cancelled;
const porGravedad =(a: AvisoPublico, b: AvisoPublico) => b.level.code - a.level.code || b.number - a.number;
