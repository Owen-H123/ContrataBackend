import { Permiso } from '../../../shared/enums/permiso.enum.js';
import { Rol } from '../../../shared/enums/rol.enum.js';
import { limiteSupervisor } from './usuarios.service.js';

const sup = { rol: Rol.SUPERVISOR };
const admin = { rol: Rol.ADMIN };
const tecnico = { rol: Rol.TECNICO, permisos: [] as Permiso[] };

describe('limiteSupervisor', () => {
  it('el administrador puede todo', () => {
    expect(
      limiteSupervisor(
        admin,
        { rol: Rol.ADMIN, permisos: [] },
        { rol: Rol.ADMIN },
      ),
    ).toBeNull();
  });

  it('el supervisor crea técnicos, personal y supervisores que piden dinero', () => {
    expect(limiteSupervisor(sup, null, { rol: Rol.TECNICO })).toBeNull();
    expect(limiteSupervisor(sup, null, { rol: Rol.PERSONAL })).toBeNull();
    expect(
      limiteSupervisor(sup, null, {
        rol: Rol.SUPERVISOR,
        permisos: [Permiso.PEDIR_DINERO],
      }),
    ).toBeNull();
  });

  it('el supervisor no crea administradores ni convierte a nadie en administrador', () => {
    expect(limiteSupervisor(sup, null, { rol: Rol.ADMIN })).toMatch(
      /administrador/,
    );
    expect(limiteSupervisor(sup, tecnico, { rol: Rol.ADMIN })).toMatch(
      /administrador/,
    );
  });

  it('el supervisor no edita a un administrador', () => {
    expect(
      limiteSupervisor(sup, { rol: Rol.ADMIN, permisos: [] }, { permisos: [] }),
    ).toMatch(/administrador/);
  });

  it('el supervisor no da ni quita los permisos de aprobar o abonar', () => {
    expect(
      limiteSupervisor(sup, tecnico, { permisos: [Permiso.APROBAR_DINERO] }),
    ).toMatch(/aprobar/);
    expect(
      limiteSupervisor(
        sup,
        { rol: Rol.SUPERVISOR, permisos: [Permiso.ABONAR_DINERO] },
        { permisos: [] },
      ),
    ).toMatch(/aprobar/);
  });

  it('el supervisor puede editar a quien ya tiene esos permisos si no los toca', () => {
    expect(
      limiteSupervisor(
        sup,
        { rol: Rol.SUPERVISOR, permisos: [Permiso.APROBAR_DINERO] },
        { permisos: [Permiso.APROBAR_DINERO, Permiso.PEDIR_DINERO] },
      ),
    ).toBeNull();
  });
});
