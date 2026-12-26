import { useEffect, useState } from "react";
import { Download, Smartphone, WifiOff, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, install };
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={compact ? "btn-ghost px-3! py-2!" : "btn-ghost"}
        title="Pasang sebagai aplikasi di HP / komputer"
      >
        <Download size={17} />
        <span className={compact ? "hidden sm:inline" : ""}>Pasang App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={compact ? "btn-ghost px-3! py-2!" : "btn-ghost"}
          title="Pasang di iPhone / iPad"
        >
          <Smartphone size={17} />
          <span className={compact ? "hidden sm:inline" : ""}>Pasang iOS</span>
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowIOSGuide(false)}>
            <div className="card w-full max-w-sm bg-white!" onClick={(e) => e.stopPropagation()}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold">Pasang di iPhone / iPad</h3>
                <button type="button" className="rounded-lg p-1 hover:bg-slate-100" aria-label="Tutup" onClick={() => setShowIOSGuide(false)}>
                  <X size={18} />
                </button>
              </div>
              <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-600">
                <li>Ketuk tombol <strong>Bagikan (Share)</strong> di toolbar Safari.</li>
                <li>Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.</li>
                <li>Ketuk <strong>Tambah</strong> agar QA Unictive tampil seperti aplikasi mobile.</li>
              </ol>
              <button type="button" className="btn mt-4 w-full" onClick={() => setShowIOSGuide(false)}>
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber px-3.5 py-2 text-xs font-semibold text-ink shadow-lg print:hidden"
    >
      <WifiOff size={15} />
      Mode Offline — draft tetap tersimpan lokal di perangkat.
    </div>
  );
}
