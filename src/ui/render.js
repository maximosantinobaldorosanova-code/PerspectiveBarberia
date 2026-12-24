import {
  STATUS_LABELS,
  STATUSES,
  formatDateLong,
  formatDateShort,
  todayISO,
  buildWhatsAppLink,
  getAppointmentsForDate,
  formatPriceARS,
} from '../domain/appointments.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function statusBadge(status) {
  const label = STATUS_LABELS[status] || status;
  return `<span class="status-badge status-${escapeHtml(status)}">${escapeHtml(label)}</span>`;
}

function renderAppointmentCard(appt, settings) {
  const waUrl = buildWhatsAppLink(appt.phone, appt, settings?.whatsappTemplate);
  const isCancelled = appt.status === STATUSES.CANCELLED;
  const isCompleted = appt.status === STATUSES.COMPLETED;
  const canCancel = appt.status !== STATUSES.CANCELLED;

  const waButton = waUrl
    ? `<a class="btn-wa" href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Enviar WhatsApp a ${escapeHtml(appt.clientName)}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 2C6.48 2 2 6.33 2 11.67c0 1.7.46 3.36 1.34 4.82L2 22l5.7-1.3A10.2 10.2 0 0 0 12 21.33c5.52 0 10-4.33 10-9.66C22 6.33 17.52 2 12 2Z" stroke="currentColor" stroke-width="1.6"/>
          <path d="M8.6 8.7c.2-.45.42-.46.62-.47h.53c.18 0 .43.07.66.5.23.44.79 1.53.86 1.64.07.11.12.25.02.41-.1.16-.15.26-.3.4-.15.15-.31.33-.44.44-.15.12-.3.26-.13.55.18.29.78 1.27 1.67 2.06 1.15 1.01 2.12 1.32 2.42 1.47.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.41-.25.69-.15.28.1 1.78.84 2.08.99.31.15.51.23.59.36.08.13.08.74-.18 1.45-.26.71-1.5 1.36-2.07 1.41-.53.05-1.03.24-3.47-.72-2.95-1.16-4.8-4.15-4.95-4.34-.15-.2-1.18-1.56-1.18-2.98 0-1.42.75-2.12 1.01-2.41Z" fill="currentColor"/>
        </svg>
        <span>Enviar WhatsApp</span>
      </a>`
    : '';

  const completeBtn = appt.status === STATUSES.PENDING
    ? `<button class="btn-complete-inline" data-action="complete-appointment" data-id="${escapeHtml(appt.id)}" aria-label="Marcar turno de ${escapeHtml(appt.clientName)} como completado">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span>Completar</span>
      </button>`
    : isCompleted
      ? `<button class="btn-reopen-inline" data-action="reopen-appointment" data-id="${escapeHtml(appt.id)}" aria-label="Volver a pendiente el turno de ${escapeHtml(appt.clientName)}">Volver a pendiente</button>`
      : '';

  const cancelBtn = canCancel
    ? `<button class="btn-cancel-inline" data-action="cancel-appointment" data-id="${escapeHtml(appt.id)}" aria-label="Cancelar turno de ${escapeHtml(appt.clientName)}">Cancelar</button>`
    : `<span class="cancelled-label">Cancelado</span>`;

  return `
    <article class="appt-card ${isCancelled ? 'is-cancelled' : ''} ${isCompleted ? 'is-completed' : ''}" data-id="${escapeHtml(appt.id)}">
      <div class="appt-time-col">
        <span class="appt-time-start">${escapeHtml(appt.startTime)}</span>
        <span class="appt-time-line"></span>
        <span class="appt-time-end">${escapeHtml(appt.endTime)}</span>
      </div>
      <div class="appt-main">
        <div class="appt-top">
          <div class="appt-client-wrap">
            <h3 class="appt-client">${escapeHtml(appt.clientName)}</h3>
            ${appt.phone ? `<span class="appt-phone">${escapeHtml(appt.phone)}</span>` : ''}
          </div>
          ${statusBadge(appt.status)}
        </div>
        <div class="appt-meta">
          <span class="appt-service">${escapeHtml(appt.service)}</span>
          <span class="appt-dot" aria-hidden="true">·</span>
          <span class="appt-duration">${escapeHtml(String(appt.duration))} min</span>
          <span class="appt-dot" aria-hidden="true">·</span>
          <span class="appt-price">${escapeHtml(formatPriceARS(appt.price))}</span>
        </div>
        <div class="appt-actions appt-actions-simple">
          ${completeBtn}
          ${waButton}
          ${cancelBtn}
        </div>
      </div>
    </article>
  `;
}

export function renderDaySummary(appointmentsForDay) {
  const total = appointmentsForDay.length;
  const active = appointmentsForDay.filter((a) => a.status !== STATUSES.CANCELLED).length;
  if (total === 0) return '<p class="day-summary">Sin turnos para este día.</p>';
  return `<p class="day-summary">${active} turno${active === 1 ? '' : 's'} activo${active === 1 ? '' : 's'}</p>`;
}

export function renderAgendaList(appointments, selectedDate, settings) {
  const dayAppointments = getAppointmentsForDate(appointments, selectedDate);
  if (dayAppointments.length === 0) {
    return `
      <div class="empty-state" id="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none"><rect x="3" y="5" width="18" height="16" rx="3" stroke="currentColor" stroke-width="1.5"/><path d="M8 3v4M16 3v4M3 10h18" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </div>
        <p class="empty-title">No hay turnos para este día</p>
        <p class="empty-text">Usá el botón <strong>Agendar turno</strong> para crear uno.</p>
      </div>
    `;
  }
  return `
    <div class="agenda-list" aria-label="Turnos del día">
      ${dayAppointments.map((appt) => renderAppointmentCard(appt, settings)).join('')}
    </div>
  `;
}

function getMonthMatrix(year, monthIndex) {
  // monthIndex 0-based
  const first = new Date(year, monthIndex, 1);
  const last = new Date(year, monthIndex + 1, 0);
  // Monday-based week (0=Mon..6=Sun)
  const startDay = (first.getDay() + 6) % 7;
  const daysInMonth = last.getDate();

  const cells = [];
  for (let i = 0; i < startDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function formatMonthLabel(year, monthIndex) {
  const date = new Date(year, monthIndex, 1);
  const label = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function isoForDay(year, monthIndex, day) {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function renderCalendar(selectedDate, appointments) {
  const [y, m] = selectedDate.split('-').map(Number);
  const year = y;
  const monthIndex = m - 1;
  const cells = getMonthMatrix(year, monthIndex);
  const today = todayISO();

  // Days that have active appointments in this month
  const monthPrefix = `${year}-${String(m).padStart(2, '0')}-`;
  const daysWithAppts = new Set(
    appointments
      .filter((a) => a.date.startsWith(monthPrefix) && a.status !== STATUSES.CANCELLED)
      .map((a) => a.date)
  );

  const weekDays = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
  const header = weekDays.map((d) => `<span class="cal-weekday">${d}</span>`).join('');

  const grid = cells.map((day, idx) => {
    if (!day) return '<span class="cal-cell cal-empty" aria-hidden="true"></span>';
    const iso = isoForDay(year, monthIndex, day);
    const isSelected = iso === selectedDate;
    const isToday = iso === today;
    const hasAppts = daysWithAppts.has(iso);
    const classes = [
      'cal-cell',
      'cal-day',
      isSelected ? 'is-selected' : '',
      isToday ? 'is-today' : '',
      hasAppts ? 'has-appts' : '',
    ].filter(Boolean).join(' ');
    return `<button type="button" class="${classes}" data-action="select-day" data-date="${iso}" aria-pressed="${isSelected ? 'true' : 'false'}" aria-label="${iso}">${day}</button>`;
  }).join('');

  return `
    <div class="calendar">
      <div class="calendar-header">
        <button class="icon-btn nav-btn" id="btn-cal-prev" aria-label="Mes anterior">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m14 6-6 6 6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <p class="calendar-month">${escapeHtml(formatMonthLabel(year, monthIndex))}</p>
        <button class="icon-btn nav-btn" id="btn-cal-next" aria-label="Mes siguiente">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m10 6 6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
      <div class="calendar-weekdays">${header}</div>
      <div class="calendar-grid">${grid}</div>
    </div>
  `;
}

export function renderApp(state) {
  const { selectedDate, appointments, settings } = state;
  const longDate = formatDateLong(selectedDate);
  const shortDate = formatDateShort(selectedDate);
  const dayAppointments = getAppointmentsForDate(appointments, selectedDate);
  const cancellableCount = dayAppointments.filter((a) => a.status !== STATUSES.CANCELLED).length;
  const priceLabel = formatPriceARS(settings?.price ?? 0);

  return `
    <div class="app-shell">
      <header class="topbar topbar-simple">
        <div class="brand">
          <div class="brand-mark">
            <img
              src="/images/logo-perspective.jpg"
              alt="Logo de Perspective barbería"
              class="brand-logo"
              width="96"
              height="96"
              decoding="async"
              fetchpriority="high"
            />
          </div>
          <div class="brand-text">
            <p class="brand-name">Perspective</p>
            <p class="brand-sub">Barbería</p>
          </div>
        </div>
      </header>

      <main class="main main-simple">
        <section class="greeting-block">
          <p class="greeting-eyebrow">Perspective barbería</p>
          <h1 class="greeting-title">Hola Yoel !</h1>
          <p class="greeting-sub">Gestioná tus turnos de forma simple.</p>
        </section>

        <section class="quick-actions" aria-label="Acciones principales">
          <button class="btn-primary btn-action-main" id="btn-new-appointment">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            <span>Agendar turno</span>
          </button>
          <button class="btn-secondary btn-action-main btn-cancel-main" id="btn-cancel-appointment" ${cancellableCount === 0 ? 'disabled title="No hay turnos activos para cancelar"' : ''}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.7"/><path d="m9 9 6 6M15 9l-6 6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
            <span>Cancelar turno</span>
          </button>
        </section>

        <section class="calendar-section calendar-collapsible" aria-label="Calendario">
          <div class="calendar-toggle-row">
            <button class="btn-secondary btn-calendar-toggle" id="btn-toggle-calendar" aria-expanded="${state.calendarOpen ? 'true' : 'false'}" aria-controls="calendar-panel">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M8 3v4M16 3v4M3 10h18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
              <span>Calendario</span>
              <span class="calendar-toggle-date">${escapeHtml(shortDate)}</span>
            </button>
            <button class="btn-ghost btn-today-inline" id="btn-today">Hoy</button>
          </div>
          <div class="calendar-panel ${state.calendarOpen ? 'is-open' : ''}" id="calendar-panel">
            ${state.calendarOpen ? renderCalendar(selectedDate, appointments) : ''}
          </div>
        </section>

        <section class="agenda-section" aria-label="Turnos del día seleccionado">
          <div class="section-head section-head-row">
            <div>
              <p class="section-label">Turnos del día</p>
              <p class="selected-day-title">${escapeHtml(longDate)}</p>
              <p class="day-date">${escapeHtml(shortDate)}</p>
            </div>
            <div class="section-head-right">
              ${renderDaySummary(dayAppointments)}
            </div>
          </div>
          <div id="agenda-container">
            ${renderAgendaList(appointments, selectedDate, settings)}
          </div>
        </section>

        <section class="admin-section" aria-label="Administración">
          <div class="admin-actions-row">
            <button class="btn-secondary btn-admin-quick" id="btn-settings">
              <span>Ajustes</span>
              <span class="btn-admin-meta">Precio: ${escapeHtml(priceLabel)}</span>
            </button>
            <button class="btn-secondary btn-admin-quick btn-report" id="btn-report">
              <img src="/images/excel.png" alt="" class="btn-report-icon" width="24" height="24" decoding="async" />
              <span>Descargar informe mensual</span>
            </button>
          </div>
          <details class="admin-details">
            <summary class="admin-summary">
              <div class="admin-summary-left">
                <span class="admin-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 3v3M12 18v3M4.2 7.2l2.1 1.2M17.7 15.6l2.1 1.2M3 12h3M18 12h3M4.2 16.8l2.1-1.2M17.7 8.4l2.1-1.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="12" r="3.5" stroke="currentColor" stroke-width="1.5"/></svg>
                </span>
                <div>
                  <p class="admin-title">Respaldos</p>
                  <p class="admin-sub">Exportar o importar turnos</p>
                </div>
              </div>
              <span class="admin-chevron" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
              </span>
            </summary>
            <div class="admin-body">
              <p class="admin-note">Exportá un respaldo JSON para guardar tus turnos o importalo en otro dispositivo.</p>
              <div class="admin-actions">
                <button class="btn-secondary" id="btn-export">Exportar respaldo</button>
                <button class="btn-secondary" id="btn-import-trigger">Importar respaldo</button>
                <input type="file" id="import-file-input" accept="application/json,.json" class="sr-only" />
              </div>
              <p class="admin-meta" id="admin-meta">Turnos guardados: ${appointments.length}</p>
            </div>
          </details>
        </section>
      </main>

      <footer class="footer">
        <p>Perspective barberia · Funciona sin conexión</p>
      </footer>
    </div>

    <!-- Modal: turno -->
    <div class="modal-overlay" id="appointment-modal" aria-hidden="true">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-header">
          <div>
            <p class="modal-eyebrow">Agenda</p>
            <h2 class="modal-title" id="modal-title">Agendar turno</h2>
          </div>
          <button class="icon-btn" id="modal-close" aria-label="Cerrar">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          </button>
        </div>
        <form id="appointment-form" class="modal-body" novalidate>
          <input type="hidden" name="id" id="field-id" />
          <div class="form-grid form-grid-simple">
            <label class="field">
              <span class="field-label">Nombre del cliente <span class="req">*</span></span>
              <input type="text" name="clientName" id="field-clientName" class="input" autocomplete="name" required maxlength="80" />
              <span class="field-error" id="err-clientName"></span>
            </label>
            <label class="field">
              <span class="field-label">Teléfono</span>
              <input type="tel" name="phone" id="field-phone" class="input" autocomplete="tel" inputmode="tel" maxlength="30" />
              <span class="field-hint">Opcional. Se usa para WhatsApp.</span>
              <span class="field-error" id="err-phone"></span>
            </label>
            <label class="field">
              <span class="field-label">Servicio <span class="req">*</span></span>
              <select name="service" id="field-service" class="input" required>
                <option value="Corte">Corte</option>
                <option value="Corte + barba">Corte + barba</option>
                <option value="Barba">Barba</option>
                <option value="Perfilado">Perfilado</option>
                <option value="Color">Color</option>
                <option value="Otro">Otro</option>
              </select>
              <span class="field-error" id="err-service"></span>
            </label>
            <label class="field">
              <span class="field-label">Precio (ARS) <span class="req">*</span></span>
              <input type="number" name="price" id="field-price" class="input" min="0" step="1" inputmode="numeric" required />
              <span class="field-hint">Se guarda en este turno (los cambios en Ajustes no lo modifican).</span>
              <span class="field-error" id="err-price"></span>
            </label>
            <label class="field">
              <span class="field-label">Fecha <span class="req">*</span></span>
              <input type="date" name="date" id="field-date" class="input" required />
              <span class="field-error" id="err-date"></span>
            </label>
            <label class="field">
              <span class="field-label">Hora de inicio <span class="req">*</span></span>
              <input type="time" name="startTime" id="field-startTime" class="input" required step="300" />
              <span class="field-error" id="err-startTime"></span>
            </label>
          </div>
          <p class="form-fixed-note">Cada turno dura 45 minutos.</p>
          <div class="form-feedback" id="form-feedback" role="alert" aria-live="polite"></div>
          <div class="modal-footer">
            <button type="button" class="btn-secondary" id="modal-cancel">Cancelar</button>
            <button type="submit" class="btn-primary" id="modal-save">Guardar turno</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal: ajustes -->
    <div class="modal-overlay" id="settings-modal" aria-hidden="true">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div class="modal-header">
          <div>
            <p class="modal-eyebrow">Configuración</p>
            <h2 class="modal-title" id="settings-title">Ajustes</h2>
          </div>
          <button class="icon-btn" id="settings-close" aria-label="Cerrar">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          </button>
        </div>
        <form id="settings-form" class="modal-body" novalidate>
          <div class="form-grid form-grid-simple">
            <label class="field">
              <span class="field-label">Precio por corte (ARS) <span class="req">*</span></span>
              <input type="number" name="price" id="settings-price" class="input" min="0" step="1" inputmode="numeric" required />
              <span class="field-hint">Se aplica a los turnos nuevos. Los turnos ya creados conservan su precio.</span>
              <span class="field-error" id="err-settings-price"></span>
            </label>
            <label class="field field-full">
              <span class="field-label">Mensaje de WhatsApp <span class="req">*</span></span>
              <textarea name="whatsappTemplate" id="settings-wa-template" class="input input-textarea" rows="4" required></textarea>
              <span class="field-hint">Variables: {nombre} {fecha} {hora} {servicio} {precio}</span>
              <span class="field-error" id="err-settings-wa"></span>
            </label>
          </div>
          <div class="form-feedback" id="settings-feedback" role="alert" aria-live="polite"></div>
          <div class="modal-footer">
            <button type="button" class="btn-secondary" id="settings-cancel">Cancelar</button>
            <button type="submit" class="btn-primary" id="settings-save">Guardar ajustes</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal: cancelar turno -->
    <div class="modal-overlay" id="cancel-modal" aria-hidden="true">
      <div class="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="cancel-modal-title">
        <div class="modal-header">
          <div>
            <p class="modal-eyebrow">Agenda</p>
            <h2 class="modal-title" id="cancel-modal-title">Cancelar turno</h2>
          </div>
          <button class="icon-btn" id="cancel-modal-close" aria-label="Cerrar">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          </button>
        </div>
        <div class="modal-body">
          <p class="cancel-modal-text">Seleccioná el turno que querés cancelar.</p>
          <div id="cancel-list" class="cancel-list"></div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn-secondary" id="cancel-modal-back">Volver</button>
        </div>
      </div>
    </div>

    <!-- Confirm dialog -->
    <div class="modal-overlay" id="confirm-modal" aria-hidden="true">
      <div class="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <div class="modal-header">
          <div>
            <p class="modal-eyebrow">Confirmación</p>
            <h2 class="modal-title" id="confirm-title">Confirmar</h2>
          </div>
          <button class="icon-btn" id="confirm-close" aria-label="Cerrar">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          </button>
        </div>
        <div class="modal-body">
          <p class="confirm-message" id="confirm-message"></p>
          <div class="confirm-details" id="confirm-details"></div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn-secondary" id="confirm-cancel">Volver</button>
          <button type="button" class="btn-danger" id="confirm-accept">Confirmar</button>
        </div>
      </div>
    </div>

    <!-- Toast container -->
    <div class="toast-container" id="toast-container" aria-live="polite" aria-atomic="true"></div>
  `;
}

export function renderCancelList(appointments, selectedDate) {
  const dayAppointments = getAppointmentsForDate(appointments, selectedDate)
    .filter((a) => a.status !== STATUSES.CANCELLED);

  if (dayAppointments.length === 0) {
    return `<p class="cancel-empty">No hay turnos activos para cancelar en este día.</p>`;
  }

  return dayAppointments.map((appt) => `
    <div class="cancel-item">
      <div class="cancel-item-info">
        <p class="cancel-item-time">${escapeHtml(appt.startTime)} - ${escapeHtml(appt.endTime)}</p>
        <p class="cancel-item-name">${escapeHtml(appt.clientName)}</p>
        <p class="cancel-item-service">${escapeHtml(appt.service)}</p>
      </div>
      <button class="btn-cancel-inline" data-action="confirm-cancel" data-id="${escapeHtml(appt.id)}">Cancelar</button>
    </div>
  `).join('');
}
