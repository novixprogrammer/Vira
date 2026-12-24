import { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;

export function UpdateToast() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [reloading, setReloading] = useState(false);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let registration: ServiceWorkerRegistration | undefined;
    let intervalId: number | undefined;
    let unmounted = false;

    const triggerUpdatePrompt = (worker: ServiceWorker | null) => {
      if (!worker || unmounted) return;
      setWaitingWorker(worker);
      setDismissed(false);
    };

    const watchInstallingWorker = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          triggerUpdatePrompt(worker);
        }
      });
    };

    const handleControllerChange = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    const checkForUpdates = () => {
      registration?.update().catch(() => undefined);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates();
      }
    };

    const registerSW = async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });
        if (unmounted) return;
        registration = reg;

        // A new SW is already waiting to activate
        if (reg.waiting && navigator.serviceWorker.controller) {
          triggerUpdatePrompt(reg.waiting);
        }

        // Watch any SW currently installing
        if (reg.installing) {
          watchInstallingWorker(reg.installing);
        }

        reg.addEventListener('updatefound', () => {
          watchInstallingWorker(reg.installing);
        });

        // Check periodically and whenever the user returns or reconnects
        intervalId = window.setInterval(checkForUpdates, UPDATE_CHECK_INTERVAL_MS);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('online', checkForUpdates);
      } catch (err) {
        console.warn('Service Worker registration failed:', err);
      }
    };

    if (document.readyState === 'complete') {
      registerSW();
    } else {
      window.addEventListener('load', registerSW, { once: true });
    }

    return () => {
      unmounted = true;
      if (intervalId) window.clearInterval(intervalId);
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', checkForUpdates);
      window.removeEventListener('load', registerSW);
    };
  }, []);

  const handleApplyUpdate = () => {
    setReloading(true);
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      // Fallback reload if controllerchange doesn't fire shortly
      window.setTimeout(() => {
        if (!reloadingRef.current) {
          reloadingRef.current = true;
          window.location.reload();
        }
      }, 1500);
      return;
    }
    window.location.reload();
  };

  if (!waitingWorker || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-3 right-3 bottom-[84px] sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-50 animate-sheet-up"
    >
      <div className="flex items-center gap-2 p-2 pl-2.5 rounded-2xl bg-[#151B2B]/98 backdrop-blur-md border border-[#FFD600]/45 shadow-2xl">
        <button
          type="button"
          onClick={handleApplyUpdate}
          disabled={reloading}
          className="flex-1 min-w-0 min-h-[44px] flex items-center gap-3 text-left cursor-pointer disabled:opacity-80"
        >
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-[#0B0F19]"
            style={{
              background: 'linear-gradient(135deg, #FF2E7E 0%, #FF7A2F 55%, #FFD600 100%)',
            }}
          >
            <RefreshCw className={`w-4 h-4 stroke-[2.6] ${reloading ? 'animate-spin' : ''}`} />
          </span>
          <span className="text-xs sm:text-[13px] font-semibold text-white leading-snug">
            {reloading
              ? 'Обновляем Vira…'
              : 'Доступно обновление — нажмите, чтобы перезагрузить'}
          </span>
        </button>

        {!reloading && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Скрыть уведомление об обновлении"
            className="w-9 h-9 rounded-xl hover:bg-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
