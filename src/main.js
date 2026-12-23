import './styles.css';
import {
  todayISO,
  addDays,
  getAppointmentsForDate,
  createAppointment,
  changeStatus,
  validateAppointment,
  sortAppointments,
  STATUSES,
} from './domain/appointments.js';
import { loadAppointments, saveAppointments } from './data/storage.js';
import { renderApp, renderAgendaList, renderDaySummary, renderCancelList } from './ui/render.js';
import {
  getFormElements,
  openModal,
  closeModal,
  fillForm,
  bindFormAutoCalc,
  readFormData,
  showFormErrors,
  clearFormErrors,
  getSuggestedStartTime,
} from './ui/form.js';
import { downloadBackup, readBackupFile } from './ui/backup.js';

/** @type {{appointments: Array, selectedDate: string, calendarOpen: boolean}} */
const state = {
  appointments: [],
  selectedDate: todayISO(),
  calendarOpen: false,
};

let formEls = null;
let confirmResolver = null;

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`.trim();
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3400);
}

function persist() {
  const result = saveAppointments(state.appointments);
  if (!result.ok) {
    showToast(result.error || 'No se pudieron guardar los cambios.', 'error');
  }
  return result.ok;
}

function setAppointments(next) {
  state.appointments = sortAppointments(next);
}

function refreshAgenda() {
  const container = document.getElementById('agenda-container');
  if (container) {
    container.innerHTML = renderAgendaList(state.appointments, state.selectedDate);
  }
  const summary = document.querySelector('.day-summary');
  if (summary) {
    const dayAppointments = getAppointmentsForDate(state.appointments, state.selectedDate);
    summary.outerHTML = renderDaySummary(dayAppointments);
  }
  const meta = document.getElementById('admin-meta');
  if (meta) {
    meta.textContent = `Turnos guardados: ${state.appointments.length}`;
  }
}

function rerender() {
  const scrollY = window.scrollY;
  mount();
  window.scrollTo({ top: scrollY, behavior: 'instant' });
}

function updateDayHeader() {
  rerender();
}

function mount() {
  const app = document.getElementById('app');
  app.innerHTML = renderApp(state);
  bindEvents();
  formEls = getFormElements();
  bindFormAutoCalc(formEls);
  bindModalEvents();
}

function addMonths(isoDate, delta) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const base = new Date(y, m - 1 + delta, 1);
  const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  const day = Math.min(d, lastDay);
  const yyyy = base.getFullYear();
  const mm = String(base.getMonth() + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function openNewAppointment() {
  formEls = getFormElements();
  const defaultStart = getSuggestedStartTime(state.appointments, state.selectedDate);
  fillForm(formEls, { appointment: null, defaultDate: state.selectedDate, defaultStartTime: defaultStart });
  const title = document.getElementById('modal-title');
  if (title) title.textContent = 'Agendar turno';
  openModal(formEls);
}

function handleSaveAppointment(event) {
  event.preventDefault();
  formEls = getFormElements();
  const data = readFormData(formEls);
  const result = validateAppointment(data, state.appointments, { excludeId: data.id });

  if (!result.valid) {
    showFormErrors(formEls, { ...result.errors });
    return;
  }

  clearFormErrors(formEls);

  const appt = createAppointment(result.normalized);
  setAppointments([...state.appointments, appt]);
  if (!persist()) return;
  closeModal(formEls);
  state.selectedDate = appt.date;
  rerender();
  showToast('Turno agendado.', 'success');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function openConfirm({ title, message, detailsHtml = '', confirmLabel = 'Confirmar', danger = false }) {
  const overlay = document.getElementById('confirm-modal');
  const titleEl = document.getElementById('confirm-title');
  const msgEl = document.getElementById('confirm-message');
  const detailsEl = document.getElementById('confirm-details');
  const acceptBtn = document.getElementById('confirm-accept');
  const cancelBtn = document.getElementById('confirm-cancel');
  const closeBtn = document.getElementById('confirm-close');

  titleEl.textContent = title;
  msgEl.textContent = message;
  detailsEl.innerHTML = detailsHtml;
  acceptBtn.textContent = confirmLabel;
  acceptBtn.className = danger ? 'btn-danger' : 'btn-primary';

  overlay.classList.add('is-open');
  overlay.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');

  return new Promise((resolve) => {
    confirmResolver = resolve;

    const cleanup = () => {
      acceptBtn.removeEventListener('click', onAccept);
      cancelBtn.removeEventListener('click', onCancel);
      closeBtn.removeEventListener('click', onCancel);
      overlay.removeEventListener('click', onOverlay);
      document.removeEventListener('keydown', onKey);
    };
    const close = (val) => {
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
      const anyOpen = document.querySelector('.modal-overlay.is-open');
      if (!anyOpen) document.body.classList.remove('modal-open');
      cleanup();
      const r = confirmResolver;
      confirmResolver = null;
      if (r) r(val);
    };
    const onAccept = () => close(true);
    const onCancel = () => close(false);
    const onOverlay = (e) => { if (e.target === overlay) close(false); };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close(false);
      }
    };

    acceptBtn.addEventListener('click', onAccept);
    cancelBtn.addEventListener('click', onCancel);
    closeBtn.addEventListener('click', onCancel);
    overlay.addEventListener('click', onOverlay);
    document.addEventListener('keydown', onKey);

    requestAnimationFrame(() => acceptBtn.focus({ preventScroll: true }));
  });
}

function closeCancelModal() {
  const overlay = document.getElementById('cancel-modal');
  if (!overlay) return;
  overlay.classList.remove('is-open');
  overlay.setAttribute('aria-hidden', 'true');
  const anyOpen = document.querySelector('.modal-overlay.is-open');
  if (!anyOpen) document.body.classList.remove('modal-open');
}

function openCancelModal() {
  const overlay = document.getElementById('cancel-modal');
  const list = document.getElementById('cancel-list');
  if (!overlay || !list) return;
  list.innerHTML = renderCancelList(state.appointments, state.selectedDate);
  overlay.classList.add('is-open');
  overlay.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
}

function handleCancelAppointment(id) {
  const appt = state.appointments.find((a) => a.id === id);
  if (!appt || appt.status === STATUSES.CANCELLED) return;
  openConfirm({
    title: 'Cancelar turno',
    message: `¿Querés cancelar el turno de ${appt.clientName}?`,
    detailsHtml: `
      <div class="detail-card">
        <div class="detail-row"><span class="detail-label">Fecha</span><span class="detail-value">${escapeHtml(formatDateForConfirm(appt.date))}</span></div>
        <div class="detail-row"><span class="detail-label">Horario</span><span class="detail-value">${escapeHtml(appt.startTime)} – ${escapeHtml(appt.endTime)}</span></div>
        <div class="detail-row"><span class="detail-label">Servicio</span><span class="detail-value">${escapeHtml(appt.service)}</span></div>
      </div>
      <p class="confirm-warning">El turno quedará como cancelado.</p>
    `,
    confirmLabel: 'Cancelar turno',
    danger: true,
  }).then((ok) => {
    if (!ok) return;
    const updated = changeStatus(appt, STATUSES.CANCELLED);
    setAppointments(state.appointments.map((a) => (a.id === id ? updated : a)));
    if (!persist()) return;
    closeCancelModal();
    rerender();
    showToast('Turno cancelado.', 'success');
  });
}

function formatDateForConfirm(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

function handleExport() {
  const { count } = downloadBackup(state.appointments);
  showToast(`Respaldo exportado (${count} turno${count === 1 ? '' : 's'}).`, 'success');
}

async function handleImportFile(file) {
  const result = await readBackupFile(file);
  if (!result.ok) {
    showToast(result.error || 'El archivo de respaldo no es válido.', 'error');
    return;
  }

  const count = result.appointments.length;
  const exportedAt = result.exportedAt
    ? new Date(result.exportedAt).toLocaleString('es-AR')
    : 'No disponible';

  const confirmed = await openConfirm({
    title: 'Importar respaldo',
    message: `Vas a importar un respaldo con ${count} turno${count === 1 ? '' : 's'}.`,
    detailsHtml: `
      <div class="detail-card">
        <div class="detail-row"><span class="detail-label">Turnos en el respaldo</span><span class="detail-value">${count}</span></div>
        <div class="detail-row"><span class="detail-label">Turnos actuales</span><span class="detail-value">${state.appointments.length}</span></div>
        <div class="detail-row"><span class="detail-label">Exportado</span><span class="detail-value">${escapeHtml(exportedAt)}</span></div>
      </div>
      <p class="confirm-warning">Esto reemplazará los turnos actuales por los del respaldo. Esta acción no se puede deshacer.</p>
    `,
    confirmLabel: 'Reemplazar datos',
    danger: true,
  });

  if (!confirmed) return;

  setAppointments(result.appointments);
  const ok = persist();
  if (!ok) return;
  rerender();
  showToast(`Respaldo importado: ${count} turno${count === 1 ? '' : 's'}.`, 'success');
}

function bindModalEvents() {
  formEls = getFormElements();
  formEls.closeBtn.addEventListener('click', () => closeModal(formEls));
  formEls.cancelBtn.addEventListener('click', () => closeModal(formEls));
  formEls.form.addEventListener('submit', handleSaveAppointment);
  formEls.overlay.addEventListener('click', (e) => {
    if (e.target === formEls.overlay) closeModal(formEls);
  });

  const cancelOverlay = document.getElementById('cancel-modal');
  const cancelClose = document.getElementById('cancel-modal-close');
  const cancelBack = document.getElementById('cancel-modal-back');
  cancelClose.addEventListener('click', closeCancelModal);
  cancelBack.addEventListener('click', closeCancelModal);
  cancelOverlay.addEventListener('click', (e) => {
    if (e.target === cancelOverlay) closeCancelModal();
  });
}

let globalListenersBound = false;

function bindEvents() {
  const newBtn = document.getElementById('btn-new-appointment');
  if (newBtn) newBtn.addEventListener('click', openNewAppointment);

  const cancelBtn = document.getElementById('btn-cancel-appointment');
  if (cancelBtn) cancelBtn.addEventListener('click', openCancelModal);

  const calPrev = document.getElementById('btn-cal-prev');
  if (calPrev) calPrev.addEventListener('click', () => {
    state.selectedDate = addMonths(state.selectedDate, -1);
    updateDayHeader();
  });

  const calNext = document.getElementById('btn-cal-next');
  if (calNext) calNext.addEventListener('click', () => {
    state.selectedDate = addMonths(state.selectedDate, 1);
    updateDayHeader();
  });

  const todayBtn = document.getElementById('btn-today');
  if (todayBtn) {
    todayBtn.addEventListener('click', () => {
      state.selectedDate = todayISO();
      updateDayHeader();
    });
  }

  const calToggle = document.getElementById('btn-toggle-calendar');
  if (calToggle) {
    calToggle.addEventListener('click', () => {
      state.calendarOpen = !state.calendarOpen;
      rerender();
    });
  }

  const exportBtn = document.getElementById('btn-export');
  if (exportBtn) exportBtn.addEventListener('click', handleExport);

  const importInput = document.getElementById('import-file-input');
  const importTrigger = document.getElementById('btn-import-trigger');
  if (importTrigger && importInput) {
    importTrigger.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (file) await handleImportFile(file);
    });
  }

  // Bind global listeners once to avoid duplicates on rerender
  if (!globalListenersBound) {
    document.addEventListener('click', onGlobalClick);
    document.addEventListener('keydown', onGlobalKeydown);
    globalListenersBound = true;
  }
}

function onGlobalClick(e) {
  const dayBtn = e.target.closest('[data-action="select-day"]');
  if (dayBtn) {
    const { date } = dayBtn.dataset;
    if (date) {
      state.selectedDate = date;
      state.calendarOpen = false;
      updateDayHeader();
    }
    return;
  }

  const cancelActionBtn = e.target.closest('[data-action="cancel-appointment"], [data-action="confirm-cancel"]');
  if (cancelActionBtn) {
    handleCancelAppointment(cancelActionBtn.dataset.id);
  }
}

function onGlobalKeydown(e) {
  if (e.key !== 'Escape') return;
  const confirmModal = document.getElementById('confirm-modal');
  if (confirmModal && confirmModal.classList.contains('is-open')) return;
  const cancelModal = document.getElementById('cancel-modal');
  if (cancelModal && cancelModal.classList.contains('is-open')) {
    e.preventDefault();
    closeCancelModal();
    return;
  }
  const apptModal = document.getElementById('appointment-modal');
  if (apptModal && apptModal.classList.contains('is-open')) {
    e.preventDefault();
    closeModal(getFormElements());
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            newWorker.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      });
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
    } catch (err) {
      console.warn('[Perspective barberia] No se pudo registrar el Service Worker:', err);
    }
  });
}

function init() {
  const { appointments, error } = loadAppointments();
  state.appointments = appointments;
  state.selectedDate = todayISO();
  mount();
  if (error) {
    showToast(error, 'error');
  }
  registerServiceWorker();
}

init();
