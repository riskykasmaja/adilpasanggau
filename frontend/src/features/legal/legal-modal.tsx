import { ShieldCheck, X } from 'lucide-react';

interface LegalModalProps {
  open: boolean;
  onClose: () => void;
}

export function LegalModal({ open, onClose }: LegalModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Informasi Hak Cipta dan Pelindungan Data Pribadi"
    >
      <div className="pa-card max-h-[88vh] w-full max-w-2xl overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--pa-border)] pb-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--pa-emerald)]" />
            <div>
              <h2 className="text-lg font-bold text-[var(--pa-emerald-deep)]">
                Hak Cipta, Privasi UU PDP, &amp; Keamanan
              </h2>
              <p className="text-xs text-[var(--pa-ink-muted)]">
                Pengadilan Agama Sanggau — Mahkamah Agung Republik Indonesia
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[3px] border border-[var(--pa-border)] p-1.5 text-[var(--pa-ink-muted)] hover:bg-[var(--pa-highlight)]"
            aria-label="Tutup jendela hukum"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm leading-relaxed text-[var(--pa-ink)]">
          <section>
            <h3 className="font-bold text-[var(--pa-emerald-deep)]">
              1. Hak Cipta &amp; Pencatatan DJKI
            </h3>
              <p className="mt-1">
              <strong>ADIL (Antrean Dinamis &amp; Integrasi Lokasi)</strong> — Hak Cipta &copy;
              2026 Pengadilan Agama Sanggau (Mahkamah Agung Republik Indonesia). Pencipta (Hak
              Moral): Nisrina Hasna&apos; Husnia &amp; Tim Inovasi Pengadilan Agama Sanggau. Dilindungi
              Undang-Undang Nomor 28 Tahun 2014 tentang Hak Cipta (Program Komputer) dan terbuka
              bebas biaya untuk replikasi satuan kerja lingkungan Mahkamah Agung RI.
            </p>
          </section>

          <section>
            <h3 className="font-bold text-[var(--pa-emerald-deep)]">
              2. Pelindungan Data Pribadi (UU No. 27 Tahun 2022) &amp; SK KMA 2-144/2022
            </h3>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>
                <strong>Isolasi SIPP 100% Read-Only:</strong> Pencocokan Nama dan NIK berjalan
                sepenuhnya di server terhadap jadwal sidang hari berjalan tanpa pernah mengubah
                basis data SIPP maupun mengekspos daftar pihak ke publik.
              </li>
              <li>
                <strong>Tanpa Penyimpanan NIK Polos:</strong> NIK hanya disimpan sebagai sidik
                kriptografi (HMAC-SHA256) dan 4 digit akhir tersamar.
              </li>
              <li>
                <strong>Penghapusan Otomatis GPS Harian:</strong> Koordinat GPS hanya digunakan
                untuk memantau kedatangan sidang hari itu, tidak pernah dibagikan kepada pihak
                lain, dan dihapus otomatis setelah hari sidang berakhir.
              </li>
              <li>
                <strong>Statistik Eviden Zona Integritas:</strong> Sistem hanya menyimpan angka
                agregat anonim (jumlah pengguna, metode validasi, rata-rata jarak dan waktu tunggu)
                untuk transparansi pelayanan publik dan eviden WBK/WBBM.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-[var(--pa-emerald-deep)]">
              3. Lisensi Pustaka Sumber Terbuka
            </h3>
            <p className="mt-1 text-xs text-[var(--pa-ink-muted)]">
              Seluruh komponen pihak ketiga menggunakan lisensi permisif (MIT, BSD-2-Clause, ISC,
              Apache-2.0): React, TypeScript, Vite, Tailwind CSS, Lucide Icons, Leaflet,
              OpenStreetMap, qrcode, dan jsQR sebagaimana tercatat di{' '}
              <code>THIRD_PARTY_NOTICES.md</code>.
            </p>
          </section>
        </div>

        <div className="mt-6 flex justify-end border-t border-[var(--pa-border)] pt-4">
          <button type="button" onClick={onClose} className="pa-btn-primary px-4 py-2 text-sm">
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
