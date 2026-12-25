let isStale = false;

/**
 * The service worker fetches a new version in the background and takes over the page, which still runs the old one.
 * `canReload` says whether the page may be reloaded right now; if not, call `reloadIfStale` when it may.
 */
export function watchForUpdates(canReload: () => boolean) {
  const workers = navigator.serviceWorker;
  if (!workers) return;
  let isControlled = !!workers.controller;
  workers.addEventListener('controllerchange', () => {
    /* on the first visit the worker only starts to look after the page: nothing is old yet */
    if (!isControlled) {
      isControlled = true;
      return;
    }
    isStale = true;
    if (canReload()) reloadIfStale();
  });
  /* a game on the home screen stays open for days and never asks by itself */
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    const registration = await workers.getRegistration().catch(() => undefined);
    await registration?.update().catch(() => undefined);
  });
}

export function reloadIfStale() {
  if (!isStale) return;
  isStale = false;
  location.reload();
}
