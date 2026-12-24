/**
 * Premium monthly Excel report for Perspective barberia (ExcelJS).
 * Generates a real .xlsx workbook with styled sheets, filters and frozen headers.
 */
import ExcelJS from 'exceljs';
import { STATUSES, todayISO } from '../domain/appointments.js';
import { buildMonthlyReportData, monthKeyFromISO } from '../domain/report-data.js';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const CURRENCY_FMT = '"$" #,##0';
const DATE_FMT = 'dd/mm/yyyy';

// Palette aligned with the app (dark charcoal + gold) and Excel green.
const C = {
  dark: 'FF111111',
  elevated: 'FF1A1A1A',
  soft: 'FF242424',
  ink: 'FFF5F1E8',
  inkSoft: 'FFCFC6B5',
  gold: 'FFD4AF37',
  green: 'FF14522D',
  greenBright: 'FF217346',
  white: 'FFFFFFFF',
  rowAlt: 'FFF7F4EC',
  line: 'FFE2DCCE',
  lineDark: 'FF33302A',
  completedFill: 'FFE6F4EA',
  completedText: 'FF14522D',
  pendingFill: 'FFFDF4DC',
  pendingText: 'FF8A5E00',
  cancelledFill: 'FFFBE9E7',
  cancelledText: 'FF8C352D',
};

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: C.line } },
  left: { style: 'thin', color: { argb: C.line } },
  bottom: { style: 'thin', color: { argb: C.line } },
  right: { style: 'thin', color: { argb: C.line } },
};

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.elevated } };
const BAND_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.dark } };
const GOLD_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.gold } };
const GREEN_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.green } };
const SOFT_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.soft } };
const WHITE_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.white } };
const ALT_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.rowAlt } };

const STATUS_STYLE = {
  [STATUSES.COMPLETED]: {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: C.completedFill } },
    font: { name: 'Calibri', size: 11, bold: true, color: { argb: C.completedText } },
  },
  [STATUSES.PENDING]: {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: C.pendingFill } },
    font: { name: 'Calibri', size: 11, bold: true, color: { argb: C.pendingText } },
  },
  [STATUSES.CANCELLED]: {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: C.cancelledFill } },
    font: { name: 'Calibri', size: 11, bold: true, color: { argb: C.cancelledText } },
  },
};

function applyStyle(cell, style) {
  if (style.fill) cell.fill = style.fill;
  if (style.font) cell.font = style.font;
  if (style.alignment) cell.alignment = style.alignment;
  if (style.border) cell.border = style.border;
  if (style.numFmt) cell.numFmt = style.numFmt;
}

function styleRange(ws, r1, c1, r2, c2, style) {
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      applyStyle(ws.getCell(r, c), style);
    }
  }
}

function banner(ws, lastCol, title, subtitle, meta) {
  ws.mergeCells(1, 1, 2, lastCol);
  ws.getCell(1, 1).value = title;
  styleRange(ws, 1, 1, 2, lastCol, {
    fill: BAND_FILL,
    font: { name: 'Calibri', size: 20, bold: true, color: { argb: C.gold } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
  });
  ws.getRow(1).height = 22;
  ws.getRow(2).height = 22;

  ws.mergeCells(3, 1, 3, lastCol);
  ws.getCell(3, 1).value = subtitle;
  styleRange(ws, 3, 1, 3, lastCol, {
    fill: HEADER_FILL,
    font: { name: 'Calibri', size: 12, bold: true, color: { argb: C.ink } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
  });
  ws.getRow(3).height = 24;

  ws.mergeCells(4, 1, 4, lastCol);
  ws.getCell(4, 1).value = meta;
  styleRange(ws, 4, 1, 4, lastCol, {
    fill: SOFT_FILL,
    font: { name: 'Calibri', size: 10, color: { argb: C.inkSoft } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
  });
  ws.getRow(4).height = 20;
  ws.getRow(5).height = 8;
}

function sectionBar(ws, row, lastCol, label) {
  ws.mergeCells(row, 1, row, lastCol);
  ws.getCell(row, 1).value = label;
  styleRange(ws, row, 1, row, lastCol, {
    fill: GREEN_FILL,
    font: { name: 'Calibri', size: 11, bold: true, color: { argb: C.white } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
  });
  ws.getRow(row).height = 24;
}

function tableHeader(ws, row, headers, { dark = false } = {}) {
  headers.forEach((label, idx) => {
    const cell = ws.getCell(row, idx + 1);
    cell.value = label;
    applyStyle(cell, {
      fill: dark ? HEADER_FILL : GOLD_FILL,
      font: {
        name: 'Calibri',
        size: 11,
        bold: true,
        color: { argb: dark ? C.gold : C.dark },
      },
      alignment: { vertical: 'middle', horizontal: idx === 0 ? 'left' : 'center', indent: idx === 0 ? 1 : 0 },
      border: THIN_BORDER,
    });
  });
  ws.getRow(row).height = 26;
}

function mergedHeader(ws, row, c1, c2, label, dark = false, align = 'left') {
  if (c2 > c1) ws.mergeCells(row, c1, row, c2);
  ws.getCell(row, c1).value = label;
  styleRange(ws, row, c1, row, c2, {
    fill: dark ? HEADER_FILL : GOLD_FILL,
    font: { name: 'Calibri', size: 11, bold: true, color: { argb: dark ? C.gold : C.dark } },
    alignment: { vertical: 'middle', horizontal: align, indent: align === 'left' ? 1 : 0 },
    border: THIN_BORDER,
  });
}

function dataCell(cell, value, { alternate = false, numFmt = null, align = 'left', bold = false } = {}) {
  cell.value = value;
  applyStyle(cell, {
    fill: alternate ? ALT_FILL : WHITE_FILL,
    font: { name: 'Calibri', size: 11, bold, color: { argb: C.dark } },
    alignment: { vertical: 'middle', horizontal: align, indent: align === 'left' ? 1 : 0 },
    border: THIN_BORDER,
    numFmt,
  });
}

function kpiCard(ws, labelRow, valueRow, c1, c2, label, value, { currency = false, accent = C.gold } = {}) {
  ws.mergeCells(labelRow, c1, labelRow, c2);
  ws.mergeCells(valueRow, c1, valueRow, c2);
  ws.getCell(labelRow, c1).value = label;
  ws.getCell(valueRow, c1).value = value;
  styleRange(ws, labelRow, c1, labelRow, c2, {
    fill: SOFT_FILL,
    font: { name: 'Calibri', size: 9, bold: true, color: { argb: C.inkSoft } },
    alignment: { vertical: 'middle', horizontal: 'center' },
    border: { ...THIN_BORDER, bottom: { style: 'medium', color: { argb: accent } } },
  });
  styleRange(ws, valueRow, c1, valueRow, c2, {
    fill: HEADER_FILL,
    font: { name: 'Calibri', size: 16, bold: true, color: { argb: accent } },
    alignment: { vertical: 'middle', horizontal: 'center' },
    border: THIN_BORDER,
    numFmt: currency ? CURRENCY_FMT : '#,##0',
  });
  ws.getRow(labelRow).height = 20;
  ws.getRow(valueRow).height = 32;
}

function setColumnWidths(ws, widths) {
  widths.forEach((width, i) => { ws.getColumn(i + 1).width = width; });
}

// ExcelJS serializes dates from UTC components; using Date.UTC keeps the
// calendar day exact in every timezone (no off-by-one near midnight).
function parseExcelDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function buildSummarySheet(wb, data) {
  const ws = wb.addWorksheet('RESUMEN', {
    views: [{ state: 'frozen', ySplit: 5 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true },
  });
  setColumnWidths(ws, [24, 20, 20, 20, 20, 20, 20, 20]);

  banner(
    ws, 8,
    'PERSPECTIVE BARBERÍA',
    'INFORME MENSUAL',
    `Mes: ${data.monthLabel}   ·   Generado: ${data.generatedDateAR}   ·   Datos reales de la agenda`
  );

  sectionBar(ws, 6, 8, 'INDICADORES DE ACTIVIDAD');
  kpiCard(ws, 7, 8, 1, 2, 'TURNOS DEL MES', data.counts.total);
  kpiCard(ws, 7, 8, 3, 4, 'CORTES REALIZADOS', data.counts.completed, { accent: 'FF7FB08A' });
  kpiCard(ws, 7, 8, 5, 6, 'TURNOS PENDIENTES', data.counts.pending);
  kpiCard(ws, 7, 8, 7, 8, 'DÍAS CON ACTIVIDAD', data.counts.activeDays);
  kpiCard(ws, 9, 10, 1, 2, 'INGRESOS REALIZADOS', data.ingresosRealizados, { currency: true, accent: 'FF7FB08A' });
  kpiCard(ws, 9, 10, 3, 4, 'INGRESOS POTENCIALES', data.ingresosPotenciales, { currency: true });
  kpiCard(ws, 9, 10, 5, 6, 'TOTAL PROYECTADO', data.totalProyectado, { currency: true });
  kpiCard(ws, 9, 10, 7, 8, 'PROMEDIO POR CORTE', data.promedioPorCorteRealizado, { currency: true, accent: 'FF7FB08A' });
  ws.getRow(11).height = 10;

  sectionBar(ws, 12, 8, 'DETALLE DE INDICADORES');
  const metrics = [
    ['Total de turnos del mes', data.counts.total, false],
    ['Cortes realizados (completados)', data.counts.completed, false],
    ['Turnos pendientes', data.counts.pending, false],
    ['Turnos cancelados (no contabilizados)', data.counts.cancelled, false],
    ['Días con actividad', data.counts.activeDays, false],
    ['Ingresos realizados (completados)', data.ingresosRealizados, true],
    ['Ingresos potenciales (pendientes)', data.ingresosPotenciales, true],
    ['Total proyectado (realizados + potenciales)', data.totalProyectado, true],
    ['Promedio por corte realizado', data.promedioPorCorteRealizado, true],
    ['Precio por defecto actual (ajustes)', data.defaultPrice, true],
  ];
  metrics.forEach(([label, value, currency], idx) => {
    const row = 13 + idx;
    ws.mergeCells(row, 1, row, 4);
    ws.mergeCells(row, 5, row, 8);
    ws.getCell(row, 1).value = label;
    ws.getCell(row, 5).value = value;
    const alternate = idx % 2 === 1;
    const cellStyle = {
      fill: alternate ? ALT_FILL : WHITE_FILL,
      font: { name: 'Calibri', size: 11, color: { argb: C.dark }, bold: currency },
      border: THIN_BORDER,
      alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
    };
    for (let c = 1; c <= 4; c++) applyStyle(ws.getCell(row, c), cellStyle);
    for (let c = 5; c <= 8; c++) {
      applyStyle(ws.getCell(row, c), {
        ...cellStyle,
        alignment: { vertical: 'middle', horizontal: 'right', indent: 1 },
        numFmt: currency ? CURRENCY_FMT : '#,##0',
      });
    }
    ws.getRow(row).height = 22;
  });

  const servicesRow = 13 + metrics.length + 1;
  sectionBar(ws, servicesRow, 8, 'ACTIVIDAD POR SERVICIO');
  const svcHeader = servicesRow + 1;
  mergedHeader(ws, svcHeader, 1, 2, 'Servicio', true);
  mergedHeader(ws, svcHeader, 3, 3, 'Turnos', true, 'center');
  mergedHeader(ws, svcHeader, 4, 4, 'Completados', true, 'center');
  mergedHeader(ws, svcHeader, 5, 5, 'Pendientes', true, 'center');
  mergedHeader(ws, svcHeader, 6, 8, 'Ingresos realizados', true);
  ws.getRow(svcHeader).height = 26;

  if (data.serviceBreakdown.length === 0) {
    const row = svcHeader + 1;
    ws.mergeCells(row, 1, row, 8);
    ws.getCell(row, 1).value = 'Sin registros de servicio en este mes.';
    styleRange(ws, row, 1, row, 8, {
      fill: WHITE_FILL,
      font: { name: 'Calibri', size: 11, italic: true, color: { argb: 'FF6E665A' } },
      alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
      border: THIN_BORDER,
    });
    ws.getRow(row).height = 24;
  } else {
    data.serviceBreakdown.forEach((svc, idx) => {
      const row = svcHeader + 1 + idx;
      const alt = idx % 2 === 1;
      ws.mergeCells(row, 1, row, 2);
      ws.mergeCells(row, 6, row, 8);
      ws.getCell(row, 1).value = svc.servicio;
      ws.getCell(row, 3).value = svc.turnos;
      ws.getCell(row, 4).value = svc.completados;
      ws.getCell(row, 5).value = svc.pendientes;
      ws.getCell(row, 6).value = svc.ingresosRealizados;
      for (let c = 1; c <= 8; c++) {
        const isText = c <= 2 || c >= 6;
        applyStyle(ws.getCell(row, c), {
          fill: alt ? ALT_FILL : WHITE_FILL,
          font: { name: 'Calibri', size: 11, color: { argb: C.dark } },
          border: THIN_BORDER,
          alignment: {
            vertical: 'middle',
            horizontal: isText ? 'left' : 'center',
            indent: isText ? 1 : 0,
          },
          numFmt: c >= 6 ? CURRENCY_FMT : (isText ? undefined : '#,##0'),
        });
      }
      ws.getRow(row).height = 22;
    });
  }

  const topRow = svcHeader + 1 + Math.max(1, data.serviceBreakdown.length) + 1;
  sectionBar(ws, topRow, 8, 'TOP CLIENTES DEL MES (ver hoja CLIENTES FRECUENTES)');
  const topHeader = topRow + 1;
  mergedHeader(ws, topHeader, 1, 2, 'Cliente', true);
  mergedHeader(ws, topHeader, 3, 3, 'Visitas realizadas', true, 'center');
  mergedHeader(ws, topHeader, 4, 4, 'Pendientes', true, 'center');
  mergedHeader(ws, topHeader, 5, 8, 'Ingresos realizados', true);
  ws.getRow(topHeader).height = 26;

  const topClients = data.ranking.slice(0, 5);
  if (topClients.length === 0) {
    const row = topHeader + 1;
    ws.mergeCells(row, 1, row, 8);
    ws.getCell(row, 1).value = 'Sin clientes registrados en este mes.';
    styleRange(ws, row, 1, row, 8, {
      fill: WHITE_FILL,
      font: { name: 'Calibri', size: 11, italic: true, color: { argb: 'FF6E665A' } },
      alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
      border: THIN_BORDER,
    });
    ws.getRow(row).height = 24;
  } else {
    topClients.forEach((client, idx) => {
      const row = topHeader + 1 + idx;
      const alt = idx % 2 === 1;
      ws.mergeCells(row, 1, row, 2);
      ws.mergeCells(row, 5, row, 8);
      ws.getCell(row, 1).value = client.cliente;
      ws.getCell(row, 3).value = client.visitasRealizadas;
      ws.getCell(row, 4).value = client.turnosPendientes;
      ws.getCell(row, 5).value = client.ingresosRealizados;
      for (let c = 1; c <= 8; c++) {
        const isText = c <= 2 || c >= 5;
        applyStyle(ws.getCell(row, c), {
          fill: alt ? ALT_FILL : WHITE_FILL,
          font: { name: 'Calibri', size: 11, color: { argb: C.dark }, bold: idx === 0 },
          border: THIN_BORDER,
          alignment: {
            vertical: 'middle',
            horizontal: isText ? 'left' : 'center',
            indent: isText ? 1 : 0,
          },
          numFmt: c >= 5 ? CURRENCY_FMT : (isText ? undefined : '#,##0'),
        });
      }
      ws.getRow(row).height = 22;
    });
  }

  const noteRow = topHeader + 1 + Math.max(1, topClients.length) + 1;
  ws.mergeCells(noteRow, 1, noteRow, 8);
  ws.getCell(noteRow, 1).value =
    'Nota: los ingresos corresponden a turnos completados y pendientes según el precio guardado en cada turno. No incluyen costos ni ganancias.';
  styleRange(ws, noteRow, 1, noteRow, 8, {
    font: { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF6E665A' } },
    alignment: { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 },
  });
  ws.getRow(noteRow).height = 28;
  return ws;
}

function buildTurnsSheet(wb, data) {
  const HEADER_ROW = 5;
  const DATA_START = HEADER_ROW + 1;
  const ws = wb.addWorksheet('TURNOS', {
    views: [{ state: 'frozen', ySplit: HEADER_ROW }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true },
  });
  setColumnWidths(ws, [15, 17, 30, 22, 22, 15, 17, 18]);

  banner(
    ws, 8,
    'PERSPECTIVE BARBERÍA',
    'TURNOS DEL MES',
    `Mes: ${data.monthLabel}   ·   Generado: ${data.generatedDateAR}`
  );
  tableHeader(ws, HEADER_ROW, [
    'Fecha', 'Horario', 'Cliente', 'Teléfono', 'Servicio', 'Duración (min)', 'Estado', 'Precio (ARS)',
  ]);

  if (data.rows.length === 0) {
    ws.mergeCells(DATA_START, 1, DATA_START, 8);
    ws.getCell(DATA_START, 1).value = 'Sin turnos registrados en este mes.';
    styleRange(ws, DATA_START, 1, DATA_START, 8, {
      fill: WHITE_FILL,
      font: { name: 'Calibri', size: 11, italic: true, color: { argb: 'FF6E665A' } },
      alignment: { vertical: 'middle', horizontal: 'center' },
      border: THIN_BORDER,
    });
    ws.getRow(DATA_START).height = 28;
    return ws;
  }

  data.rows.forEach((r, idx) => {
    const row = DATA_START + idx;
    const alt = idx % 2 === 1;
    dataCell(ws.getCell(row, 1), parseExcelDate(r.date), { alternate: alt, numFmt: DATE_FMT, align: 'center' });
    dataCell(ws.getCell(row, 2), r.startTime && r.endTime ? `${r.startTime} - ${r.endTime}` : r.startTime, {
      alternate: alt, align: 'center',
    });
    dataCell(ws.getCell(row, 3), r.clientName, { alternate: alt });
    dataCell(ws.getCell(row, 4), r.phone, { alternate: alt, numFmt: '@' });
    dataCell(ws.getCell(row, 5), r.service, { alternate: alt });
    dataCell(ws.getCell(row, 6), r.duration, { alternate: alt, align: 'center', numFmt: '#,##0' });
    const statusCell = ws.getCell(row, 7);
    statusCell.value = r.statusLabel;
    applyStyle(statusCell, {
      ...(STATUS_STYLE[r.status] || STATUS_STYLE[STATUSES.PENDING]),
      alignment: { vertical: 'middle', horizontal: 'center' },
      border: THIN_BORDER,
    });
    dataCell(ws.getCell(row, 8), r.price, { alternate: alt, align: 'right', numFmt: CURRENCY_FMT });
    ws.getRow(row).height = 22;
  });

  const lastDataRow = DATA_START + data.rows.length - 1;
  ws.autoFilter = {
    from: { row: HEADER_ROW, column: 1 },
    to: { row: lastDataRow, column: 8 },
  };

  const totalRow = lastDataRow + 1;
  ws.mergeCells(totalRow, 1, totalRow, 7);
  ws.getCell(totalRow, 1).value = 'TOTAL PROYECTADO DEL MES (COMPLETADOS + PENDIENTES)';
  ws.getCell(totalRow, 8).value = data.totalProyectado;
  styleRange(ws, totalRow, 1, totalRow, 7, {
    fill: GREEN_FILL,
    font: { name: 'Calibri', size: 11, bold: true, color: { argb: C.white } },
    alignment: { vertical: 'middle', horizontal: 'right', indent: 1 },
    border: THIN_BORDER,
  });
  applyStyle(ws.getCell(totalRow, 8), {
    fill: GREEN_FILL,
    font: { name: 'Calibri', size: 11, bold: true, color: { argb: C.white } },
    alignment: { vertical: 'middle', horizontal: 'right', indent: 1 },
    border: THIN_BORDER,
    numFmt: CURRENCY_FMT,
  });
  ws.getRow(totalRow).height = 26;
  return ws;
}

function buildRankingSheet(wb, data) {
  const HEADER_ROW = 5;
  const DATA_START = HEADER_ROW + 1;
  const ws = wb.addWorksheet('CLIENTES FRECUENTES', {
    views: [{ state: 'frozen', ySplit: HEADER_ROW }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true },
  });
  setColumnWidths(ws, [32, 20, 20, 18, 22, 22, 22]);

  banner(
    ws, 7,
    'PERSPECTIVE BARBERÍA',
    'RANKING DE CLIENTES',
    `Mes: ${data.monthLabel}   ·   Generado: ${data.generatedDateAR}`
  );
  tableHeader(ws, HEADER_ROW, [
    'Cliente', 'Visitas realizadas', 'Turnos pendientes', 'Total de turnos',
    'Ingresos realizados', 'Ingresos potenciales', 'Total proyectado',
  ]);

  if (data.ranking.length === 0) {
    ws.mergeCells(DATA_START, 1, DATA_START, 7);
    ws.getCell(DATA_START, 1).value = 'Sin clientes con turnos en este mes.';
    styleRange(ws, DATA_START, 1, DATA_START, 7, {
      fill: WHITE_FILL,
      font: { name: 'Calibri', size: 11, italic: true, color: { argb: 'FF6E665A' } },
      alignment: { vertical: 'middle', horizontal: 'center' },
      border: THIN_BORDER,
    });
    ws.getRow(DATA_START).height = 28;
    return ws;
  }

  data.ranking.forEach((r, idx) => {
    const row = DATA_START + idx;
    const alt = idx % 2 === 1;
    dataCell(ws.getCell(row, 1), r.cliente, { alternate: alt, bold: idx === 0 });
    dataCell(ws.getCell(row, 2), r.visitasRealizadas, { alternate: alt, align: 'center', numFmt: '#,##0' });
    dataCell(ws.getCell(row, 3), r.turnosPendientes, { alternate: alt, align: 'center', numFmt: '#,##0' });
    dataCell(ws.getCell(row, 4), r.totalTurnos, { alternate: alt, align: 'center', numFmt: '#,##0' });
    dataCell(ws.getCell(row, 5), r.ingresosRealizados, { alternate: alt, align: 'right', numFmt: CURRENCY_FMT });
    dataCell(ws.getCell(row, 6), r.ingresosPotenciales, { alternate: alt, align: 'right', numFmt: CURRENCY_FMT });
    dataCell(ws.getCell(row, 7), r.totalProyectado, { alternate: alt, align: 'right', numFmt: CURRENCY_FMT });
    ws.getRow(row).height = 22;
  });

  ws.autoFilter = {
    from: { row: HEADER_ROW, column: 1 },
    to: { row: DATA_START + data.ranking.length - 1, column: 7 },
  };
  return ws;
}

/** Build the workbook in memory (also usable from unit tests). */
export async function buildMonthlyReportWorkbook(appointments, settings, monthKey = monthKeyFromISO(todayISO())) {
  const data = buildMonthlyReportData(appointments, settings, monthKey);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Perspective barberia';
  workbook.lastModifiedBy = 'Perspective barberia';
  workbook.created = new Date();
  workbook.modified = new Date();

  buildSummarySheet(workbook, data);
  buildTurnsSheet(workbook, data);
  buildRankingSheet(workbook, data);

  return {
    workbook,
    data,
    filename: `informe-mensual-${data.monthKey}.xlsx`,
  };
}

/** Generate and download the real XLSX file directly in the browser. */
export async function downloadReportXLSX(appointments, settings, monthKey = monthKeyFromISO(todayISO())) {
  const { workbook, filename } = await buildMonthlyReportWorkbook(appointments, settings, monthKey);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: XLSX_MIME });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename, monthKey };
}
