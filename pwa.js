(() => {
  const nativePlatform = new URLSearchParams(location.search).get('app');
  const button = document.getElementById('install-app');
  const dialog = document.getElementById('install-dialog');
  const status = document.getElementById('offline-status');
  if (nativePlatform === 'windows') {
    button.hidden = true;
    status.hidden = false;
    status.textContent = 'Zelfstandige app · Offline';
    return;
  }
  button.hidden = false;
  button.textContent = 'App installeren';
  button.addEventListener('click', () => dialog.showModal());
  document.getElementById('install-close').addEventListener('click', () => dialog.close());
  // De installatieknop verwijst enkel naar de echte Windows-app, niet naar een browserinstallatie.
  window.addEventListener('beforeinstallprompt', event => event.preventDefault());
  let offlineReady = false;
  function updateStatus() {
    status.hidden = !offlineReady;
    status.textContent = navigator.onLine ? 'Offline beschikbaar' : 'Offline modus';
  }
  window.addEventListener('online', updateStatus);
  window.addEventListener('offline', updateStatus);
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
      offlineReady = true;
      updateStatus();
    }).catch(error => console.warn('Offline gebruiken niet beschikbaar', error));
  }
})();
