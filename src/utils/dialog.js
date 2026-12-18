// The app's own pop-ups, in place of the browser's alert(), confirm() and
// prompt() (Figma 3155:9399). Each helper returns a promise, so a call site reads
// like the browser version it replaces:
//
//   if (!(await ask({ headline: 'Are you sure?', confirmLabel: "Yes, I'm out" }))) return;
//
// One dialog shows at a time; any opened meanwhile wait their turn. They're drawn
// by <DialogHost />, mounted once in main.jsx.

let queue = [];
let nextId = 1;
const listeners = new Set();

function open(kind, options) {
  return new Promise((resolve) => {
    queue = [...queue, { ...options, kind, id: nextId++, resolve }];
    listeners.forEach((l) => l());
  });
}

// Closes a dialog and hands its answer back to whoever opened it.
export function settle(id, value) {
  const dialog = queue.find((d) => d.id === id);
  if (!dialog) return;
  queue = queue.filter((d) => d !== dialog);
  listeners.forEach((l) => l());
  dialog.resolve(value);
}

// For useSyncExternalStore in DialogHost.
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function currentDialog() {
  return queue[0] || null;
}

// A question with Cancel and a confirm button. Resolves true or false.
//   { icon?, headline?, body?, confirmLabel, cancelLabel = 'Cancel', danger? }
// danger: a red confirm button, for what can't be undone (Cristian: Reset list).
// Otherwise it's dark, as in Figma 3050:5354.
export const ask = (options) => open('ask', options);

// A notice with one button. Resolves once it's closed.
//   { icon?, headline?, body?, buttonLabel = 'Got it' }
export const tell = (options) => open('tell', options);

// A question with a text field. Resolves the text typed, or null if cancelled.
//   { headline, body?, placeholder?, confirmLabel, cancelLabel = 'Cancel' }
export const askText = (options) => open('askText', options);

// Shows a piece of text, selected, for the person to copy by hand. Resolves once
// it's closed.
//   { headline, body?, value, buttonLabel = 'Done' }
export const showText = (options) => open('showText', options);
