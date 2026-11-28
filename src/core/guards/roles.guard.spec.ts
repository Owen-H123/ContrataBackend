import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Rol } from '../../shared/enums/rol.enum.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { RolesGuard } from './roles.guard.js';

function contextoCon(rol?: Rol): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({
      getRequest: () => ({
        usuario: rol ? { id: '1', nombre: 'Prueba', rol } : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

function guardCon(roles: Rol[] | undefined, publica = false): RolesGuard {
  const reflector = new Reflector();
  vi.spyOn(reflector, 'getAllAndOverride').mockImplementation((clave) =>
    clave === IS_PUBLIC_KEY ? publica : roles,
  );
  return new RolesGuard(reflector);
}

describe('RolesGuard', () => {
  it('deja pasar cuando la ruta no pide roles', () => {
    expect(guardCon(undefined).canActivate(contextoCon(Rol.TECNICO))).toBe(
      true,
    );
  });

  it('deja pasar al rol permitido', () => {
    expect(guardCon([Rol.ADMIN]).canActivate(contextoCon(Rol.ADMIN))).toBe(
      true,
    );
  });

  it('rechaza al rol no permitido', () => {
    expect(() =>
      guardCon([Rol.ADMIN]).canActivate(contextoCon(Rol.TECNICO)),
    ).toThrow(ForbiddenException);
  });

  it('rechaza cuando no hay usuario', () => {
    expect(() => guardCon([Rol.ADMIN]).canActivate(contextoCon())).toThrow(
      ForbiddenException,
    );
  });

  it('el rol PERSONAL no entra a rutas sin @Roles', () => {
    expect(() =>
      guardCon(undefined).canActivate(contextoCon(Rol.PERSONAL)),
    ).toThrow(ForbiddenException);
  });

  it('el rol PERSONAL entra donde la ruta lo nombra', () => {
    expect(
      guardCon([Rol.ADMIN, Rol.PERSONAL]).canActivate(
        contextoCon(Rol.PERSONAL),
      ),
    ).toBe(true);
  });

  it('una ruta pública sin @Roles sigue abierta (sin usuario)', () => {
    expect(guardCon(undefined).canActivate(contextoCon())).toBe(true);
  });

  it('una ruta pública dentro de un controlador con @Roles sigue abierta (el login)', () => {
    expect(guardCon([Rol.ADMIN], true).canActivate(contextoCon())).toBe(true);
  });
});
