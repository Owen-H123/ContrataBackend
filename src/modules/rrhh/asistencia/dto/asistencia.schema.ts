import { z } from 'zod';
import { EstadoAsistencia } from '../entities/asistencia.entity.js';

const fecha = z.iso.date('La fecha no es válida');
const hora = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Escribe la hora como 08:00')
  .nullable()
  .optional();
const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((t) => (t ? t : null));

/** Tipos de foto que acepta la selfie. */
export const TIPOS_SELFIE = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

export const pedirSelfieSchema = z.object({
  tipoContenido: z.enum(
    Object.keys(TIPOS_SELFIE) as [keyof typeof TIPOS_SELFIE],
    'La selfie debe ser una foto JPG, PNG o WEBP',
  ),
  bytes: z
    .int()
    .positive()
    .max(10 * 1024 * 1024, 'La foto supera 10 MB'),
});
export type PedirSelfieDto = z.infer<typeof pedirSelfieSchema>;

export const marcarSchema = z.object({
  tipo: z.enum(['INGRESO', 'SALIDA']),
  latitud: z.number('Falta tu ubicación').min(-90).max(90),
  longitud: z.number('Falta tu ubicación').min(-180).max(180),
  /** Precisión del GPS en metros. */
  precision: z
    .number()
    .nonnegative()
    .max(100_000)
    .transform((n) => Math.round(n))
    .nullable()
    .optional(),
  /** Clave de la selfie ya subida (la que devolvió «pedir selfie»). */
  foto: z.string().max(300).nullable().optional(),
});
export type MarcarDto = z.infer<typeof marcarSchema>;

export const mesSchema = z.object({
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'El mes es AAAA-MM'),
});
export type MesDto = z.infer<typeof mesSchema>;

export const diaSchema = z.object({ fecha: fecha.optional() });
export type DiaDto = z.infer<typeof diaSchema>;

export const registroSchema = z.object({
  trabajadorId: z.uuid('El trabajador no es válido'),
  fecha,
});
export type RegistroDto = z.infer<typeof registroSchema>;

/** Registrar o corregir el día de un trabajador (supervisor o administrador). */
export const corregirSchema = registroSchema
  .extend({
    estado: z.enum(EstadoAsistencia, 'Elige el estado'),
    horaIngreso: hora,
    horaSalida: hora,
    observacion: texto(300),
    motivo: z.string().trim().min(3, 'Escribe el motivo del cambio').max(300),
  })
  .refine(
    (d) => !d.horaIngreso || !d.horaSalida || d.horaSalida > d.horaIngreso,
    { message: 'La salida debe ser después del ingreso', path: ['horaSalida'] },
  )
  .refine((d) => !d.horaSalida || !!d.horaIngreso, {
    message: 'Escribe también la hora de ingreso',
    path: ['horaIngreso'],
  });
export type CorregirDto = z.infer<typeof corregirSchema>;

export const feriadoSchema = z.object({
  fecha,
  nombre: z.string().trim().min(3, 'Escribe el nombre del feriado').max(120),
});
export type FeriadoDto = z.infer<typeof feriadoSchema>;

export const anioSchema = z.object({
  anio: z.coerce.number().int().min(2020).max(2100),
});
export type AnioDto = z.infer<typeof anioSchema>;

export const excelSchema = anioSchema.extend({
  mes: z.coerce.number().int().min(1).max(12).optional(),
});
export type ExcelDto = z.infer<typeof excelSchema>;
