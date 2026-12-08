import jsQR from 'jsqr';
import { Camera, KeyRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface QrScannerModalProps {
  open: boolean;
  submitting: boolean;
  onDetected: (code: string) => void;
  onClose: () => void;
}

interface BarcodeDetectionResult {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<BarcodeDetectionResult[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export function QrScannerModal({ open, submitting, onDetected, onClose }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const detectedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    detectedRef.current = false;
    let active = true;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (active) {
          setCameraError('Kamera tidak tersedia pada peramban ini. Masukkan kode QR di layar secara manual.');
        }
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active || videoRef.current === null) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        setCameraError(null);
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        const detector =
          typeof window.BarcodeDetector === 'function'
            ? new window.BarcodeDetector({ formats: ['qr_code'] })
            : null;

        const scanFrame = async () => {
          if (!active || detectedRef.current || videoRef.current === null) {
            return;
          }
          const video = videoRef.current;
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
            if (detector !== null) {
              try {
                const results = await detector.detect(video);
                const first = results[0]?.rawValue?.trim();
                if (first && first.startsWith('PASGU-')) {
                  detectedRef.current = true;
                  onDetected(first);
                  return;
                }
              } catch {
                // Fallback ke jsQR bila BarcodeDetector melempar galat pada perangkat tertentu.
              }
            }

            const canvas = canvasRef.current;
            if (canvas !== null) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx !== null) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
                  inversionAttempts: 'dontInvert',
                });
                const value = decoded?.data.trim() ?? '';
                if (value.startsWith('PASGU-')) {
                  detectedRef.current = true;
                  onDetected(value);
                  return;
                }
              }
            }
          }
          rafId = window.requestAnimationFrame(() => {
            void scanFrame();
          });
        };

        rafId = window.requestAnimationFrame(() => {
          void scanFrame();
        });
      } catch {
        if (active) {
          setCameraError(
            'Izin kamera ditolak atau sedang dipakai aplikasi lain. Anda dapat mengetik kode QR yang tertera di layar TV ruang tunggu.',
          );
        }
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      if (stream !== null) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, onDetected]);

  if (!open) {
    return null;
  }

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim().toUpperCase();
    if (cleaned !== '') {
      onDetected(cleaned);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pindai QR Dinamis Ruang Tunggu"
    >
      <div className="pa-card max-h-[92dvh] w-full max-w-md overflow-y-auto p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--pa-border)] pb-3">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-[var(--pa-emerald)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--pa-emerald-deep)]">
                Check-In QR Ruang Tunggu
              </h2>
              <p className="text-xs text-[var(--pa-ink-muted)]">
                Arahkan kamera ke QR Code pada layar TV / meja petugas pengadilan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[3px] border border-[var(--pa-border)] p-1 text-[var(--pa-ink-muted)] hover:bg-[var(--pa-highlight)]"
            aria-label="Tutup pemindai QR"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 sm:mt-4">
          {cameraError === null ? (
            <div className="relative mx-auto overflow-hidden rounded-[4px] border-2 border-[var(--pa-emerald)] bg-black">
              <video
                ref={videoRef}
                className="aspect-video max-h-[38dvh] w-full object-cover sm:aspect-square sm:max-h-[42dvh]"
                playsInline
                muted
              />
              <div className="pointer-events-none absolute inset-4 border-2 border-[var(--pa-gold-bright)] sm:inset-6" />
              <canvas ref={canvasRef} className="hidden" />
            </div>
          ) : (
            <div className="rounded-[4px] border border-[var(--pa-gold)] bg-[#fffbeb] p-3 text-xs text-[var(--pa-ink)]">
              {cameraError}
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="mt-4 space-y-2 border-t border-[var(--pa-border)] pt-3">
            <label htmlFor="manual-qr" className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pa-ink-muted)]">
              <KeyRound className="h-3.5 w-3.5" />
              Atau masukkan kode teks di bawah QR layar TV
            </label>
            <div className="flex gap-2">
              <input
                id="manual-qr"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="PASGU-..."
                className="pa-input font-mono text-sm uppercase"
                autoComplete="off"
              />
              <button
                type="submit"
                disabled={submitting || manualCode.trim() === ''}
                className="pa-btn-primary shrink-0 px-4 py-2 text-sm"
              >
                {submitting ? 'Memproses...' : 'Kirim'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
