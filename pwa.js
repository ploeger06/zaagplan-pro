(() => {
  const nativePlatform=new URLSearchParams(location.search).get('app');
  const button = document.getElementById('install-app');
  const dialog = document.getElementById('install-dialog');
  const native = document.getElementById('install-native');
  const instructions = document.getElementById('install-instructions');
  const status = document.getElementById('offline-status');
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(navigator.userAgent);
  if(nativePlatform==='windows'||nativePlatform==='android'){
    button.hidden=true;status.hidden=false;status.textContent='Zelfstandige app · Offline';
    return;
  }
  let installPrompt = null;
  let offlineReady = false;
  function standalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function updateStatus() {
    status.hidden = !offlineReady;
    status.textContent = navigator.onLine ? 'Offline beschikbaar' : 'Offline modus';
  }
  function renderInstall() {
    button.hidden = standalone();
    native.hidden = !installPrompt;
    instructions.textContent = installPrompt ? 'Klik op Installeren of volg de stappen voor jouw apparaat.' : 'Kies hieronder de stappen voor jouw apparaat. Je hebt geen appstore nodig.';
  }
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt=event;renderInstall(); });
  window.addEventListener('appinstalled', () => { installPrompt=null;renderInstall();if(dialog.open)dialog.close(); });
  button.addEventListener('click', () => { renderInstall();dialog.showModal(); });
  document.getElementById('install-close').addEventListener('click', () => dialog.close());
  native.addEventListener('click', async () => {
    if (!installPrompt) return;
    const prompt = installPrompt;installPrompt=null;
    try { await prompt.prompt();const choice=await prompt.userChoice;if(choice.outcome==='accepted'&&dialog.open)dialog.close(); } catch {}
    renderInstall();
  });
  window.addEventListener('online',updateStatus);window.addEventListener('offline',updateStatus);
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {offlineReady=true;updateStatus();}).catch(error=>{console.warn('Offline installeren niet beschikbaar',error);});
  }
  renderInstall();
})();
