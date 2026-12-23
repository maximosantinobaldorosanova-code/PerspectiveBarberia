/**
 * Domain logic for Perspective barberia appointments.
 * Pure functions - no DOM, no storage side effects.
 */

export const STATUSES = /** @type {const} */ ({
  PENDING: 'pending',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

export const STATUS_LABELS = {
  [STATUSES.PENDING]: 'Pendiente',
  [STATUSES.COMPLETED]: 'Completado',
  [STATUSES.CANCELLED]: 'Cancelado',
};

export const DURATIONS = [45];
export const ALLOWED_DURATIONS = [30, 45, 60, 90]; // compat for previously saved/imported data

export const SERVICES = [
  'Corte',
  'Corte + barba',
  'Barba',
  'Perfilado',
  'Color',
  'Otro',
];

export const DEFAULT_PRICE = 18000;
export const DEFAULT_WA_MESSAGE = 'Hola {nombre}! Te recuerdo tu turno en Perspective barberia el {fecha} a las {hora} hs. Servicio: {servicio}. Precio: {precio}. ¡Te esperamos!';

export function normalizePrice(value, fallback = DEFAULT_PRICE) {
  if (value === '' || value === null || value === undefined) return fallback;
  const cleaned = String(value).replace(/[^0-9.\-]/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === '-.') return fallback;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n);
}

export function formatPrice(value) {
  const n = normalizePrice(value, 0);
  return new Intl.NumberFormat('es-AR').format(n);
}

export function formatPriceARS(value) {
  return `$${formatPrice(value)}`;
}

/** @returns {string} YYYY-MM-DD in local time */
export function todayISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** @param {string} isoDate YYYY-MM-DD */
export function formatDateLong(isoDate) {
  // Parse as local date to avoid TZ shifts
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

/** @param {string} isoDate YYYY-MM-DD */
export function formatDateShort(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/** @param {string} isoDate YYYY-MM-DD @param {number} delta days */
export function addDays(isoDate, delta) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d + delta);
  return todayISO(date);
}

/** @param {string} time HH:MM */
export function timeToMinutes(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** @param {number} minutes */
export function minutesToTime(minutes) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Calculate end time from start time and duration.
 * @param {string} startTime HH:MM
 * @param {number} durationMinutes
 * @returns {string} HH:MM
 */
export function calculateEndTime(startTime, durationMinutes) {
  if (!startTime || !/^\d{2}:\d{2}$/.test(startTime)) return '';
  const duration = Number(durationMinutes);
  if (!Number.isFinite(duration) || duration <= 0) return '';
  return minutesToTime(timeToMinutes(startTime) + duration);
}

/**
 * Check if two time ranges overlap.
 * Overlap when: newStart < existingEnd && newEnd > existingStart
 * Adjacent (end == start) is NOT overlap.
 */
export function rangesOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

/**
 * Find conflicting appointment if any.
 * @param {object} candidate {date,startTime,endTime,id?}
 * @param {Array} appointments
 * @returns {object|null} conflicting appointment
 */
export function findConflict(candidate, appointments) {
  const { date, startTime, endTime, id = null } = candidate;
  if (!date || !startTime || !endTime) return null;
  const newStart = timeToMinutes(startTime);
  const newEnd = timeToMinutes(endTime);
  if (newEnd <= newStart) {
    // Treat as invalid range (should be prevented by UI) - consider it conflicting with itself
    return { clientName: '(horario invÃ¡lido)', startTime, endTime, _invalid: true };
  }

  for (const appt of appointments) {
    if (id && appt.id === id) continue; // exclude self when editing
    if (appt.date !== date) continue; // only same date
    if (appt.status === STATUSES.CANCELLED) continue; // cancelled don't block
    // completed DO block (per spec)
    const exStart = timeToMinutes(appt.startTime);
    const exEnd = timeToMinutes(appt.endTime);
    if (rangesOverlap(newStart, newEnd, exStart, exEnd)) {
      return appt;
    }
  }
  return null;
}

/**
 * Validate appointment data. Returns {valid, errors, conflict}.
 */
export function validateAppointment(data, appointments, { excludeId = null } = {}) {
  const errors = {};
  const name = String(data.clientName || '').trim();
  const service = String(data.service || '').trim();
  const date = String(data.date || '').trim();
  const startTime = String(data.startTime || '').trim();
    const duration = Number(data.duration);
  const phone = String(data.phone || '').trim();
  const priceRaw = data.price;
  const price = normalizePrice(priceRaw, NaN);
  const priceProvided = !(priceRaw === '' || priceRaw === null || priceRaw === undefined);

  if (!name) errors.clientName = 'Ingresá el nombre del cliente.';
  if (!service) errors.service = 'Seleccioná un servicio.';
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = 'Seleccioná una fecha válida.';
  if (!startTime || !/^\d{2}:\d{2}$/.test(startTime)) {
    errors.startTime = 'Seleccioná una hora de inicio.';
  }
  if (!DURATIONS.includes(duration)) errors.duration = 'Seleccioná una duración válida.';
  if (!priceProvided || !Number.isFinite(price) || price < 0) {
    errors.price = 'Ingresá un precio válido.';
  }

  const endTime = startTime && DURATIONS.includes(duration)
    ? calculateEndTime(startTime, duration)
    : '';

  // Basic sanity: end must be after start and within same day (<= 23:59)
  if (startTime && endTime) {
    const startMin = timeToMinutes(startTime);
    const endMin = timeToMinutes(endTime);
    if (endMin <= startMin) {
      errors.startTime = 'La hora de inicio no es vÃ¡lida.';
    } else if (endMin > 24 * 60) {
      errors.startTime = 'El turno supera el final del dÃ­a. ElegÃ­ un horario mÃ¡s temprano.';
    }
  }

  // Phone is optional but if provided, do a light sanity check
  if (phone && normalizePhone(phone) === null) {
    errors.phone = 'El número de teléfono no parece válido.';
  }

  let conflict = null;
  if (Object.keys(errors).length === 0) {
    conflict = findConflict(
      { date, startTime, endTime, id: excludeId },
      appointments
    );
    if (conflict) {
      if (conflict._invalid) {
        errors.startTime = 'El rango horario es invÃ¡lido.';
      } else {
        errors.conflict = `Ese horario se superpone con el turno de ${conflict.clientName} (${conflict.startTime}-${conflict.endTime}).`;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0 && !conflict,
    errors,
    conflict,
    normalized: {
      clientName: name,
      phone: phone,
      service,
      duration,
      price,
      date,
      startTime,
      endTime,
    },
  };
}

/** Create a new appointment object. */
export function createAppointment(data) {
  const now = new Date().toISOString();
  return {
    id: generateId(),
    clientName: data.clientName,
    phone: data.phone || '',
    service: data.service,
    duration: Number(data.duration),
    price: normalizePrice(data.price, DEFAULT_PRICE),
    date: data.date,
    startTime: data.startTime,
    endTime: data.endTime,
    status: STATUSES.PENDING,
    createdAt: now,
    updatedAt: now,
  };
}

/** Apply updates to an existing appointment (immutable). */
export function updateAppointment(existing, data) {
  return {
    ...existing,
    clientName: data.clientName,
    phone: data.phone || '',
    service: data.service,
    duration: Number(data.duration),
    price: normalizePrice(data.price, normalizePrice(existing?.price, DEFAULT_PRICE)),
    date: data.date,
    startTime: data.startTime,
    endTime: data.endTime,
    updatedAt: new Date().toISOString(),
  };
}

export function changeStatus(appointment, status) {
  if (!Object.values(STATUSES).includes(status)) return appointment;
  return { ...appointment, status, updatedAt: new Date().toISOString() };
}

export function sortAppointments(appointments) {
  return [...appointments].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.startTime !== b.startTime) return a.startTime < b.startTime ? -1 : 1;
    if (a.endTime !== b.endTime) return a.endTime < b.endTime ? -1 : 1;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

export function getAppointmentsForDate(appointments, date) {
  return sortAppointments(appointments.filter((a) => a.date === date));
}

/**
 * Normalize Argentine phone numbers for wa.me (digits only, international format without +).
 * Accepts: +54 9 11 1234-5678, 5491112345678, 011 1234 5678, 11 1234 5678, 15 1234 5678 etc.
 * Returns digits string suitable for https://wa.me/<number> or null if invalid/empty.
 */
export function normalizePhone(input) {
  if (!input) return null;
  let digits = String(input).replace(/\D/g, '');
  if (!digits) return null;

  // Remove leading 00 (international prefix)
  if (digits.startsWith('00')) digits = digits.slice(2);

  // Already full international with 54
  if (digits.startsWith('54')) {
    // Ensure mobile 9 for AR cell numbers when it looks like a mobile missing the 9
    // Common forms: 54 + 9 + area + number (13 digits total for 11 area: 54911XXXXXXXX = 13)
    // Or 54 + area + number (may be missing 9)
    // Heuristic: if starts with 54 and not 549, and length is 10-12, insert 9 after 54.
    if (!digits.startsWith('549') && digits.length >= 10 && digits.length <= 12) {
      digits = '549' + digits.slice(2);
    }
    // Strip trunk '0' after country+9 if present (549011...) -> 54911...
    if (digits.startsWith('5490')) digits = '549' + digits.slice(4);
    return digits.length >= 10 && digits.length <= 15 ? digits : null;
  }

  // Local formats
  // Strip leading 0 (trunk prefix)
  if (digits.startsWith('0')) digits = digits.slice(1);

  // Handle 15 prefix (old mobile prefix) e.g. 15 1234 5678 or 11 15 1234 5678
  // Common: 11 15 XXXX XXXX => digits after stripping 0: 1115XXXXXXXX (12) or 15XXXXXXXX (10)
  if (digits.startsWith('15') && digits.length === 10) {
    // 15 + 8 digits, missing area code - can't guess area code reliably; treat as invalid
    return null;
  }
  // Area code + 15 + number (e.g. 1115XXXXXXX = 11 digits for BA)
  if (digits.length >= 11 && digits.slice(2, 4) === '15') {
    digits = digits.slice(0, 2) + digits.slice(4);
  } else if (digits.length >= 11 && digits.slice(3, 5) === '15') {
    // 3-digit area code like 221 15 XXX XXXX
    digits = digits.slice(0, 3) + digits.slice(5);
  } else if (digits.length >= 12 && digits.slice(4, 6) === '15') {
    // 4-digit area code
    digits = digits.slice(0, 4) + digits.slice(6);
  }

  // Now digits should be area+number (10 digits for BA: 11 + 8)
  if (digits.length >= 10 && digits.length <= 12) {
    return '549' + digits;
  }

  // If it's a short local number (8 digits) we can't reliably add area code
  if (digits.length === 8) {
    return null;
  }

  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

export function buildWhatsAppUrl(phone) {
  const normalized = normalizePhone(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}`;
}

export function buildWhatsAppMessage(template, appointment) {
  const tpl = String(template || DEFAULT_WA_MESSAGE);
  const price = normalizePrice(appointment?.price, DEFAULT_PRICE);
  const values = {
    nombre: appointment?.clientName || '',
    fecha: appointment?.date ? formatDateShort(appointment.date) : '',
    hora: appointment?.startTime || '',
    servicio: appointment?.service || '',
    precio: formatPriceARS(price),
  };
  return tpl.replace(/\{(nombre|fecha|hora|servicio|precio)\}/g, (_, k) => values[k] ?? '');
}

export function buildWhatsAppLink(phone, appointment, template = DEFAULT_WA_MESSAGE) {
  const base = buildWhatsAppUrl(phone);
  if (!base) return null;
  const text = buildWhatsAppMessage(template, appointment);
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function isValidAppointmentShape(item) {
  if (!item || typeof item !== 'object') return false;
  const requiredStrings = ['id', 'clientName', 'service', 'date', 'startTime', 'endTime', 'status'];
  for (const key of requiredStrings) {
    if (typeof item[key] !== 'string' || !item[key].trim()) return false;
  }
  if (typeof item.duration !== 'number' || !ALLOWED_DURATIONS.includes(item.duration)) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return false;
  if (!/^\d{2}:\d{2}$/.test(item.startTime) || !/^\d{2}:\d{2}$/.test(item.endTime)) return false;
  if (!Object.values(STATUSES).includes(item.status)) return false;
  // phone is optional but must be string if present
  if (item.phone !== undefined && item.phone !== null && typeof item.phone !== 'string') return false;
  // price optional for backward compat; if present must be a non-negative finite number
  if (item.price !== undefined && item.price !== null && item.price !== '') {
    const p = Number(item.price);
    if (!Number.isFinite(p) || p < 0) return false;
  }
  return true;
}

/**
 * Validate a backup payload. Returns {valid, errors, appointments, exportedAt}.
 */
export function parseBackupPayload(payload) {
  const errors = [];
  let data = payload;
  if (typeof payload === 'string') {
    try {
      data = JSON.parse(payload);
    } catch {
      return { valid: false, errors: ['El archivo no es un JSON vÃ¡lido.'], appointments: [] };
    }
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['El archivo no tiene el formato esperado.'], appointments: [] };
  }
  if (data.app !== 'Perspective barberia') {
    errors.push('El archivo no pertenece a Perspective barberia.');
  }
  if (data.schemaVersion !== 1) {
    errors.push('La versiÃ³n del respaldo no es compatible.');
  }
  if (!Array.isArray(data.appointments)) {
    errors.push('El respaldo no contiene una lista de turnos vÃ¡lida.');
  }

  if (errors.length > 0) {
    return { valid: false, errors, appointments: [] };
  }

  const appointments = [];
  for (let i = 0; i < data.appointments.length; i++) {
    const item = data.appointments[i];
    if (!isValidAppointmentShape(item)) {
      errors.push(`El turno #${i + 1} tiene datos inválidos o incompletos.`);
      if (errors.length >= 5) {
        errors.push('Se encontraron más errores. Revisá el archivo.');
        break;
      }
      continue;
    }
    // Normalize/sanitize
    appointments.push({
      id: String(item.id),
      clientName: String(item.clientName).trim(),
      phone: typeof item.phone === 'string' ? item.phone.trim() : '',
      service: String(item.service).trim(),
      duration: Number(item.duration),
      price: normalizePrice(item.price, DEFAULT_PRICE),
      date: item.date,
      startTime: item.startTime,
      endTime: item.endTime,
      status: item.status,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors, appointments: [] };
  }

  // Check for duplicate IDs
  const ids = new Set();
  for (const appt of appointments) {
    if (ids.has(appt.id)) {
      return { valid: false, errors: ['El respaldo contiene turnos con IDs duplicados.'], appointments: [] };
    }
    ids.add(appt.id);
  }

  return {
    valid: true,
    errors: [],
    appointments,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null,
  };
}

export function buildBackupPayload(appointments) {
  return {
    app: 'Perspective barberia',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    appointments: sortAppointments(appointments),
  };
}

