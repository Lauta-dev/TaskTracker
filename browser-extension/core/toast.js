import { icon } from './icons.js';
import { escapeHTML } from './util.js';

const timers = new WeakMap();

export function showToast(message, { tone = 'ok', duration = 2800 } = {}) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }

  const previous = timers.get(toast);
  if (previous) {
    clearTimeout(previous.hide);
    clearTimeout(previous.remove);
  }

  toast.dataset.tone = tone;
  toast.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-live', tone === 'error' ? 'assertive' : 'polite');
  toast.innerHTML = `${icon(tone === 'error' ? 'alert' : 'check', { size: 16 })}<span>${escapeHTML(message)}</span>`;
  toast.hidden = false;
  toast.classList.remove('is-leaving');

  const hide = setTimeout(() => {
    toast.classList.add('is-leaving');
    const remove = setTimeout(() => {
      if (toast.classList.contains('is-leaving')) toast.hidden = true;
      toast.classList.remove('is-leaving');
    }, 200);
    timers.set(toast, { hide, remove });
  }, duration);
  timers.set(toast, { hide, remove: null });
}
