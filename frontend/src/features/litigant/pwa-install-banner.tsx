import { Download, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isPwaStandalone } from '../../lib/gps';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function detectIosSafari(): boolean {
  const ua = window.navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) && /Safari/i.test(ua) && !/CriOS|FxiOS/i.test(ua);
}

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [standalone] = useState<boolean>(() => isPwaStandalone());
  const [isIos] = useState<boolean>(() => detectIosSafari());

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
    };
  }, []);

  if (standalone || dismissed || (deferredPrompt === null && !isIos)) {
    return null;
  }

  const handleInstall = async () => {
    if (deferredPrompt === null) {
      return;
    }
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  return (
    <div className="mb-4 flex items-start justify-between gap-3 rounded-[4px] border border-[var(--pa-gold)] bg-[#fffbeb] px-4 py-3 text-sm text-[var(--pa-ink)]">
      <div className="flex items-start gap-2.5">
        <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-[var(--pa-gold-text)]" />
        <div>
          <p className="font-semibold text-[var(--pa-emerald-deep)]">
            Pasang sebagai Aplikasi di Layar Utama HP
          </p>
          {deferredPrompt !== null ? (
            <p className="mt-0.5 text-xs text-[var(--pa-ink-muted)]">
              Akses lebih cepat saat menuju pengadilan dan pantau pergeseran nomor antrean seperti
              aplikasi Android.
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-[var(--pa-ink-muted)]">
              Di iPhone Safari: ketuk ikon <strong>Bagikan (Share)</strong> lalu pilih{' '}
              <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
            </p>
          )}
          {deferredPrompt !== null && (
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="pa-btn-primary mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Pasang Aplikasi Sekarang
            </button>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="rounded-[3px] p-1 text-[var(--pa-ink-muted)] hover:bg-black/5"
        aria-label="Tutup banner pasang aplikasi"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
