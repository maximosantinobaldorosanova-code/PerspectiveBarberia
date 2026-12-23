import {
  SERVICES,
  STATUSES,
  STATUS_LABELS,
  calculateEndTime,
  validateAppointment,
  DEFAULT_PRICE,
  normalizePrice,
} from '../domain/appointments.js';

const FIXED_DURATION = 45;

export function getFormElements() {
  return {
    overlay: document.getElementById('appointment-modal'),
    form: document.getElementById('appointment-form'),
    title: document.getElementById('modal-title'),
    closeBtn: document.getElementById('modal-close'),
    cancelBtn: document.getElementById('modal-cancel'),
    saveBtn: document.getElementById('modal-save'),
    feedback: document.getElementById('form-feedback'),
    fields: {
      id: document.getElementById('field-id'),
      clientName: document.getElementById('field-clientName'),
      phone: document.getElementById('field-phone'),
      service: document.getElementById('field-service'),
      price: document.getElementById('field-price'),
      date: document.getElementById('field-date'),
      startTime: document.getElementById('field-startTime'),
    },
    statusDisplay: document.getElementById('field-status-display'),
    errors: {
      clientName: document.getElementById('err-clientName'),
      phone: document.getElementById('err-phone'),
      service: document.getElementById('err-service'),
      price: document.getElementById('err-price'),
      date: document.getElementById('err-date'),
      startTime: document.getElementById('err-startTime'),
    },
  };
}

export function openModal(el) {
  el.overlay.classList.add('is-open');
  el.overlay.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
  // Focus first field
  requestAnimationFrame(() => {
    el.fields.clientName?.focus({ preventScroll: true });
  });
}

export function closeModal(el) {
  el.overlay.classList.remove('is-open');
  el.overlay.setAttribute('aria-hidden', 'true');
  // Only remove modal-open if no other overlay open
  const anyOpen = document.querySelector('.modal-overlay.is-open');
  if (!anyOpen) document.body.classList.remove('modal-open');
}

export function clearFormErrors(el) {
  for (const key of Object.keys(el.errors)) {
    el.errors[key].textContent = '';
  }
  for (const input of Object.values(el.fields)) {
    input?.classList?.remove('input-error');
  }
  el.feedback.textContent = '';
  el.feedback.className = 'form-feedback';
}

export function showFormErrors(el, errors) {
  clearFormErrors(el);
  for (const [key, msg] of Object.entries(errors)) {
    if (key === 'conflict') {
      el.feedback.textContent = msg;
      el.feedback.className = 'form-feedback is-error';
      continue;
    }
    if (el.errors[key]) {
      el.errors[key].textContent = msg;
    }
    if (el.fields[key]) {
      el.fields[key].classList.add('input-error');
    }
  }
  // Focus first invalid field
  const firstKey = Object.keys(errors).find((k) => k !== 'conflict' && el.fields[k]);
  if (firstKey) el.fields[firstKey].focus({ preventScroll: true });
}

export function readFormData(el) {
  return {
    id: el.fields.id.value || null,
    clientName: el.fields.clientName.value.trim(),
    phone: el.fields.phone.value.trim(),
    service: el.fields.service.value,
    duration: FIXED_DURATION,
    price: el.fields.price?.value ?? '',
    date: el.fields.date.value,
    startTime: el.fields.startTime.value,
  };
}

export function fillForm(el, { appointment = null, defaultDate, defaultStartTime = '', defaultPrice = DEFAULT_PRICE }) {
  clearFormErrors(el);
  if (appointment) {
    el.title.textContent = 'Editar turno';
    el.saveBtn.textContent = 'Guardar cambios';
    el.fields.id.value = appointment.id;
    el.fields.clientName.value = appointment.clientName || '';
    el.fields.phone.value = appointment.phone || '';
    el.fields.service.value = appointment.service || SERVICES[0];
    if (el.fields.price) el.fields.price.value = normalizePrice(appointment.price, defaultPrice);
    el.fields.date.value = appointment.date || defaultDate;
    el.fields.startTime.value = appointment.startTime || '';
    if (el.statusDisplay) el.statusDisplay.textContent = STATUS_LABELS[appointment.status] || STATUS_LABELS[STATUSES.PENDING];
  } else {
    el.title.textContent = 'Agendar turno';
    el.saveBtn.textContent = 'Guardar turno';
    el.fields.id.value = '';
    el.form.reset();
    el.fields.service.value = SERVICES[0];
    if (el.fields.price) el.fields.price.value = normalizePrice(defaultPrice, DEFAULT_PRICE);
    el.fields.date.value = defaultDate;
    el.fields.startTime.value = defaultStartTime;
    if (el.statusDisplay) el.statusDisplay.textContent = STATUS_LABELS[STATUSES.PENDING];
  }
}

export function syncEndTime() {
  // No-op: duration is fixed to 45 minutes and end time is not shown in the form.
}

export function bindFormAutoCalc() {
  // No-op: no end-time field to sync.
}

export function getSuggestedStartTime(appointments, date) {
  // Suggest next free slot: after last non-cancelled appointment on that day, or 09:00
  const dayAppts = appointments
    .filter((a) => a.date === date && a.status !== STATUSES.CANCELLED)
    .sort((a, b) => (a.endTime < b.endTime ? 1 : -1));
  if (dayAppts.length === 0) return '09:00';
  const lastEnd = dayAppts[0].endTime;
  // clamp to 23:30
  if (lastEnd >= '23:30') return '09:00';
  return lastEnd;
}

export function collectFormValidation(el, appointments) {
  const data = readFormData(el);
  return validateAppointment(data, appointments, { excludeId: data.id });
}
