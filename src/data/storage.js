/**
 * localStorage persistence for Perspective barberia.
 * Versioned schema, safe read/write with error reporting.
 */
import { isValidAppointmentShape, sortAppointments, normalizePrice, DEFAULT_PRICE } from '../domain/appointments.js';

const STORAGE_KEY = 'perspective.appointments.v1';
const LEGACY_STORAGE_KEYS = ['barberpro.appointments.v1'];
const SCHEMA_VERSION = 1;

function safeParse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function normalizeStoredAppointment(item) {
  if (!isValidAppointmentShape(item)) return null;
  return {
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
  };
}

/**
 * Load appointments from localStorage.
 * Returns {appointments, error} - error is a string or null.
 * Never throws; on corrupt data returns empty list WITH an error so caller can decide.
 */
export function loadAppointments() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    let usedLegacyKey = null;
    let sourceKey = STORAGE_KEY;
    if (!raw) {
      for (const key of LEGACY_STORAGE_KEYS) {
        const legacyRaw = localStorage.getItem(key);
        if (legacyRaw) {
          raw = legacyRaw;
          usedLegacyKey = key;
          sourceKey = key;
          break;
        }
      }
    }
    if (!raw) return { appointments: [], error: null };

    const parsed = safeParse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return {
        appointments: [],
        error: 'Los datos guardados están dañados. Se inició una agenda vacía para evitar perder más información.',
      };
    }

    // Accept versioned envelope {schemaVersion, appointments}
    if (parsed.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.appointments)) {
      // Try legacy: maybe it was stored as plain array (defensive)
      if (Array.isArray(parsed)) {
        const migrated = parsed.map(normalizeStoredAppointment).filter(Boolean);
        return {
          appointments: sortAppointments(migrated),
          error: migrated.length !== parsed.length
            ? 'Algunos turnos guardados tenían datos inválidos y fueron omitidos.'
            : null,
        };
      }
      return {
        appointments: [],
        error: 'El formato de datos guardados no es compatible. Se inició una agenda vacía.',
      };
    }

    const clean = [];
    let dropped = 0;
    for (const item of parsed.appointments) {
      const normalized = normalizeStoredAppointment(item);
      if (normalized) clean.push(normalized);
      else dropped++;
    }

    // Purge cancelled appointments so they don't linger locally or get re-synced.
    const active = clean.filter((a) => a.status !== 'cancelled');
    const purgedCancelled = clean.length - active.length;

    const result = {
      appointments: sortAppointments(active),
      error: dropped > 0 ? `Se omitieron ${dropped} turno(s) con datos inválidos.` : null,
    };

    // Migrate legacy key silently (best effort) / persist purge of cancelled items
    if (usedLegacyKey || purgedCancelled > 0) {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ schemaVersion: SCHEMA_VERSION, appointments: result.appointments })
        );
        if (usedLegacyKey && usedLegacyKey !== STORAGE_KEY) {
          // keep legacy removal best-effort? no: avoid destructive surprise; leave it.
        }
      } catch {
        // ignore migration write failure
      }
    }

    return result;
  } catch (err) {
    console.error('[Perspective barberia] Error al leer localStorage:', err);
    return {
      appointments: [],
      error: 'No se pudieron leer los datos guardados. Revisá los permisos del navegador.',
    };
  }
}

/**
 * Persist appointments to localStorage.
 * Returns {ok, error}.
 */
export function saveAppointments(appointments) {
  const payload = {
    schemaVersion: SCHEMA_VERSION,
    appointments: sortAppointments(appointments),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, error: null };
  } catch (err) {
    console.error('[Perspective barberia] Error al guardar en localStorage:', err);
    // Try to detect quota
    const isQuota =
      err &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22);
    return {
      ok: false,
      error: isQuota
        ? 'No hay espacio suficiente para guardar los datos en este dispositivo.'
        : 'No se pudieron guardar los cambios. Intentá de nuevo.',
    };
  }
}

/**
 * Replace all appointments (used by import). Saves immediately.
 */
export function replaceAppointments(appointments) {
  return saveAppointments(appointments);
}

export function clearAppointments() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return { ok: true, error: null };
  } catch (err) {
    console.error('[Perspective barberia] Error al limpiar localStorage:', err);
    return { ok: false, error: 'No se pudieron borrar los datos.' };
  }
}
