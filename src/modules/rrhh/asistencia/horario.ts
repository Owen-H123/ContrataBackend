/**
 * Horario de trabajo y manejo de la hora de Lima (UTC−5, sin horario de verano).
 * La hora de cada marca la pone el servidor, nunca el celular.
 */
export const HORARIO = {
  /** Hora de entrada: después de esta, cuenta tardanza. */
  entrada: '08:00',
  salida: '16:00',
  /** Minutos de gracia antes de contar tardanza. */
  toleranciaMin: 0,
} as const;

const ZONA = 'America/Lima';

/** Fecha de Lima (AAAA-MM-DD) del instante dado. */
export function fechaLima(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/** Hora de Lima (HH:MM) del instante dado. */
export function horaLima(d: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONA,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(d);
}

const aMinutos = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Minutos tarde respecto de la hora de entrada (0 si llegó a tiempo). */
export function tardanza(ingreso: Date): number {
  const tarde =
    aMinutos(horaLima(ingreso)) -
    aMinutos(HORARIO.entrada) -
    HORARIO.toleranciaMin;
  return Math.max(0, tarde);
}

/** Instante de una fecha y hora de Lima («2026-11-27», «08:15»). */
export function instanteLima(fecha: string, hhmm: string): Date {
  return new Date(`${fecha}T${hhmm}:00-05:00`);
}

/** Todos los días entre dos fechas (inclusive). */
export function diasEntre(desde: string, hasta: string): string[] {
  const dias: string[] = [];
  const d = new Date(`${desde}T12:00:00Z`);
  const fin = new Date(`${hasta}T12:00:00Z`);
  while (d <= fin) {
    dias.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dias;
}

/** Último día del mes «AAAA-MM». */
export function finDeMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}
