import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Usuario } from '../../../core/usuarios/entities/usuario.entity.js';
import { Trabajador } from '../../entities/trabajador.entity.js';

export enum AccionAsistencia {
  /** El trabajador marcó su ingreso. */
  INGRESO = 'INGRESO',
  /** El trabajador marcó su salida. */
  SALIDA = 'SALIDA',
  /** Un supervisor o el administrador lo registró o lo corrigió. */
  CORRECCION = 'CORRECCION',
}

/**
 * Bitácora de la asistencia (auditoría): cada marca y cada corrección, con quién la hizo,
 * cuándo, cómo estaba antes, cómo quedó y por qué. No se edita ni se borra.
 */
@Entity('cambios_asistencia')
@Index(['trabajadorId', 'fecha'])
export class CambioAsistencia {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @Column({ name: 'trabajador_id', type: 'uuid' })
  trabajadorId: string;

  @ManyToOne(() => Trabajador, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'trabajador_id' })
  trabajador?: Relation<Trabajador>;

  @Column({ type: 'date' })
  fecha: string;

  @Column({ type: 'enum', enum: AccionAsistencia })
  accion: AccionAsistencia;

  @Column({ name: 'usuario_id', type: 'uuid', nullable: true })
  usuarioId: string | null;

  @ManyToOne(() => Usuario, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'usuario_id' })
  usuario?: Relation<Usuario>;

  /** Cómo estaba antes (null si no había registro). */
  @Column({ type: 'jsonb', nullable: true })
  antes: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  despues: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  motivo: string | null;
}
