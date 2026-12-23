import { sortAppointments, STATUSES, formatDateShort, normalizePrice, DEFAULT_PRICE } from '../domain/appointments.js';
import * as XLSX from 'xlsx';

function statusLabel(status) {
  if (status === STATUSES.COMPLETED) return 'Completado';
  if (status === STATUSES.CANCELLED) return 'Cancelado';
  return 'Pendiente';
}

export function buildReportData(appointments, settings) {
  const defaultPrice = normalizePrice(settings?.price, DEFAULT_PRICE);
  const rows = sortAppointments(appointments).map((a) => {
    const price = normalizePrice(a.price, defaultPrice);
    return {
      Fecha: a.date,
      'Fecha (AR)': formatDateShort(a.date),
      Hora: a.startTime,
      'Hora fin': a.endTime,
      Cliente: a.clientName,
      Teléfono: a.phone || '',
      Servicio: a.service,
      Duración: a.duration,
      Estado: statusLabel(a.status),
      'Precio (ARS)': price,
      _status: a.status,
      _price: price,
      _name: a.clientName || '',
    };
  });

  const completed = rows.filter(r => r._status === STATUSES.COMPLETED);
  const pending = rows.filter(r => r._status === STATUSES.PENDING);
  const cancelled = rows.filter(r => r._status === STATUSES.CANCELLED);
  const ingresosRealizados = completed.reduce((s, r) => s + r._price, 0);
  const ingresosPotenciales = pending.reduce((s, r) => s + r._price, 0);

  const freq = new Map();
  for (const r of rows) {
    if (r._status === STATUSES.CANCELLED) continue;
    const key = (r._name || '').trim().toLowerCase();
    if (!key) continue;
    const prev = freq.get(key) || { Cliente: r._name.trim(), 'Cantidad de turnos': 0, 'Ingresos (realizados+pendientes)': 0 };
    prev['Cantidad de turnos'] += 1;
    prev['Ingresos (realizados+pendientes)'] += r._price;
    freq.set(key, prev);
  }
  const ranking = Array.from(freq.values()).sort((a, b) => b['Cantidad de turnos'] - a['Cantidad de turnos'] || b['Ingresos (realizados+pendientes)'] - a['Ingresos (realizados+pendientes)'] || a.Cliente.localeCompare(b.Cliente));

  const summary = [
    { Métrica: 'Turnos completados', Valor: completed.length },
    { Métrica: 'Turnos pendientes', Valor: pending.length },
    { Métrica: 'Turnos cancelados (no contabilizados)', Valor: cancelled.length },
    { Métrica: 'Ingresos realizados (completados)', Valor: ingresosRealizados },
    { Métrica: 'Ingresos potenciales (pendientes)', Valor: ingresosPotenciales },
    { Métrica: 'Total proyectado (realizados + potenciales)', Valor: ingresosRealizados + ingresosPotenciales },
    { Métrica: 'Precio global actual (nuevos turnos)', Valor: defaultPrice },
  ];

  const cleanRows = rows.map(({_status, _price, _name, ...rest}) => rest);
  return { cleanRows, summary, ranking, ingresosRealizados, ingresosPotenciales, counts: {completed: completed.length, pending: pending.length, cancelled: cancelled.length} };
}

export function downloadReportXLSX(appointments, settings) {
  const { cleanRows, summary, ranking } = buildReportData(appointments, settings);
  const wb = XLSX.utils.book_new();

  const wsTurnos = XLSX.utils.json_to_sheet(cleanRows.length ? cleanRows : [{ Fecha: '', 'Fecha (AR)': '', Hora: '', 'Hora fin': '', Cliente: 'Sin turnos', Teléfono: '', Servicio: '', Duración: '', Estado: '', 'Precio (ARS)': '' }]);
  XLSX.utils.book_append_sheet(wb, wsTurnos, 'Turnos');

  const wsResumen = XLSX.utils.json_to_sheet(summary);
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen');

  const wsRanking = XLSX.utils.json_to_sheet(ranking.length ? ranking : [{ Cliente: 'Sin datos', 'Cantidad de turnos': 0, 'Ingresos (realizados+pendientes)': 0 }]);
  XLSX.utils.book_append_sheet(wb, wsRanking, 'Clientes frecuentes');

  const date = new Date();
  const stamp = [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
  const filename = `perspective-informe-${stamp}.xlsx`;
  XLSX.writeFile(wb, filename);
  return { filename };
}
