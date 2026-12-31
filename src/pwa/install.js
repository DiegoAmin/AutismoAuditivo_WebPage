const standalone = window.matchMedia('(display-mode: standalone)');
const listeners = new Set();
let snapshot = { prompt: null, installed: standalone.matches || navigator.standalone === true };

function publish(next) {
  snapshot = next;
  listeners.forEach(listener => listener());
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  publish({ ...snapshot, prompt: event });
});
window.addEventListener('appinstalled', () => publish({ installed: true, prompt: null }));
standalone.addEventListener('change', event => {
  publish({ ...snapshot, installed: event.matches || navigator.standalone === true });
});

export function subscribeInstall(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function installSnapshot() {
  return snapshot;
}

export async function requestInstall() {
  const { prompt } = snapshot;
  if (!prompt) return;
  try {
    await prompt.prompt();
  } finally {
    if (snapshot.prompt === prompt) publish({ ...snapshot, prompt: null });
  }
}
