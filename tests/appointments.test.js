import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateEndTime,
  findConflict,
  validateAppointment,
  createAppointment,
  normalizePhone,
  parseBackupPayload,
  buildWhatsAppMessage,
  buildWhatsAppLink,
  normalizePrice,
  STATUSES,
  DEFAULT_PRICE,
} from '../src/domain/appointments.js';

function baseAppointment(overrides = {}) {
  return {
    id: 'a1',
    clientName: 'Juan Pérez',
    phone: '11 5555 1234',
    service: 'Corte',
    duration: 45,
    price: 18000,
    date: '2026-12-22',
    startTime: '10:00',
    endTime: '10:45',
    status: STATUSES.PENDING,
    createdAt: '2026-12-22T10:00:00.000Z',
    updatedAt: '2026-12-22T10:00:00.000Z',
    ...overrides,
  };
}

test('calcula correctamente la hora de finalización', () => {
  assert.equal(calculateEndTime('09:00', 45), '09:45');
  assert.equal(calculateEndTime('09:15', 45), '10:00');
  assert.equal(calculateEndTime('10:30', 45), '11:15');
  assert.equal(calculateEndTime('23:30', 45), '00:15'); // cruza medianoche (la UI debe prevenirlo)
});

test('crea un turno válido', () => {
  const data = {
    clientName: 'Carlos',
    phone: '11 4444 5555',
    service: 'Corte',
    duration: 45,
    price: 18000,
    date: '2026-12-22',
    startTime: '10:00',
    endTime: '10:45',
  };
  const appt = createAppointment(data);
  assert.equal(appt.clientName, 'Carlos');
  assert.equal(appt.phone, '11 4444 5555');
  assert.equal(appt.service, 'Corte');
  assert.equal(appt.duration, 45);
  assert.equal(appt.price, 18000);
  assert.equal(appt.date, '2026-12-22');
  assert.equal(appt.startTime, '10:00');
  assert.equal(appt.endTime, '10:45');
  assert.equal(appt.status, STATUSES.PENDING);
  assert.ok(appt.id);
  assert.ok(appt.createdAt);
  assert.ok(appt.updatedAt);
});

test('detecta superposición de turnos', () => {
  const existing = [baseAppointment({ id: 'ex1', startTime: '10:00', endTime: '10:45' })];
  const conflict = findConflict(
    { date: '2026-12-22', startTime: '10:15', endTime: '11:00' },
    existing
  );
  assert.ok(conflict);
  assert.equal(conflict.id, 'ex1');
});

test('detecta superposición cuando el nuevo turno envuelve a uno existente', () => {
  const existing = [baseAppointment({ id: 'ex1', startTime: '10:00', endTime: '10:45' })];
  const conflict = findConflict(
    { date: '2026-12-22', startTime: '09:30', endTime: '11:00' },
    existing
  );
  assert.ok(conflict);
});

test('detecta superposición cuando el nuevo turno cae dentro de uno existente', () => {
  const existing = [baseAppointment({ id: 'ex1', startTime: '10:00', endTime: '11:00' })];
  const conflict = findConflict(
    { date: '2026-12-22', startTime: '10:15', endTime: '10:45' },
    existing
  );
  assert.ok(conflict);
});

test('permite turnos consecutivos (uno termina cuando empieza el siguiente)', () => {
  const existing = [baseAppointment({ id: 'ex1', startTime: '10:00', endTime: '10:45' })];
  const conflict = findConflict(
    { date: '2026-12-22', startTime: '10:45', endTime: '11:30' },
    existing
  );
  assert.equal(conflict, null);
});

test('permite turno antes de uno existente sin solaparse', () => {
  const existing = [baseAppointment({ id: 'ex1', startTime: '10:00', endTime: '10:45' })];
  const conflict = findConflict(
    { date: '2026-12-22', startTime: '09:00', endTime: '10:00' },
    existing
  );
  assert.equal(conflict, null);
});

test('ignora turnos cancelados al validar superposición', () => {
  const existing = [
    baseAppointment({ id: 'ex1', startTime: '10:00', endTime: '10:45', status: STATUSES.CANCELLED }),
  ];
  const conflict = findConflict(
    { date: '2026-12-22', startTime: '10:00', endTime: '10:45' },
    existing
  );
  assert.equal(conflict, null);
});

test('los turnos completados sí bloquean horarios', () => {
  const existing = [
    baseAppointment({ id: 'ex1', startTime: '10:00', endTime: '10:45', status: STATUSES.COMPLETED }),
  ];
  const conflict = findConflict(
    { date: '2026-12-22', startTime: '10:15', endTime: '11:00' },
    existing
  );
  assert.ok(conflict);
});

test('no compara turnos de fechas distintas', () => {
  const existing = [baseAppointment({ id: 'ex1', date: '2026-12-23', startTime: '10:00', endTime: '10:45' })];
  const conflict = findConflict(
    { date: '2026-12-22', startTime: '10:00', endTime: '10:45' },
    existing
  );
  assert.equal(conflict, null);
});

test('al editar excluye el propio turno por ID', () => {
  const existing = [baseAppointment({ id: 'self', startTime: '10:00', endTime: '10:45' })];
  const conflict = findConflict(
    { id: 'self', date: '2026-12-22', startTime: '10:00', endTime: '10:45' },
    existing
  );
  assert.equal(conflict, null);
});

test('al editar detecta conflicto con otro turno distinto', () => {
  const existing = [
    baseAppointment({ id: 'self', startTime: '10:00', endTime: '10:45' }),
    baseAppointment({ id: 'other', startTime: '10:45', endTime: '11:30', clientName: 'Pedro' }),
  ];
  const conflict = findConflict(
    { id: 'self', date: '2026-12-22', startTime: '10:15', endTime: '11:00' },
    existing
  );
  assert.ok(conflict);
  assert.equal(conflict.id, 'other');
});

test('validateAppointment rechaza campos obligatorios faltantes', () => {
  const result = validateAppointment(
    { clientName: '', service: '', date: '', startTime: '', duration: 45, phone: '', price: '' },
    []
  );
  assert.equal(result.valid, false);
  assert.ok(result.errors.clientName);
  assert.ok(result.errors.service);
  assert.ok(result.errors.date);
  assert.ok(result.errors.startTime);
  assert.ok(result.errors.price);
});

test('validateAppointment rechaza superposición y devuelve mensaje con conflicto', () => {
  const existing = [baseAppointment({ id: 'ex1', clientName: 'Juan Pérez', startTime: '10:00', endTime: '10:45' })];
  const result = validateAppointment(
    {
      clientName: 'Pedro',
      phone: '',
      service: 'Corte',
      duration: 45,
      price: 18000,
      date: '2026-12-22',
      startTime: '10:15',
    },
    existing
  );
  assert.equal(result.valid, false);
  assert.ok(result.errors.conflict);
  assert.match(result.errors.conflict, /Juan Pérez/);
  assert.match(result.errors.conflict, /10:00/);
});

test('validateAppointment acepta turno válido', () => {
  const result = validateAppointment(
    {
      clientName: 'Pedro',
      phone: '11 5555 9999',
      service: 'Barba',
      duration: 45,
      price: 18000,
      date: '2026-12-22',
      startTime: '11:00',
    },
    []
  );
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
  assert.equal(result.normalized.endTime, '11:45');
  assert.equal(result.normalized.clientName, 'Pedro');
  assert.equal(result.normalized.price, 18000);
});

test('validateAppointment permite editar el mismo turno sin falso conflicto', () => {
  const existing = [baseAppointment({ id: 'self', startTime: '10:00', endTime: '10:45' })];
  const result = validateAppointment(
    {
      clientName: 'Juan Pérez',
      phone: '',
      service: 'Corte',
      duration: 45,
      price: 18000,
      date: '2026-12-22',
      startTime: '10:00',
    },
    existing,
    { excludeId: 'self' }
  );
  assert.equal(result.valid, true);
});

test('normaliza teléfonos argentinos para WhatsApp', () => {
  assert.equal(normalizePhone('+54 9 11 1234-5678'), '5491112345678');
  assert.equal(normalizePhone('011 1234 5678'), '5491112345678');
  assert.equal(normalizePhone('11 1234 5678'), '5491112345678');
  assert.equal(normalizePhone('5491112345678'), '5491112345678');
  assert.equal(normalizePhone('221 15 123 4567'), '5492211234567');
  assert.equal(normalizePhone(''), null);
  assert.equal(normalizePhone('abc'), null);
});

test('parseBackupPayload valida estructura y contenido', () => {
  const valid = parseBackupPayload({
    app: 'Perspective barberia',
    schemaVersion: 1,
    exportedAt: '2026-12-22T12:00:00.000Z',
    appointments: [baseAppointment()],
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.appointments.length, 1);
  assert.equal(valid.appointments[0].price, 18000);

  const invalidApp = parseBackupPayload({ app: 'OtraApp', schemaVersion: 1, appointments: [] });
  assert.equal(invalidApp.valid, false);

  const invalidJson = parseBackupPayload('{nope');
  assert.equal(invalidJson.valid, false);

  const badAppt = parseBackupPayload({
    app: 'Perspective barberia',
    schemaVersion: 1,
    appointments: [{ id: 'x' }],
  });
  assert.equal(badAppt.valid, false);
});

test('compatibilidad: turno viejo sin price recibe precio por defecto al importar', () => {
  const legacy = baseAppointment();
  delete legacy.price;
  const result = parseBackupPayload({
    app: 'Perspective barberia',
    schemaVersion: 1,
    appointments: [legacy],
  });
  assert.equal(result.valid, true);
  assert.equal(result.appointments[0].price, DEFAULT_PRICE);
});

test('mensaje de WhatsApp usa precio del turno y datos registrados', () => {
  const appt = baseAppointment({ clientName: 'Ana', service: 'Corte', startTime: '15:30', date: '2026-12-23', price: 20000 });
  const msg = buildWhatsAppMessage('Hola {nombre}! Te recuerdo tu turno en Perspective barberia el {fecha} a las {hora} hs. Servicio: {servicio}. Precio: {precio}. ¡Te esperamos!', appt);
  assert.match(msg, /Ana/);
  assert.match(msg, /15:30/);
  assert.match(msg, /Corte/);
  assert.match(msg, /\\.000|20\.000/);
  const link = buildWhatsAppLink('11 5555 1234', appt, 'Precio: {precio}');
  assert.ok(link.startsWith('https://wa.me/5491155551234?text='));
  assert.ok(decodeURIComponent(link).includes('20.000') || decodeURIComponent(link).includes('.000'));
});

test('normalizePrice usa fallback para valores inválidos', () => {
  assert.equal(normalizePrice('', 18000), 18000);
  assert.equal(normalizePrice(null, 18000), 18000);
  assert.equal(normalizePrice(undefined, 18000), 18000);
  assert.equal(normalizePrice('abc', 18000), 18000);
  assert.equal(normalizePrice(25000, 18000), 25000);
});
