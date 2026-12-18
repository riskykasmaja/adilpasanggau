import jsQR from 'jsqr';
import { useEffect, useRef, useState } from 'react';
import { IconAlert, IconClose, IconQrFrame } from '../../components/adil-icons';
import { useDialogA11y } from '../../lib/use-dialog-a11y';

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
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const detectedRef = useRef(false);

  useDialogA11y(open, onClose, dialogRef);

  useEffect(() => {
    if (!open) {
      return;
    }

    detectedRef.current = false;
    let active = true;
    let stream: MediaStream | null = null;
    let scanTimer = 0;

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (active) {
          setCameraError(
            'Kamera tidak tersedia pada peramban ini. Gunakan tombol ACC Petugas atau minta kode verifikasi dari petugas sidang.',
          );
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
              // Downscale agar decode jsQR ringan di perangkat mobile (~6-7 fps).
              const scale = Math.min(1, 640 / video.videoWidth);
              canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
              canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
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
          scanTimer = window.setTimeout(() => {
            void scanFrame();
          }, 150);
        };

        scanTimer = window.setTimeout(() => {
          void scanFrame();
        }, 150);
      } catch {
        if (active) {
          setCameraError(
            'Izin kamera ditolak atau sedang dipakai aplikasi lain. Gunakan tombol ACC Petugas di kartu antrean atau masukkan kode dari petugas.',
          );
        }
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (scanTimer !== 0) {
        window.clearTimeout(scanTimer);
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
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pindai QR Dinamis Ruang Tunggu"
    >
      <button
        type="button"
        aria-label="Tutup pemindai QR"
        onClick={onClose}
        className="fixed inset-0 bg-[#070d0a]/70"
      />
      <div
        ref={dialogRef}
        className="relative z-10 max-h-[92dvh] w-full max-w-md overflow-y-auto border-t-2 border-[#c9a252] bg-white p-4 shadow-[0_-20px_50px_-14px_rgba(0,0,0,0.45)] sm:rounded-[3px] sm:border sm:p-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#eceeed] pb-3">
          <div className="flex items-center gap-2.5">
            <IconQrFrame className="h-5 w-5 shrink-0 text-[#0e1a15]" />
            <div>
              <h2 className="font-brand text-base font-medium text-[#0e1a15]">
                Check-In QR Ruang Tunggu
              </h2>
              <p className="text-xs text-[#595e5c]">
                Arahkan kamera ke QR Code pada layar TV ruang tunggu pengadilan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[2px] text-[#595e5c] transition-colors hover:bg-[#f2f3f2] hover:text-[#0e1a15]"
            aria-label="Tutup pemindai QR"
          >
            <IconClose className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 sm:mt-4">
          {cameraError === null ? (
            <div className="relative mx-auto overflow-hidden rounded-[2px] border border-[#0e1a15] bg-black">
              <video
                ref={videoRef}
                className="aspect-video max-h-[38dvh] w-full object-cover sm:aspect-square sm:max-h-[42dvh]"
                playsInline
                muted
              />
              <div className="pointer-events-none absolute inset-4 border-2 border-[#c9a252] sm:inset-6" />
              <canvas ref={canvasRef} className="hidden" />
            </div>
          ) : (
            <div
              role="alert"
              className="flex items-start gap-2.5 border-l-2 border-[#a67c32] bg-[#fffbeb] p-3 text-xs text-[#0e1a15]"
            >
              <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#866224]" />
              <p>{cameraError}</p>
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="mt-4 space-y-2 border-t border-[#eceeed] pt-3">
            <label htmlFor="manual-qr" className="block text-xs font-medium text-[#2d3330]">
              Atau masukkan kode verifikasi dari petugas sidang (bila kamera terkendala)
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
