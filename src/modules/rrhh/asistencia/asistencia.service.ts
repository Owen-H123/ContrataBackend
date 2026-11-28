import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import type { UsuarioAutenticado } from '../../../core/auth/types/usuario-autenticado.js';
import { StorageService } from '../../../services/storage/storage.service.js';
import { UsuariosService } from '../../core/usuarios/usuarios.service.js';
import { Trabajador } from '../entities/trabajador.entity.js';
import type {
  CorregirDto,
  FeriadoDto,
  MarcarDto,
  PedirSelfieDto,
} from './dto/asistencia.schema.js';
import { TIPOS_SELFIE } from './dto/asistencia.schema.js';
import {
  Asistencia,
  EstadoAsistencia,
  OrigenAsistencia,
} from './entities/asistencia.entity.js';
import {
  AccionAsistencia,
  CambioAsistencia,
} from './entities/cambio-asistencia.entity.js';
import { Feriado } from './entities/feriado.entity.js';
import {
  diasEntre,
  fechaLima,
  finDeMes,
  HORARIO,
  horaLima,
  instanteLima,
  tardanza,
} from './horario.js';

/** Lo que se guarda en la bitácora de cada estado del día (sin fotos ni ids). */
const estadoDe = (a: Asistencia | null) =>
  a && {
    estado: a.estado,
    ingreso: a.ingresoEn ? horaLima(a.ingresoEn) : null,
    salida: a.salidaEn ? horaLima(a.salidaEn) : null,
    tardanzaMin: a.tardanzaMin,
    observacion: a.observacion,
  };

const datosTrabajador = (t: Trabajador) => ({
  id: t.id,
  nombres: t.nombres,
  codigo: t.codigo,
  cargo: t.cargo,
  regimen: t.regimen,
  dni: t.dni,
});

@Injectable()
export class AsistenciaService {
  constructor(
    @InjectRepository(Asistencia)
    private readonly asistencias: Repository<Asistencia>,
    @InjectRepository(CambioAsistencia)
    private readonly cambios: Repository<CambioAsistencia>,
    @InjectRepository(Feriado)
    private readonly feriados: Repository<Feriado>,
    @InjectRepository(Trabajador)
    private readonly trabajadores: Repository<Trabajador>,
    private readonly usuarios: UsuariosService,
    private readonly storage: StorageService,
  ) {}

  // ---------- El trabajador marca ----------

  /** La ficha de personal del usuario con sesión. */
  private async fichaDe(usuario: UsuarioAutenticado): Promise<Trabajador> {
    const u = await this.usuarios.obtener(usuario.id);
    const t = u.trabajadorId
      ? await this.trabajadores.findOneBy({ id: u.trabajadorId })
      : null;
    if (!t)
      throw new ConflictException(
        'Tu usuario no está enlazado a una ficha de personal. Pide al administrador que lo enlace.',
      );
    if (!t.activo)
      throw new ConflictException('Tu ficha de personal está inactiva');
    return t;
  }

  /** Lo que ve el trabajador: su día de hoy y su mes. */
  async mia(usuario: UsuarioAutenticado, mes?: string) {
    const t = await this.fichaDe(usuario);
    const hoy = fechaLima();
    const elMes = mes ?? hoy.slice(0, 7);
    const desde = `${elMes}-01`;
    const hasta = finDeMes(elMes);
    const [registros, feriados] = await Promise.all([
      this.asistencias.find({
        where: { trabajadorId: t.id, fecha: Between(desde, hasta) },
        order: { fecha: 'ASC' },
      }),
      this.feriados.find({ where: { fecha: Between(desde, hasta) } }),
    ]);
    const registroHoy =
      registros.find((r) => r.fecha === hoy) ??
      (await this.asistencias.findOneBy({ trabajadorId: t.id, fecha: hoy }));
    return {
      trabajador: datosTrabajador(t),
      horario: HORARIO,
      hoy,
      feriadoHoy:
        (await this.feriados.findOneBy({ fecha: hoy }))?.nombre ?? null,
      registroHoy: registroHoy ? this.resumen(registroHoy) : null,
      mes: elMes,
      dias: registros.map((r) => this.resumen(r)),
      feriados: feriados.map((f) => ({ fecha: f.fecha, nombre: f.nombre })),
      fotosObligatorias: this.storage.configurado,
    };
  }

  /** Enlace para subir la selfie antes de marcar. */
  async pedirSelfie(usuario: UsuarioAutenticado, dto: PedirSelfieDto) {
    const t = await this.fichaDe(usuario);
    if (!this.storage.configurado)
      throw new ConflictException(
        'El almacenamiento de fotos no está configurado',
      );
    const clave = `asistencia/${fechaLima().slice(0, 7)}/${t.id}/${randomUUID()}.${TIPOS_SELFIE[dto.tipoContenido]}`;
    return {
      foto: clave,
      subida: {
        url: await this.storage.urlParaSubir(clave, dto.tipoContenido),
        metodo: 'PUT',
        headers: { 'Content-Type': dto.tipoContenido },
      },
    };
  }

  /** Marca el ingreso o la salida de hoy con la hora del servidor, el GPS y la selfie. */
  async marcar(usuario: UsuarioAutenticado, dto: MarcarDto) {
    const t = await this.fichaDe(usuario);
    const ahora = new Date();
    const hoy = fechaLima(ahora);

    // La selfie es obligatoria cuando hay dónde guardarla; debe ser suya y haber llegado.
    if (this.storage.configurado) {
      if (!dto.foto)
        throw new BadRequestException('Tómate la selfie para marcar');
      if (
        !dto.foto.startsWith(`asistencia/`) ||
        !dto.foto.includes(`/${t.id}/`)
      )
        throw new BadRequestException('La selfie no es válida');
      if (!(await this.storage.consultar(dto.foto)))
        throw new ConflictException(
          'La selfie todavía no llegó; vuelve a intentarlo',
        );
    }

    const actual = await this.asistencias.findOneBy({
      trabajadorId: t.id,
      fecha: hoy,
    });
    const antes = estadoDe(actual);
    const r =
      actual ??
      this.asistencias.create({
        trabajadorId: t.id,
        fecha: hoy,
        origen: OrigenAsistencia.APP,
      });

    if (dto.tipo === 'INGRESO') {
      if (r.ingresoEn)
        throw new ConflictException(
          `Ya marcaste tu ingreso hoy a las ${horaLima(r.ingresoEn)}`,
        );
      Object.assign(r, {
        estado: EstadoAsistencia.AS,
        ingresoEn: ahora,
        ingresoLat: dto.latitud,
        ingresoLng: dto.longitud,
        ingresoPrecision: dto.precision ?? null,
        ingresoFoto: dto.foto ?? null,
        tardanzaMin: tardanza(ahora),
      });
    } else {
      if (!r.ingresoEn) throw new ConflictException('Primero marca tu ingreso');
      if (r.salidaEn)
        throw new ConflictException(
          `Ya marcaste tu salida hoy a las ${horaLima(r.salidaEn)}`,
        );
      Object.assign(r, {
        salidaEn: ahora,
        salidaLat: dto.latitud,
        salidaLng: dto.longitud,
        salidaPrecision: dto.precision ?? null,
        salidaFoto: dto.foto ?? null,
      });
    }
    r.actualizadoPorId = usuario.id;
    const guardado = await this.asistencias.save(r);
    await this.anotar(
      t.id,
      hoy,
      dto.tipo === 'INGRESO'
        ? AccionAsistencia.INGRESO
        : AccionAsistencia.SALIDA,
      usuario.id,
      antes,
      estadoDe(guardado),
      null,
    );
    return this.resumen(guardado);
  }

  // ---------- Control (supervisor y administrador) ----------

  /**
   * Personal que se controla en un rango: los activos con usuario para marcar, más
   * cualquiera que ya tenga registros en esas fechas.
   */
  private async personalControlado(desde: string, hasta: string) {
    const conRegistro = await this.asistencias
      .createQueryBuilder('a')
      .select('DISTINCT a.trabajador_id', 'id')
      .where('a.fecha BETWEEN :desde AND :hasta', { desde, hasta })
      .getRawMany<{ id: string }>();
    const activos = await this.trabajadores.findBy({ activo: true });
    const accesos = await this.usuarios.deTrabajadores(
      activos.map((t) => t.id),
    );
    const ids = new Set([
      ...conRegistro.map((c) => c.id),
      ...accesos.filter((u) => u.activo).map((u) => u.trabajadorId!),
    ]);
    const lista = ids.size
      ? await this.trabajadores.findBy({ id: In([...ids]) })
      : [];
    return lista.sort(
      (a, b) =>
        (a.codigo ?? 'ZZZ').localeCompare(b.codigo ?? 'ZZZ', 'es', {
          numeric: true,
        }) || a.nombres.localeCompare(b.nombres, 'es'),
    );
  }

  /** Tablero de un día: quién marcó, quién llegó tarde y quién falta. */
  async dia(fecha = fechaLima()) {
    const [personal, registros, feriado] = await Promise.all([
      this.personalControlado(fecha, fecha),
      this.asistencias.find({ where: { fecha } }),
      this.feriados.findOneBy({ fecha }),
    ]);
    const filas = await Promise.all(
      personal.map(async (t) => {
        const r = registros.find((x) => x.trabajadorId === t.id) ?? null;
        return {
          trabajador: datosTrabajador(t),
          registro: r ? await this.conFotos(r) : null,
          estado: r?.estado ?? (feriado ? EstadoAsistencia.FE : null),
        };
      }),
    );
    const cuenta = (f: (x: (typeof filas)[number]) => boolean) =>
      filas.filter(f).length;
    return {
      fecha,
      hoy: fechaLima(),
      feriado: feriado?.nombre ?? null,
      horario: HORARIO,
      filas,
      totales: {
        personal: filas.length,
        asistieron: cuenta((x) => x.estado === EstadoAsistencia.AS),
        tardanzas: cuenta((x) => (x.registro?.tardanzaMin ?? 0) > 0),
        sinMarcar: cuenta((x) => !x.estado),
        sinSalida: cuenta((x) => !!x.registro?.ingreso && !x.registro.salida),
        ausencias: cuenta(
          (x) =>
            !!x.estado &&
            x.estado !== EstadoAsistencia.AS &&
            x.estado !== EstadoAsistencia.FE,
        ),
      },
    };
  }

  /** El mes en cuadrícula: un trabajador por fila y un código por día. */
  async mes(mes: string) {
    const desde = `${mes}-01`;
    const hasta = finDeMes(mes);
    const [personal, registros, feriados] = await Promise.all([
      this.personalControlado(desde, hasta),
      this.asistencias.find({ where: { fecha: Between(desde, hasta) } }),
      this.feriados.find({ where: { fecha: Between(desde, hasta) } }),
    ]);
    const dias = diasEntre(desde, hasta);
    const esFeriado = new Set(feriados.map((f) => f.fecha));
    return {
      mes,
      hoy: fechaLima(),
      dias,
      feriados: feriados.map((f) => ({ fecha: f.fecha, nombre: f.nombre })),
      filas: personal.map((t) => {
        const suyos = registros.filter((r) => r.trabajadorId === t.id);
        const celdas = dias.map((d) => {
          const r = suyos.find((x) => x.fecha === d);
          return r
            ? { estado: r.estado, tardanzaMin: r.tardanzaMin }
            : esFeriado.has(d)
              ? { estado: EstadoAsistencia.FE, tardanzaMin: 0 }
              : null;
        });
        const contar = (e: EstadoAsistencia) =>
          celdas.filter((c) => c?.estado === e).length;
        return {
          trabajador: datosTrabajador(t),
          dias: celdas,
          totales: {
            AS: contar(EstadoAsistencia.AS),
            FJ: contar(EstadoAsistencia.FJ),
            FI: contar(EstadoAsistencia.FI),
            LIC: contar(EstadoAsistencia.LIC),
            PE: contar(EstadoAsistencia.PE),
            FE: contar(EstadoAsistencia.FE),
            tardanzas: celdas.filter((c) => (c?.tardanzaMin ?? 0) > 0).length,
            minutosTarde: celdas.reduce((s, c) => s + (c?.tardanzaMin ?? 0), 0),
          },
        };
      }),
    };
  }

  /** Un día de un trabajador con sus fotos, su ubicación y toda su bitácora. */
  async registro(trabajadorId: string, fecha: string) {
    const t = await this.trabajadores.findOneBy({ id: trabajadorId });
    if (!t) throw new NotFoundException('El trabajador no existe');
    const [r, cambios, feriado] = await Promise.all([
      this.asistencias.findOneBy({ trabajadorId, fecha }),
      this.cambios.find({
        where: { trabajadorId, fecha },
        relations: { usuario: true },
        order: { creadoEn: 'ASC' },
      }),
      this.feriados.findOneBy({ fecha }),
    ]);
    return {
      trabajador: datosTrabajador(t),
      fecha,
      feriado: feriado?.nombre ?? null,
      registro: r ? await this.conFotos(r) : null,
      cambios: cambios.map((c) => ({
        id: c.id,
        en: c.creadoEn,
        accion: c.accion,
        usuario: c.usuario?.nombre ?? '—',
        antes: c.antes,
        despues: c.despues,
        motivo: c.motivo,
      })),
    };
  }

  /**
   * Registra o corrige el día de un trabajador. Conserva el GPS y las selfies que haya
   * marcado, y deja en la bitácora cómo estaba, cómo quedó y el motivo.
   */
  async corregir(usuario: UsuarioAutenticado, dto: CorregirDto) {
    const t = await this.trabajadores.findOneBy({ id: dto.trabajadorId });
    if (!t) throw new NotFoundException('El trabajador no existe');
    if (dto.fecha > fechaLima() && dto.estado === EstadoAsistencia.AS)
      throw new BadRequestException(
        'No se puede dar por asistido un día que aún no llega',
      );
    const actual = await this.asistencias.findOneBy({
      trabajadorId: t.id,
      fecha: dto.fecha,
    });
    const antes = estadoDe(actual);
    const r =
      actual ??
      this.asistencias.create({
        trabajadorId: t.id,
        fecha: dto.fecha,
        origen: OrigenAsistencia.SUPERVISOR,
      });
    // Una hora que no cambió conserva el instante exacto (con segundos) que se marcó.
    const nuevaHora = (h: string | null | undefined, previa: Date | null) =>
      !h
        ? null
        : previa && horaLima(previa) === h
          ? previa
          : instanteLima(dto.fecha, h);
    r.estado = dto.estado;
    r.ingresoEn = nuevaHora(dto.horaIngreso, r.ingresoEn ?? null);
    r.salidaEn = nuevaHora(dto.horaSalida, r.salidaEn ?? null);
    r.tardanzaMin =
      r.ingresoEn && dto.estado === EstadoAsistencia.AS
        ? tardanza(r.ingresoEn)
        : 0;
    r.observacion = dto.observacion ?? null;
    r.actualizadoPorId = usuario.id;
    const guardado = await this.asistencias.save(r);
    await this.anotar(
      t.id,
      dto.fecha,
      AccionAsistencia.CORRECCION,
      usuario.id,
      antes,
      estadoDe(guardado),
      dto.motivo,
    );
    return this.registro(t.id, dto.fecha);
  }

  // ---------- Feriados ----------

  listarFeriados(anio: number) {
    return this.feriados.find({
      where: { fecha: Between(`${anio}-01-01`, `${anio}-12-31`) },
      order: { fecha: 'ASC' },
    });
  }

  async crearFeriado(dto: FeriadoDto) {
    if (await this.feriados.existsBy({ fecha: dto.fecha }))
      throw new ConflictException('Ese día ya es feriado');
    return this.feriados.save(this.feriados.create(dto));
  }

  async quitarFeriado(id: string) {
    const f = await this.feriados.findOneBy({ id });
    if (!f) throw new NotFoundException('El feriado no existe');
    await this.feriados.delete(id);
  }

  // ---------- Para el Excel y el tareo ----------

  /** Registros y personal de un rango, para el Excel. */
  async paraExcel(desde: string, hasta: string) {
    const [personal, registros, feriados] = await Promise.all([
      this.personalControlado(desde, hasta),
      this.asistencias.find({ where: { fecha: Between(desde, hasta) } }),
      this.feriados.find({ where: { fecha: Between(desde, hasta) } }),
    ]);
    return { personal, registros, feriados };
  }

  // ---------- Ayudas ----------

  private resumen(r: Asistencia) {
    return {
      id: r.id,
      fecha: r.fecha,
      estado: r.estado,
      origen: r.origen,
      ingreso: r.ingresoEn ? horaLima(r.ingresoEn) : null,
      salida: r.salidaEn ? horaLima(r.salidaEn) : null,
      ingresoEn: r.ingresoEn,
      salidaEn: r.salidaEn,
      tardanzaMin: r.tardanzaMin,
      observacion: r.observacion,
    };
  }

  private async conFotos(r: Asistencia) {
    const url = async (clave: string | null) =>
      clave && this.storage.configurado
        ? await this.storage.urlParaDescargar(clave)
        : null;
    const ubicacion = (
      lat: number | null,
      lng: number | null,
      precision: number | null,
    ) => (lat === null || lng === null ? null : { lat, lng, precision });
    return {
      ...this.resumen(r),
      ingresoFoto: await url(r.ingresoFoto),
      salidaFoto: await url(r.salidaFoto),
      ingresoUbicacion: ubicacion(
        r.ingresoLat,
        r.ingresoLng,
        r.ingresoPrecision,
      ),
      salidaUbicacion: ubicacion(r.salidaLat, r.salidaLng, r.salidaPrecision),
    };
  }

  private anotar(
    trabajadorId: string,
    fecha: string,
    accion: AccionAsistencia,
    usuarioId: string,
    antes: Record<string, unknown> | null,
    despues: Record<string, unknown> | null,
    motivo: string | null,
  ) {
    return this.cambios.save(
      this.cambios.create({
        trabajadorId,
        fecha,
        accion,
        usuarioId,
        antes,
        despues,
        motivo,
      }),
    );
  }
}
