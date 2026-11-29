import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type FindOptionsWhere, ILike, Repository } from 'typeorm';
import { escaparLike } from '../../shared/database/escapar-like.js';
import type {
  ActualizarTrabajadorDto,
  CrearTrabajadorDto,
  FiltrosPersonalDto,
} from './dto/rrhh.schema.js';
import {
  RegimenTrabajador,
  TipoTrabajador,
  Trabajador,
} from './entities/trabajador.entity.js';
import { Rol } from '../../shared/enums/rol.enum.js';
import { UsuariosService } from '../core/usuarios/usuarios.service.js';

@Injectable()
export class PersonalService {
  constructor(
    @InjectRepository(Trabajador)
    private readonly trabajadores: Repository<Trabajador>,
    private readonly usuarios: UsuariosService,
  ) {}

  /** Lista el personal; `q` busca en nombres, DNI, código o cargo. Trae quién tiene acceso. */
  async listar(filtros: FiltrosPersonalDto) {
    const lista = await this.buscar(filtros);
    const usuarios = await this.usuarios.deTrabajadores(lista.map((t) => t.id));
    return lista.map((t) => {
      const u = usuarios.find((x) => x.trabajadorId === t.id);
      return {
        ...t,
        acceso: u
          ? { id: u.id, usuario: u.usuario, rol: u.rol, activo: u.activo }
          : null,
      };
    });
  }

  private buscar(filtros: FiltrosPersonalDto): Promise<Trabajador[]> {
    const base: FindOptionsWhere<Trabajador> = {};
    if (filtros.activo !== undefined) base.activo = filtros.activo;
    if (filtros.tipo) base.tipo = filtros.tipo;
    const q = filtros.q ? `%${escaparLike(filtros.q)}%` : null;
    const where = q
      ? [
          { ...base, nombres: ILike(q) },
          { ...base, dni: ILike(q) },
          { ...base, codigo: ILike(q) },
          { ...base, cargo: ILike(q) },
        ]
      : base;
    return this.trabajadores.find({ where, order: { nombres: 'ASC' } });
  }

  async obtener(id: string): Promise<Trabajador> {
    const t = await this.trabajadores.findOneBy({ id });
    if (!t) throw new NotFoundException('El trabajador no existe');
    return t;
  }

  async crear(dto: CrearTrabajadorDto): Promise<Trabajador> {
    if (dto.dni) await this.exigirDniLibre(dto.dni);
    if (dto.codigo) await this.exigirCodigoLibre(dto.codigo);
    const t = this.trabajadores.create(this.limpiar(dto));
    return this.trabajadores.save(t);
  }

  async actualizar(
    id: string,
    dto: ActualizarTrabajadorDto,
  ): Promise<Trabajador> {
    const t = await this.obtener(id);
    if (dto.dni && dto.dni !== t.dni) await this.exigirDniLibre(dto.dni);
    if (dto.codigo && dto.codigo !== t.codigo)
      await this.exigirCodigoLibre(dto.codigo);
    Object.assign(t, this.limpiar(dto));
    // Quien guarda la ficha ya la revisó: el aviso del importador se quita.
    t.observacion = null;
    return this.trabajadores.save(t);
  }

  /** Un jornalero no lleva sueldo y un fijo no lleva pago por día obligatorio. */
  private limpiar<T extends CrearTrabajadorDto>(dto: T) {
    return {
      ...dto,
      dni: dto.dni ?? null,
      codigo: dto.codigo ?? null,
      regimen: dto.regimen ?? null,
      pagoDia: dto.pagoDia ?? null,
      sueldo: dto.tipo === TipoTrabajador.FIJO ? (dto.sueldo ?? null) : null,
      periodicidad:
        dto.tipo === TipoTrabajador.FIJO ? (dto.periodicidad ?? null) : null,
    };
  }

  /**
   * Crea el usuario con que el trabajador marca su asistencia: su DNI es el nombre de
   * usuario y el rol es PERSONAL (solo ve su asistencia). Si no tiene código, se le da el
   * siguiente libre: T001… para técnicos (o jornaleros sin régimen), E001… para el resto.
   */
  async crearAcceso(id: string, password: string) {
    const t = await this.obtener(id);
    if (!t.activo) throw new ConflictException('El trabajador está inactivo');
    if (!t.dni)
      throw new ConflictException(
        'Primero registra su DNI: es su nombre de usuario',
      );
    const ya = await this.usuarios.deTrabajador(t.id);
    if (ya) throw new ConflictException(`Ya tiene el usuario «${ya.usuario}»`);
    if (!t.codigo) {
      const tecnico = t.regimen
        ? t.regimen === RegimenTrabajador.TECNICO
        : t.tipo === TipoTrabajador.JORNAL;
      t.codigo = await this.siguienteCodigo(tecnico ? 'T' : 'E');
      await this.trabajadores.save(t);
    }
    const u = await this.usuarios.crear({
      nombre: t.nombres,
      usuario: t.dni,
      password,
      rol: Rol.PERSONAL,
      trabajadorId: t.id,
    });
    return { id: u.id, usuario: u.usuario, rol: u.rol, codigo: t.codigo };
  }

  /** Siguiente código libre con esa letra: E001, E002… */
  private async siguienteCodigo(letra: string) {
    const usados = await this.trabajadores
      .createQueryBuilder('t')
      .select('t.codigo', 'codigo')
      .where('t.codigo ~ :patron', { patron: `^${letra}\\d+$` })
      .getRawMany<{ codigo: string }>();
    const max = Math.max(0, ...usados.map((u) => Number(u.codigo.slice(1))));
    return `${letra}${String(max + 1).padStart(3, '0')}`;
  }

  private async exigirCodigoLibre(codigo: string) {
    const otro = await this.trabajadores.findOneBy({ codigo });
    if (otro)
      throw new ConflictException(
        `El código ${codigo} ya es de ${otro.nombres}`,
      );
  }

  private async exigirDniLibre(dni: string) {
    const otro = await this.trabajadores.findOneBy({ dni });
    if (otro)
      throw new ConflictException(`El DNI ${dni} ya es de ${otro.nombres}`);
  }
}
