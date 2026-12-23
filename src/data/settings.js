import { DEFAULT_PRICE, DEFAULT_WA_MESSAGE } from '../domain/appointments.js';

export { DEFAULT_PRICE, DEFAULT_WA_MESSAGE };
export const SETTINGS_KEY = 'perspective.settings.v1';

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { price: DEFAULT_PRICE, whatsappTemplate: DEFAULT_WA_MESSAGE };
    const parsed = JSON.parse(raw);
    const price = Number(parsed?.price);
    return {
      price: Number.isFinite(price) && price >= 0 ? Math.round(price) : DEFAULT_PRICE,
      whatsappTemplate: typeof parsed?.whatsappTemplate === 'string' && parsed.whatsappTemplate.trim()
        ? parsed.whatsappTemplate
        : DEFAULT_WA_MESSAGE,
    };
  } catch {
    return { price: DEFAULT_PRICE, whatsappTemplate: DEFAULT_WA_MESSAGE };
  }
}

export function saveSettings(settings) {
  const payload = {
    price: Number.isFinite(Number(settings?.price)) && Number(settings.price) >= 0 ? Math.round(Number(settings.price)) : DEFAULT_PRICE,
    whatsappTemplate: typeof settings?.whatsappTemplate === 'string' && settings.whatsappTemplate.trim()
      ? settings.whatsappTemplate.trim()
      : DEFAULT_WA_MESSAGE,
  };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload));
  return payload;
}
