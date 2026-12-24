import test from 'node:test';
import assert from 'node:assert/strict';

import { STATUSES } from '../src/domain/appointments.js';
import {
  monthKeyFromISO,
  monthLabel,
  assertMonthKey,
  filterAppointmentsByMonth,
  buildMonthlyReportData,
} from '../src/domain/report-data.js';
import { buildMonthlyReportWorkbook } from '../src/ui/report.js';

const settings = { price: 18000, whatsappTemplate: 'Hola {nombre}' };

function appt(overrides = {}) {
  return {
    id: 'a1',
    clientName: 'Juan Pérez',
    phone: '11 5555 1234',
    service: 'Corte',
    duration: 45,
    price: 18000,
    date: '2026-12-10',
    startTime: '10:00',
    endTime: '10:45',
    status: STATUSES.COMPLETED,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

test('monthKeyFromISO y monthLabel respetan meses con distinta cantidad de días', () => {
  assert.equal(monthKeyFromISO('2024-02-29'), '2024-02');
  assert.equal(monthKeyFromISO('2026-02-28'), '2026-02');
  assert.equal(monthKeyFromISO('invalid'), null);
  assert.equal(monthLabel('2026-12'), 'Diciembre de 2026');
  assert.equal(monthLabel('2024-02'), 'Febrero de 2024');
  assert.equal(monthLabel('2026-13'), '');
  assert.throws(() => assertMonthKey('2026-13'));
});

test('filterAppointmentsByMonth filtra por mes y ordena por fecha y horario', () => {
  const list = [
    appt({ id: 'b', date: '2026-12-20', startTime: '11:00' }),
    appt({ id: 'a', date: '2026-12-20', startTime: '09:00' }),
    appt({ id: 'c', date: '2026-11-30', startTime: '18:00' }),
    appt({ id: 'd', date: '2027-01-01', startTime: '09:00' }),
  ];
  const result = filterAppointmentsByMonth(list, '2026-12');
  assert.deepEqual(result.map((a) => a.id), ['a', 'b']);
  assert.equal(filterAppointmentsByMonth(list, '2026-02').length, 0);
});

test('buildMonthlyReportData calcula ingresos, cortes y ranking con datos reales', () => {
  const list = [
    appt({ id: '1', clientName: 'Ana', price: 18000, status: STATUSES.COMPLETED }),
    appt({ id: '2', clientName: 'Ana', price: 20000, status: STATUSES.COMPLETED, service: 'Corte + barba', date: '2026-12-15' }),
    appt({ id: '3', clientName: 'Luis', price: 18000, status: STATUSES.PENDING, date: '2026-12-18' }),
    appt({ id: '4', clientName: 'Luis', price: 18000, status: STATUSES.CANCELLED, date: '2026-12-19' }),
    appt({ id: '5', clientName: 'Otro mes', price: 99999, date: '2026-11-05' }),
    appt({ id: '6', clientName: 'Sin precio', price: undefined, date: '2026-12-22', status: STATUSES.COMPLETED }),
  ];
  const data = buildMonthlyReportData(list, settings, '2026-12');
  assert.equal(data.counts.total, 5);
  assert.equal(data.counts.completed, 3);
  assert.equal(data.counts.pending, 1);
  assert.equal(data.counts.cancelled, 1);
  assert.equal(data.ingresosRealizados, 18000 + 20000 + 18000);
  assert.equal(data.ingresosPotenciales, 18000);
  assert.equal(data.totalProyectado, 74000);
  assert.equal(data.ranking.length, 3);
  assert.equal(data.ranking[0].cliente, 'Ana');
  assert.equal(data.ranking[0].visitasRealizadas, 2);
  assert.equal(data.ranking[0].ingresosRealizados, 38000);
  assert.equal(data.ranking[1].cliente, 'Sin precio');
  assert.equal(data.ranking[2].cliente, 'Luis');
  assert.equal(data.ranking[2].turnosPendientes, 1);
  assert.equal(data.serviceBreakdown.length, 2);
});

test('buildMonthlyReportData contempla meses sin registros sin inventar datos', () => {
  const data = buildMonthlyReportData([appt()], settings, '2026-02');
  assert.equal(data.counts.total, 0);
  assert.equal(data.ingresosRealizados, 0);
  assert.equal(data.ingresosPotenciales, 0);
  assert.equal(data.ranking.length, 0);
  assert.equal(data.serviceBreakdown.length, 0);
  assert.equal(data.monthLabel, 'Febrero de 2026');
});

test('buildMonthlyReportWorkbook genera XLSX real con hojas, filtros, freeze y estilos', async () => {
  const list = [
    appt({ id: '1', clientName: 'Ana', status: STATUSES.COMPLETED }),
    appt({ id: '2', clientName: 'Luis', startTime: '11:00', endTime: '11:45', status: STATUSES.PENDING }),
  ];
  const { workbook, filename } = await buildMonthlyReportWorkbook(list, settings, '2026-12');
  assert.equal(filename, 'informe-mensual-2026-12.xlsx');
  assert.deepEqual(workbook.worksheets.map((ws) => ws.name), [
    'RESUMEN', 'TURNOS', 'CLIENTES FRECUENTES',
  ]);

  const turns = workbook.getWorksheet('TURNOS');
  assert.equal(turns.getCell('A5').value, 'Fecha');
  assert.equal(turns.getCell('G5').value, 'Estado');
  assert.equal(turns.getCell('H5').value, 'Precio (ARS)');
  assert.equal(turns.views[0].state, 'frozen');
  assert.equal(turns.views[0].ySplit, 5);
  assert.deepEqual(turns.autoFilter.from, { row: 5, column: 1 });
  assert.deepEqual(turns.autoFilter.to, { row: 7, column: 8 });
  assert.equal(turns.getCell('H6').numFmt, '"$" #,##0');
  assert.equal(turns.getCell('A6').numFmt, 'dd/mm/yyyy');
  assert.equal(turns.getCell('A6').value.toISOString(), '2026-12-10T00:00:00.000Z');
  assert.ok(turns.getCell('G6').fill.fgColor.argb);

  const ranking = workbook.getWorksheet('CLIENTES FRECUENTES');
  assert.equal(ranking.getCell('B5').value, 'Visitas realizadas');
  assert.equal(ranking.views[0].state, 'frozen');
  assert.deepEqual(ranking.autoFilter.to, { row: 7, column: 7 });

  const buffer = await workbook.xlsx.writeBuffer();
  const bytes = Buffer.from(buffer);
  assert.equal(bytes.subarray(0, 4).toString('binary'), 'PK\u0003\u0004');
  const zipText = bytes.toString('latin1');
  assert.ok(zipText.includes('xl/styles.xml'));
  assert.ok(zipText.includes('xl/worksheets/sheet1.xml'));
  assert.ok(zipText.includes('xl/worksheets/sheet2.xml'));
  assert.ok(zipText.includes('xl/worksheets/sheet3.xml'));
});
