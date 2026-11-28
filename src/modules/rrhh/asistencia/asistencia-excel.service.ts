import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  RegimenTrabajador,
  TipoTrabajador,
} from '../entities/trabajador.entity.js';
import { AsistenciaService } from './asistencia.service.js';
import { EstadoAsistencia } from './entities/asistencia.entity.js';
import { diasEntre, fechaLima, finDeMes, horaLima } from './horario.js';

const AZUL_TITULO = 'FF1F4E78';
const AZUL_ENCABEZADO = 'FF4472C4';
const FRANJA = 'FFF3F6FA';
const ESTADOS = Object.values(EstadoAsistencia).join(',');

/** Hora del día como la guarda Excel (fracción del día sobre el 30/12/1899). */
const horaExcel = (d: Date) => {
  const [h, m] = horaLima(d).split(':').map(Number);
  return new Date(Date.UTC(1899, 11, 30, h, m));
};

/**
 * Exporta la asistencia con el formato de la plantilla «Registro de Asistencia RYSCOM»:
 * hoja REGISTRO_ASISTENCIA, una fila por trabajador y día, con FECHA, ID TRABAJADOR,
 * TRABAJADOR, TIPO, ESTADO, HORA INGRESO, HORA SALIDA y OBSERVACIONES. Sin fórmulas que
 * dependan de otro libro: el ID y el TIPO salen de la ficha de cada trabajador.
 */
@Injectable()
export class AsistenciaExcelService {
  constructor(private readonly asistencia: AsistenciaService) {}

  async generar(anio: number, mes?: number) {
    const desde = mes
      ? `${anio}-${String(mes).padStart(2, '0')}-01`
      : `${anio}-01-01`;
    const hasta = mes ? finDeMes(desde.slice(0, 7)) : `${anio}-12-31`;
    const { personal, registros, feriados } = await this.asistencia.paraExcel(
      desde,
      hasta,
    );
    const dias = diasEntre(desde, hasta);
    const feriado = new Map(feriados.map((f) => [f.fecha, f.nombre]));

    const libro = new ExcelJS.Workbook();
    libro.creator = 'Sistema RYSCOM';
    const h = libro.addWorksheet('REGISTRO_ASISTENCIA', {
      views: [{ state: 'frozen', ySplit: 4, showGridLines: false }],
    });
    h.columns = [14, 14, 38, 16, 14, 16, 16, 34].map((width) => ({ width }));
    const arial = (
      extra: Partial<ExcelJS.Font> = {},
    ): Partial<ExcelJS.Font> => ({
      name: 'Arial',
      size: 10,
      ...extra,
    });

    // Título y nota, como en la plantilla.
    h.mergeCells('A1:H1');
    const t = h.getCell('A1');
    t.value = 'RYSCOM H&M S.A.C. | REGISTRO GENERAL DE ASISTENCIA';
    t.font = arial({ bold: true, size: 15, color: { argb: 'FFFFFFFF' } });
    t.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: AZUL_TITULO },
    };
    t.alignment = { horizontal: 'center', vertical: 'middle' };
    h.getRow(1).height = 30;

    h.mergeCells('A2:H2');
    const n = h.getCell('A2');
    const periodo = mes ? `${desde.slice(5, 7)}/${anio}` : `${anio}`;
    n.value =
      `Periodo ${periodo}. Generado por el sistema RYSCOM el ${fechaLima().split('-').reverse().join('/')}. ` +
      'Seleccione el filtro de TRABAJADOR para ver sus fechas. Estados: AS asistió · FJ falta justificada · ' +
      'FI falta injustificada · LIC licencia · PE permiso · FE feriado.';
    n.font = arial({ italic: true, color: { argb: 'FF404040' } });
    n.alignment = { vertical: 'middle', wrapText: true };
    h.getRow(2).height = 31.9;

    const encabezado = h.getRow(4);
    encabezado.values = [
      'FECHA',
      'ID TRABAJADOR',
      'TRABAJADOR',
      'TIPO',
      'ESTADO',
      'HORA INGRESO',
      'HORA SALIDA',
      'OBSERVACIONES',
    ];
    encabezado.height = 31.9;
    encabezado.eachCell((c) => {
      c.font = {
        name: 'Calibri',
        size: 11,
        bold: true,
        color: { argb: 'FFFFFFFF' },
      };
      c.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: AZUL_ENCABEZADO },
      };
      c.alignment = {
        horizontal: 'center',
        vertical: 'middle',
        wrapText: true,
      };
    });

    // Una fila por trabajador y día, agrupadas por trabajador.
    let fila = 5;
    personal.forEach((trabajador, i) => {
      const tipo =
        trabajador.regimen ??
        (trabajador.tipo === TipoTrabajador.FIJO
          ? RegimenTrabajador.PLANILLA
          : RegimenTrabajador.TECNICO);
      const suyos = new Map(
        registros
          .filter((r) => r.trabajadorId === trabajador.id)
          .map((r) => [r.fecha, r]),
      );
      for (const d of dias) {
        const r = suyos.get(d);
        const estado =
          r?.estado ?? (feriado.has(d) ? EstadoAsistencia.FE : null);
        const notas = [
          r && r.tardanzaMin > 0 ? `Tardanza ${r.tardanzaMin} min` : null,
          !r && feriado.has(d) ? feriado.get(d) : null,
          r?.observacion ?? null,
          r?.ingresoEn && !r.salidaEn && d < fechaLima()
            ? 'Sin marca de salida'
            : null,
        ].filter(Boolean);
        const row = h.getRow(fila);
        row.values = [
          new Date(`${d}T00:00:00Z`),
          trabajador.codigo ?? '',
          trabajador.nombres,
          tipo,
          estado ?? '',
          r?.ingresoEn ? horaExcel(r.ingresoEn) : null,
          r?.salidaEn ? horaExcel(r.salidaEn) : null,
          notas.join(' · '),
        ];
        row.eachCell({ includeEmpty: true }, (c, col) => {
          c.font = arial(col === 2 ? { color: { argb: 'FF666666' } } : {});
          c.alignment = { vertical: 'middle' };
          if (i % 2 === 1)
            c.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: FRANJA },
            };
        });
        row.getCell(1).numFmt = 'mm-dd-yy';
        row.getCell(6).numFmt = 'h:mm';
        row.getCell(7).numFmt = 'h:mm';
        row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(5).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [`"${ESTADOS}"`],
          showErrorMessage: true,
          errorTitle: 'Estado no válido',
          error: 'Use AS, FJ, FI, LIC, PE o FE.',
        };
        fila++;
      }
    });
    h.autoFilter = { from: 'A4', to: `H${Math.max(fila - 1, 4)}` };

    const nombre = mes
      ? `registro-asistencia-${desde.slice(0, 7)}.xlsx`
      : `registro-asistencia-${anio}.xlsx`;
    return {
      nombre,
      contenido: Buffer.from(await libro.xlsx.writeBuffer()),
    };
  }
}
