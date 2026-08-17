/** Évite les doubles enregistrements (React StrictMode en dev). */
let registerPromise = null;

/**
 * Enregistre le service worker push/PWA.
 * En dev local (localhost) l'enregistrement est ignoré (HMR + StrictMode).
 * En dev derrière reverse-proxy HTTPS (VITE_DEV_PUBLIC_ORIGIN), le SW est actif
 * pour que Web Push et les notifications système mobile fonctionnent.
 */
export function registerAppServiceWorker() {
  const publicOrigin = import.meta.env.VITE_DEV_PUBLIC_ORIGIN?.trim();
  const forceSw =
    import.meta.env.VITE_ENABLE_SERVICE_WORKER === "true" || Boolean(publicOrigin);
  if (import.meta.env.DEV && !forceSw) return null;
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  if (registerPromise) return registerPromise;

  registerPromise = navigator.serviceWorker
    .register("/sw.js", { scope: "/" })
    .catch((err) => {
      registerPromise = null;
      if (err?.name === "AbortError") return null;
      console.warn("[SW] Échec enregistrement:", err);
      return null;
    });

  return registerPromise;
}
