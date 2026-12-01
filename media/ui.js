// small shared helpers for Pawplay webviews
export const PRESETS = {
  careful: { 'auto.wordsPerMinute': 60, 'auto.typos': 0.01, 'auto.fixMistakes': 0.03, 'auto.autocomplete': 0.5, 'auto.hopAround': 0.15 },
  natural: { 'auto.wordsPerMinute': 75, 'auto.typos': 0.04, 'auto.fixMistakes': 0.12, 'auto.autocomplete': 0.7, 'auto.hopAround': 0.35 },
  messy: { 'auto.wordsPerMinute': 70, 'auto.typos': 0.14, 'auto.fixMistakes': 0.4, 'auto.autocomplete': 0.6, 'auto.hopAround': 0.6 },
  speedy: { 'auto.wordsPerMinute': 130, 'auto.typos': 0.02, 'auto.fixMistakes': 0.06, 'auto.autocomplete': 0.85, 'auto.hopAround': 0.3 }
};

export function matchPreset(settings) {
  for (const [name, p] of Object.entries(PRESETS)) {
    if (Object.entries(p).every(([k, v]) => Math.abs((+settings[k] || 0) - v) < 1e-6)) return name;
  }
  return null;
}

// segmented control / tiles: buttons with data-v
export function bindChoice(el, onPick) {
  el.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { setChoice(el, b.dataset.v); onPick(b.dataset.v); }));
}
export function setChoice(el, value) {
  el.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', String(b.dataset.v) === String(value)));
}

export function fmtSetting(fmt, v) {
  v = +v;
  if (fmt === 'pct') return Math.round(v * 100) + '%';
  if (fmt === 'wpm') return v + ' wpm';
  if (fmt === 'sec') return v === 0 ? 'never' : (v / 1000).toFixed(v % 1000 ? 2 : 0).replace(/\.?0+$/, '') + ' s';
  if (fmt === 's') return v ? v + ' s' : 'off';
  if (fmt === 'px') return v + ' px';
  if (fmt === 'pctInt') return v + '%';
  return String(v);
}

export function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const SPEEDS = [0.5, 1, 2, 3, 5, 10, 25, 50, 100, 250];
