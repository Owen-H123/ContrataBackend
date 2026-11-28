import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
  Unique,
} from 'typeorm';
import { EntidadBase } from '../../../../shared/entities/base.entity.js';
import { numerico } from '../../../../shared/entities/numerico.transformer.js';
import { Usuario } from '../../../core/usuarios/entities/usuario.entity.js';
import { Trabajador } from '../../entities/trabajador.entity.js';

/** Los códigos de la plantilla «Registro de Asistencia RYSCOM». */
export enum EstadoAsistencia {
  /** Asistió. */
  AS = 'AS',
  /** Falta justificada. */
  FJ = 'FJ',
  /** Falta injustificada. */
  FI = 'FI',
  /** Licencia. */
  LIC = 'LIC',
  /** Permiso. */
  PE = 'PE',
  /** Feriado. */
  FE = 'FE',
}

/** Quién dejó el registro: el propio trabajador desde su celular, o un supervisor. */
export enum OrigenAsistencia {
  APP = 'APP',
  SUPERVISOR = 'SUPERVISOR',
}

/**
 * La asistencia de un trabajador en un día. El ingreso y la salida que marca el trabajador
 * guardan la hora del servidor, su ubicación GPS y una selfie. Toda corrección queda en
 * `cambios_asistencia`.
 */
@Entity('asistencias')
@Unique('uq_asistencia_trabajador_fecha', ['trabajadorId', 'fecha'])
export class Asistencia extends EntidadBase {
  @Index()
  @Column({ name: 'trabajador_id', type: 'uuid' })
  trabajadorId: string;

  @ManyToOne(() => Trabajador, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'trabajador_id' })
  trabajador?: Relation<Trabajador>;

  /** Día en hora de Lima (AAAA-MM-DD). */
  @Index()
  @Column({ type: 'date' })
  fecha: string;

  @Column({ type: 'enum', enum: EstadoAsistencia })
  estado: EstadoAsistencia;

  @Column({ type: 'enum', enum: OrigenAsistencia })
  origen: OrigenAsistencia;

  // ---------- Ingreso ----------

  @Column({ name: 'ingreso_en', type: 'timestamptz', nullable: true })
  ingresoEn: Date | null;

  @Column({
    name: 'ingreso_lat',
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
    transformer: numerico,
  })
  ingresoLat: number | null;

  @Column({
    name: 'ingreso_lng',
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
    transformer: numerico,
  })
  ingresoLng: number | null;

  /** Precisión del GPS en metros. */
  @Column({ name: 'ingreso_precision', type: 'int', nullable: true })
  ingresoPrecision: number | null;

  @Column({
    name: 'ingreso_foto',
    type: 'varchar',
    length: 300,
    nullable: true,
  })
  ingresoFoto: string | null;

  // ---------- Salida ----------

  @Column({ name: 'salida_en', type: 'timestamptz', nullable: true })
  salidaEn: Date | null;

  @Column({
    name: 'salida_lat',
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
    transformer: numerico,
  })
  salidaLat: number | null;

  @Column({
    name: 'salida_lng',
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
    transformer: numerico,
  })
  salidaLng: number | null;

  @Column({ name: 'salida_precision', type: 'int', nullable: true })
  salidaPrecision: number | null;

  @Column({ name: 'salida_foto', type: 'varchar', length: 300, nullable: true })
  salidaFoto: string | null;

  /** Minutos tarde respecto de la hora de entrada (0 si llegó a tiempo). */
  @Column({ name: 'tardanza_min', type: 'int', default: 0 })
  tardanzaMin: number;

  @Column({ type: 'varchar', length: 300, nullable: true })
  observacion: string | null;

  /** Quién lo registró o lo corrigió por última vez. */
  @Column({ name: 'actualizado_por_id', type: 'uuid', nullable: true })
  actualizadoPorId: string | null;

  @ManyToOne(() => Usuario, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actualizado_por_id' })
  actualizadoPor?: Relation<Usuario>;
}
