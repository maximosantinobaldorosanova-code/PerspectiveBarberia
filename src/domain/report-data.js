/**
 * Pure data aggregation for the monthly Excel report.
 * No DOM, no storage side effects, no invented values.
 */
import {
  STATUSES,
  STATUS_LABELS,
  DEFAULT_PRICE,
  normalizePrice,
  sortAppointments,
  formatDateShort,
  todayISO,
} from './appointments.js';

/** @param {string} isoDate YYYY-MM-DD */
export function monthKeyFromISO(isoDate) {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(isoDate || ''));
  return match ? `${match[1]}-${match[2]}` : null;
}

/** @param {string} monthKey YYYY-MM */
export function monthLabel(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return '';
  // Local date constructor avoids UTC shifts and handles different month lengths.
  const label = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' })
    .format(new Date(year, month - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** @param {string} monthKey YYYY-MM */
export function assertMonthKey(monthKey) {
  if (!monthLabel(monthKey)) {
    throw new Error(`Mes inválido: ${monthKey}`);
  }
  return monthKey;
}

export function filterAppointmentsByMonth(appointments, monthKey) {
  assertMonthKey(monthKey);
  return sortAppointments(
    (Array.isArray(appointments) ? appointments : [])
      .filter((a) => monthKeyFromISO(a?.date) === monthKey)
  );
}

/**
 * Build all real metrics for a given month.
 * @param {Array} appointments All stored appointments
 * @param {object} settings App settings (price is the fallback only)
 * @param {string} monthKey YYYY-MM (month visible in the calendar)
 */
export function buildMonthlyReportData(appointments, settings, monthKey) {
  assertMonthKey(monthKey);
  const defaultPrice = normalizePrice(settings?.price, DEFAULT_PRICE);
  const rows = filterAppointmentsByMonth(appointments, monthKey).map((a) => {
    const price = normalizePrice(a.price, defaultPrice);
    return {
      date: a.date,
      dateAR: formatDateShort(a.date),
      startTime: a.startTime || '',
      endTime: a.endTime || '',
      clientName: String(a.clientName || '').trim(),
      phone: String(a.phone || '').trim(),
      service: String(a.service || '').trim(),
      duration: Number(a.duration) || 0,
      status: a.status,
      statusLabel: STATUS_LABELS[a.status] || STATUS_LABELS[STATUSES.PENDING],
      price,
    };
  });

  const completed = rows.filter((r) => r.status === STATUSES.COMPLETED);
  const pending = rows.filter((r) => r.status === STATUSES.PENDING);
  const cancelled = rows.filter((r) => r.status === STATUSES.CANCELLED);
  const active = [...completed, ...pending];

  const ingresosRealizados = completed.reduce((sum, r) => sum + r.price, 0);
  const ingresosPotenciales = pending.reduce((sum, r) => sum + r.price, 0);

  // Client ranking: count real non-cancelled turns, distinguishing realized vs potential income.
  const clients = new Map();
  for (const r of active) {
    const key = r.clientName.toLowerCase();
    if (!key) continue;
    const entry = clients.get(key) || {
      cliente: r.clientName,
      visitasRealizadas: 0,
      turnosPendientes: 0,
      totalTurnos: 0,
      ingresosRealizados: 0,
      ingresosPotenciales: 0,
      totalProyectado: 0,
    };
    if (r.status === STATUSES.COMPLETED) {
      entry.visitasRealizadas += 1;
      entry.ingresosRealizados += r.price;
    } else {
      entry.turnosPendientes += 1;
      entry.ingresosPotenciales += r.price;
    }
    entry.totalTurnos += 1;
    entry.totalProyectado += r.price;
    clients.set(key, entry);
  }
  const ranking = Array.from(clients.values()).sort(
    (a, b) =>
      b.visitasRealizadas - a.visitasRealizadas ||
      b.totalTurnos - a.totalTurnos ||
      b.ingresosRealizados - a.ingresosRealizados ||
      a.cliente.localeCompare(b.cliente, 'es')
  );

  // Activity breakdown by real service names stored in appointments.
  const services = new Map();
  for (const r of active) {
    const key = r.service.toLowerCase() || '(sin servicio)';
    const entry = services.get(key) || {
      servicio: r.service || '(sin servicio)',
      turnos: 0,
      completados: 0,
      pendientes: 0,
      ingresosRealizados: 0,
    };
    entry.turnos += 1;
    if (r.status === STATUSES.COMPLETED) {
      entry.completados += 1;
      entry.ingresosRealizados += r.price;
    } else {
      entry.pendientes += 1;
    }
    services.set(key, entry);
  }
  const serviceBreakdown = Array.from(services.values()).sort(
    (a, b) => b.turnos - a.turnos || a.servicio.localeCompare(b.servicio, 'es')
  );

  return {
    monthKey,
    monthLabel: monthLabel(monthKey),
    generatedDate: todayISO(),
    generatedDateAR: formatDateShort(todayISO()),
    rows,
    counts: {
      total: rows.length,
      completed: completed.length,
      pending: pending.length,
      cancelled: cancelled.length,
      activeDays: new Set(active.map((r) => r.date)).size,
    },
    ingresosRealizados,
    ingresosPotenciales,
    totalProyectado: ingresosRealizados + ingresosPotenciales,
    promedioPorCorteRealizado: completed.length
      ? Math.round(ingresosRealizados / completed.length)
      : 0,
    defaultPrice,
    ranking,
    serviceBreakdown,
  };
}
