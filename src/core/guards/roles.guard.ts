import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import { Rol } from '../../shared/enums/rol.enum.js';
import type { RequestConUsuario } from '../auth/types/usuario-autenticado.js';

/**
 * Aplica @Roles(): rechaza al usuario cuyo rol no está en la lista de la ruta.
 * Una ruta sin @Roles() es para cualquier usuario con sesión, salvo el rol PERSONAL
 * (solo marca asistencia): a él se le cierra todo lo que no lo nombre explícitamente.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Las rutas públicas (como el login) no tienen usuario: no se revisa el rol.
    const publica = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (publica) return true;
    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    const { usuario } = context.switchToHttp().getRequest<RequestConUsuario>();
    if (!roles || roles.length === 0) {
      if (usuario?.rol === Rol.PERSONAL)
        throw new ForbiddenException('Tu usuario solo puede marcar asistencia');
      return true;
    }

    if (!usuario || !roles.includes(usuario.rol)) {
      throw new ForbiddenException('Tu rol no tiene permiso para esta acción');
    }
    return true;
  }
}
