import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import type { UsuarioAutenticado } from '../../../core/auth/types/usuario-autenticado.js';
import { CurrentUser } from '../../../core/decorators/current-user.decorator.js';
import { Roles } from '../../../core/decorators/roles.decorator.js';
import { Rol, TODOS_LOS_ROLES } from '../../../shared/enums/rol.enum.js';
import { idSchema } from '../../../shared/validation/id.schema.js';
import { PersonalService } from '../personal.service.js';
import { AsistenciaExcelService } from './asistencia-excel.service.js';
import { AsistenciaService } from './asistencia.service.js';
import {
  type AnioDto,
  anioSchema,
  type CorregirDto,
  corregirSchema,
  type DiaDto,
  diaSchema,
  type ExcelDto,
  excelSchema,
  type FeriadoDto,
  feriadoSchema,
  type MarcarDto,
  marcarSchema,
  type MesDto,
  mesSchema,
  type PedirSelfieDto,
  pedirSelfieSchema,
  type RegistroDto,
  registroSchema,
} from './dto/asistencia.schema.js';

/**
 * Asistencia. Cualquier usuario enlazado a su ficha de personal marca su ingreso y salida;
 * el control (tablero, correcciones y Excel) es del supervisor y el administrador.
 */
@Roles(Rol.ADMIN, Rol.SUPERVISOR)
@Controller('asistencia')
export class AsistenciaController {
  constructor(
    private readonly asistencia: AsistenciaService,
    private readonly excel: AsistenciaExcelService,
    private readonly personal: PersonalService,
  ) {}

  /**
   * Fichas del personal sin montos (nombre, DNI, código y si ya tiene usuario), para
   * enlazar un usuario a su ficha. El supervisor no ve lo que gana cada uno.
   */
  @Get('fichas')
  async fichas() {
    const lista = await this.personal.listar({});
    return lista.map((t) => ({
      id: t.id,
      nombres: t.nombres,
      dni: t.dni,
      codigo: t.codigo,
      cargo: t.cargo,
      activo: t.activo,
      acceso: t.acceso,
    }));
  }

  // ---------- El trabajador ----------

  @Roles(...TODOS_LOS_ROLES)
  @Get('mia')
  mia(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query({ schema: mesSchema.partial() }) q: Partial<MesDto>,
  ) {
    return this.asistencia.mia(usuario, q.mes);
  }

  @Roles(...TODOS_LOS_ROLES)
  @Post('selfie')
  pedirSelfie(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body({ schema: pedirSelfieSchema }) dto: PedirSelfieDto,
  ) {
    return this.asistencia.pedirSelfie(usuario, dto);
  }

  @Roles(...TODOS_LOS_ROLES)
  @Post('marcar')
  marcar(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body({ schema: marcarSchema }) dto: MarcarDto,
  ) {
    return this.asistencia.marcar(usuario, dto);
  }

  // ---------- Control ----------

  @Get('dia')
  dia(@Query({ schema: diaSchema }) q: DiaDto) {
    return this.asistencia.dia(q.fecha);
  }

  @Get('mes')
  mes(@Query({ schema: mesSchema }) q: MesDto) {
    return this.asistencia.mes(q.mes);
  }

  @Get('registro')
  registro(@Query({ schema: registroSchema }) q: RegistroDto) {
    return this.asistencia.registro(q.trabajadorId, q.fecha);
  }

  @Put('registro')
  corregir(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body({ schema: corregirSchema }) dto: CorregirDto,
  ) {
    return this.asistencia.corregir(usuario, dto);
  }

  /** La asistencia del año (o de un mes) con el formato de la plantilla de RYSCOM. */
  @Get('excel')
  async exportar(
    @Query({ schema: excelSchema }) q: ExcelDto,
    @Res() res: Response,
  ) {
    const { nombre, contenido } = await this.excel.generar(q.anio, q.mes);
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Content-Length': String(contenido.length),
    });
    res.end(contenido);
  }

  // ---------- Feriados ----------

  @Roles(...TODOS_LOS_ROLES)
  @Get('feriados')
  feriados(@Query({ schema: anioSchema }) q: AnioDto) {
    return this.asistencia.listarFeriados(q.anio);
  }

  @Roles(Rol.ADMIN, Rol.SUPERVISOR)
  @Post('feriados')
  crearFeriado(@Body({ schema: feriadoSchema }) dto: FeriadoDto) {
    return this.asistencia.crearFeriado(dto);
  }

  @Roles(Rol.ADMIN, Rol.SUPERVISOR)
  @Delete('feriados/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  quitarFeriado(@Param('id', { schema: idSchema }) id: string) {
    return this.asistencia.quitarFeriado(id);
  }
}
