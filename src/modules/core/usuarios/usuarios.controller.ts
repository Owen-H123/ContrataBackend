import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import type { UsuarioAutenticado } from '../../../core/auth/types/usuario-autenticado.js';
import { CurrentUser } from '../../../core/decorators/current-user.decorator.js';
import { Roles } from '../../../core/decorators/roles.decorator.js';
import { Rol } from '../../../shared/enums/rol.enum.js';
import { idSchema } from '../../../shared/validation/id.schema.js';
import {
  type ActualizarUsuarioDto,
  actualizarUsuarioSchema,
  type CrearUsuarioDto,
  crearUsuarioSchema,
} from './dto/usuario.schema.js';
import { UsuariosService } from './usuarios.service.js';

/**
 * Usuarios: los administra el administrador y también el supervisor, pero el supervisor
 * no crea ni edita administradores ni da permisos para aprobar o abonar dinero.
 */
@Roles(Rol.ADMIN, Rol.SUPERVISOR)
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @Get()
  listar() {
    return this.usuarios.listar();
  }

  @Post()
  async crear(
    @Body({ schema: crearUsuarioSchema }) dto: CrearUsuarioDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    this.usuarios.exigirPuedeGestionar(actor, null, dto);
    return this.usuarios.crear(dto);
  }

  @Patch(':id')
  async actualizar(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: actualizarUsuarioSchema }) dto: ActualizarUsuarioDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    this.usuarios.exigirPuedeGestionar(
      actor,
      await this.usuarios.obtener(id),
      dto,
    );
    return this.usuarios.actualizar(id, dto);
  }
}
