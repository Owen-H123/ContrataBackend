import { MigrationInterface, QueryRunner } from 'typeorm';

/** Asistencia: marcas con GPS y selfie, bitácora de cambios, feriados y el rol PERSONAL. */
export class Asistencia1795828024224 implements MigrationInterface {
  name = 'Asistencia1795828024224';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."asistencias_estado_enum" AS ENUM('AS', 'FJ', 'FI', 'LIC', 'PE', 'FE')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."asistencias_origen_enum" AS ENUM('APP', 'SUPERVISOR')`,
    );
    await queryRunner.query(
      `CREATE TABLE "asistencias" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "creado_en" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "actualizado_en" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "trabajador_id" uuid NOT NULL, "fecha" date NOT NULL, "estado" "public"."asistencias_estado_enum" NOT NULL, "origen" "public"."asistencias_origen_enum" NOT NULL, "ingreso_en" TIMESTAMP WITH TIME ZONE, "ingreso_lat" numeric(9,6), "ingreso_lng" numeric(9,6), "ingreso_precision" integer, "ingreso_foto" character varying(300), "salida_en" TIMESTAMP WITH TIME ZONE, "salida_lat" numeric(9,6), "salida_lng" numeric(9,6), "salida_precision" integer, "salida_foto" character varying(300), "tardanza_min" integer NOT NULL DEFAULT '0', "observacion" character varying(300), "actualizado_por_id" uuid, CONSTRAINT "uq_asistencia_trabajador_fecha" UNIQUE ("trabajador_id", "fecha"), CONSTRAINT "PK_f7eb09d44d6c7dd4ccc6eb29af8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_26b5bec2a6a15ee53c2c5d2b8a" ON "asistencias"  ("trabajador_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d065fe41e31a5a38eabcbb00f6" ON "asistencias"  ("fecha") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."cambios_asistencia_accion_enum" AS ENUM('INGRESO', 'SALIDA', 'CORRECCION')`,
    );
    await queryRunner.query(
      `CREATE TABLE "cambios_asistencia" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "creado_en" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "trabajador_id" uuid NOT NULL, "fecha" date NOT NULL, "accion" "public"."cambios_asistencia_accion_enum" NOT NULL, "usuario_id" uuid, "antes" jsonb, "despues" jsonb, "motivo" character varying(300), CONSTRAINT "PK_0214d101a672f7203248c291742" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_83d59e0f9efa3b5e5907f70027" ON "cambios_asistencia"  ("trabajador_id", "fecha") `,
    );
    await queryRunner.query(
      `CREATE TABLE "feriados" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "creado_en" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "actualizado_en" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fecha" date NOT NULL, "nombre" character varying(120) NOT NULL, CONSTRAINT "UQ_b7e24097e75dd79323b0f9af441" UNIQUE ("fecha"), CONSTRAINT "PK_5f85b3ce0b3bcafc6b6f2100209" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "trabajadores" ADD "codigo" character varying(10)`,
    );
    await queryRunner.query(
      `ALTER TABLE "trabajadores" ADD CONSTRAINT "UQ_6df3beb5b00bdd2582f17fd4503" UNIQUE ("codigo")`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."trabajadores_regimen_enum" AS ENUM('PLANILLA', 'RH', 'TECNICO')`,
    );
    await queryRunner.query(
      `ALTER TABLE "trabajadores" ADD "regimen" "public"."trabajadores_regimen_enum"`,
    );
    await queryRunner.query(`ALTER TABLE "usuarios" ADD "trabajador_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "usuarios" ADD CONSTRAINT "UQ_21acbe6dac4a10bd842eb62453d" UNIQUE ("trabajador_id")`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."usuarios_rol_enum" ADD VALUE 'PERSONAL'`,
    );
    await queryRunner.query(
      `ALTER TABLE "usuarios" ADD CONSTRAINT "FK_21acbe6dac4a10bd842eb62453d" FOREIGN KEY ("trabajador_id") REFERENCES "trabajadores"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asistencias" ADD CONSTRAINT "FK_26b5bec2a6a15ee53c2c5d2b8ab" FOREIGN KEY ("trabajador_id") REFERENCES "trabajadores"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asistencias" ADD CONSTRAINT "FK_770e3ae9baf62ff126d8ae691f3" FOREIGN KEY ("actualizado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cambios_asistencia" ADD CONSTRAINT "FK_85a20ecbd74493074b847cee3da" FOREIGN KEY ("trabajador_id") REFERENCES "trabajadores"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cambios_asistencia" ADD CONSTRAINT "FK_72fc9412d62a2e963c5bd5c6576" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    // Feriados nacionales del Perú 2026 y 2027 (se pueden editar en Asistencia).
    await queryRunner.query(
      `INSERT INTO "feriados" ("fecha", "nombre") VALUES ('2026-01-01', 'Año Nuevo'), ('2026-04-02', 'Jueves Santo'), ('2026-04-03', 'Viernes Santo'), ('2026-05-01', 'Día del Trabajo'), ('2026-06-07', 'Batalla de Arica y Día de la Bandera'), ('2026-06-29', 'San Pedro y San Pablo'), ('2026-07-23', 'Día de la Fuerza Aérea del Perú'), ('2026-07-28', 'Fiestas Patrias'), ('2026-07-29', 'Fiestas Patrias'), ('2026-08-06', 'Batalla de Junín'), ('2026-08-30', 'Santa Rosa de Lima'), ('2026-10-08', 'Combate de Angamos'), ('2026-11-01', 'Todos los Santos'), ('2026-12-08', 'Inmaculada Concepción'), ('2026-12-09', 'Batalla de Ayacucho'), ('2026-12-25', 'Navidad'), ('2027-01-01', 'Año Nuevo'), ('2027-03-25', 'Jueves Santo'), ('2027-03-26', 'Viernes Santo'), ('2027-05-01', 'Día del Trabajo'), ('2027-06-07', 'Batalla de Arica y Día de la Bandera'), ('2027-06-29', 'San Pedro y San Pablo'), ('2027-07-23', 'Día de la Fuerza Aérea del Perú'), ('2027-07-28', 'Fiestas Patrias'), ('2027-07-29', 'Fiestas Patrias'), ('2027-08-06', 'Batalla de Junín'), ('2027-08-30', 'Santa Rosa de Lima'), ('2027-10-08', 'Combate de Angamos'), ('2027-11-01', 'Todos los Santos'), ('2027-12-08', 'Inmaculada Concepción'), ('2027-12-09', 'Batalla de Ayacucho'), ('2027-12-25', 'Navidad') ON CONFLICT ("fecha") DO NOTHING`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cambios_asistencia" DROP CONSTRAINT "FK_72fc9412d62a2e963c5bd5c6576"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cambios_asistencia" DROP CONSTRAINT "FK_85a20ecbd74493074b847cee3da"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asistencias" DROP CONSTRAINT "FK_770e3ae9baf62ff126d8ae691f3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asistencias" DROP CONSTRAINT "FK_26b5bec2a6a15ee53c2c5d2b8ab"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usuarios" DROP CONSTRAINT "FK_21acbe6dac4a10bd842eb62453d"`,
    );
    // Los usuarios del rol PERSONAL quedan como técnicos desactivados (sin acceso).
    await queryRunner.query(
      `UPDATE "usuarios" SET "rol" = 'TECNICO', "activo" = false WHERE "rol" = 'PERSONAL'`,
    );
    await queryRunner.query(
      `ALTER TABLE "usuarios" ALTER COLUMN "rol" DROP DEFAULT`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."usuarios_rol_enum_old" AS ENUM('ADMIN', 'SUPERVISOR', 'TECNICO')`,
    );
    await queryRunner.query(
      `ALTER TABLE "usuarios" ALTER COLUMN "rol" TYPE "public"."usuarios_rol_enum_old" USING "rol"::"text"::"public"."usuarios_rol_enum_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."usuarios_rol_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."usuarios_rol_enum_old" RENAME TO "usuarios_rol_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usuarios" ALTER COLUMN "rol" SET DEFAULT 'TECNICO'`,
    );
    await queryRunner.query(
      `ALTER TABLE "usuarios" DROP CONSTRAINT "UQ_21acbe6dac4a10bd842eb62453d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usuarios" DROP COLUMN "trabajador_id"`,
    );
    await queryRunner.query(`ALTER TABLE "trabajadores" DROP COLUMN "regimen"`);
    await queryRunner.query(`DROP TYPE "public"."trabajadores_regimen_enum"`);
    await queryRunner.query(
      `ALTER TABLE "trabajadores" DROP CONSTRAINT "UQ_6df3beb5b00bdd2582f17fd4503"`,
    );
    await queryRunner.query(`ALTER TABLE "trabajadores" DROP COLUMN "codigo"`);
    await queryRunner.query(`DROP TABLE "feriados"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_83d59e0f9efa3b5e5907f70027"`,
    );
    await queryRunner.query(`DROP TABLE "cambios_asistencia"`);
    await queryRunner.query(
      `DROP TYPE "public"."cambios_asistencia_accion_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d065fe41e31a5a38eabcbb00f6"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_26b5bec2a6a15ee53c2c5d2b8a"`,
    );
    await queryRunner.query(`DROP TABLE "asistencias"`);
    await queryRunner.query(`DROP TYPE "public"."asistencias_origen_enum"`);
    await queryRunner.query(`DROP TYPE "public"."asistencias_estado_enum"`);
  }
}
