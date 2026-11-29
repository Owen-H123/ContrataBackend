export enum Rol {
  ADMIN = 'ADMIN',
  SUPERVISOR = 'SUPERVISOR',
  TECNICO = 'TECNICO',
  /**
   * Personal que solo marca su asistencia. No entra a ninguna otra ruta: el RolesGuard lo
   * rechaza salvo donde la ruta lo nombre en @Roles().
   */
  PERSONAL = 'PERSONAL',
}

/** Todos los roles, para las rutas que también puede usar el rol PERSONAL (sesión, avisos). */
export const TODOS_LOS_ROLES = Object.values(Rol);
