import { buildBackupPayload, parseBackupPayload } from '../domain/appointments.js';

export function downloadBackup(appointments) {
  const payload = buildBackupPayload(appointments);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const date = new Date();
  const stamp = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
  const a = document.createElement('a');
  a.href = url;
  a.download = `perspective-barberia-respaldo-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { count: appointments.length, filename: a.download };
}

export function readBackupFile(file) {
  return new Promise((resolve) => {
    if (!file) {
      resolve({ ok: false, error: 'No se seleccionÃ³ ningÃºn archivo.' });
      return;
    }
    if (!file.name.toLowerCase().endsWith('.json') && file.type && file.type !== 'application/json') {
      resolve({ ok: false, error: 'El archivo debe ser un respaldo JSON.' });
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({ ok: false, error: 'No se pudo leer el archivo seleccionado.' });
    };
    reader.onload = () => {
      const text = String(reader.result || '');
      const result = parseBackupPayload(text);
      if (!result.valid) {
        resolve({ ok: false, error: result.errors.join(' '), errors: result.errors });
        return;
      }
      resolve({ ok: true, appointments: result.appointments, exportedAt: result.exportedAt });
    };
    reader.readAsText(file);
  });
}

