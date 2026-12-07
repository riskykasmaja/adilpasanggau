import type { GpsReading } from '../types/queue';

/**
 * Mengambil posisi GPS presisi tinggi sekali pakai dari browser/PWA dengan batas waktu aman.
 */
export function requestCurrentPosition(): Promise<GpsReading> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Perangkat atau peramban Anda tidak mendukung layanan GPS.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy_m: Math.round(pos.coords.accuracy),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              'Izin akses lokasi ditolak. Aktifkan izin GPS pada peramban agar antrean dapat diproses.',
            ),
          );
          return;
        }
        if (err.code === err.TIMEOUT) {
          reject(
            new Error(
              'Sinyal GPS membutuhkan waktu terlalu lama. Pastikan GPS aktif dan coba kembali di area terbuka.',
            ),
          );
          return;
        }
        reject(new Error('Gagal membaca koordinat GPS perangkat saat ini.'));
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 5000,
      },
    );
  });
}

/**
 * Memformat jarak dalam meter menjadi satuan ramah baca Bahasa Indonesia.
 */
export function formatDistanceId(meters: number): string {
  if (meters < 1000) {
    return `${meters} meter`;
  }
  return `${(meters / 1000).toFixed(2).replace('.', ',')} km`;
}

/**
 * Mendeteksi apakah aplikasi dibuka sebagai PWA terpasang (standalone di layar utama Android/iOS).
 */
export function isPwaStandalone(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
  );
}
