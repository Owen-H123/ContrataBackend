import { Column, Entity } from 'typeorm';
import { EntidadBase } from '../../../../shared/entities/base.entity.js';

/** Día feriado: en la asistencia sale como FE para quien no marcó. */
@Entity('feriados')
export class Feriado extends EntidadBase {
  @Column({ type: 'date', unique: true })
  fecha: string;

  @Column({ type: 'varchar', length: 120 })
  nombre: string;
}
