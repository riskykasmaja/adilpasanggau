import { lazy, Suspense, useEffect, useState } from 'react';
import { LegalModal } from './features/legal/legal-modal';
import { LitigantPortal } from './features/litigant/litigant-portal';

const DisplayBoard = lazy(() =>
  import('./features/display/display-board').then((m) => ({ default: m.DisplayBoard })),
);
const StaffDashboard = lazy(() =>
  import('./features/staff/staff-dashboard').then((m) => ({ default: m.StaffDashboard })),
);

type RoutePath = '/' | '/display' | '/petugas';

function resolvePath(): RoutePath {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/display') {
    return '/display';
  }
  if (path === '/petugas') {
    return '/petugas';
  }
  return '/';
}

export function App() {
  const [route, setRoute] = useState<RoutePath>(() => resolvePath());
  const [legalOpen, setLegalOpen] = useState(false);

  useEffect(() => {
    const onPop = () => setRoute(resolvePath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (next: RoutePath) => {
    if (next === route) {
      return;
    }
    window.history.pushState({}, '', next);
    setRoute(next);
  };

  // Mode Kiosk TV QR 100% murni untuk /display
  if (route === '/display') {
    return (
      <div className="h-[100dvh] overflow-hidden bg-[#0b120f] text-[#faf9f6]">
        <Suspense
          fallback={
            <div className="mx-auto max-w-4xl px-4 py-12 text-center text-base text-[#9ca3af]">
              Memuat layar QR ruang tunggu...
            </div>
          }
        >
          <DisplayBoard />
        </Suspense>
      </div>
    );
  }

  // Mode Mobile App Terkunci khusus Portal Pihak (/) — non-scroll & 100% terpisah dari jalur Petugas/TV
  if (route === '/') {
    return (
      <div className="h-[100dvh] w-full overflow-hidden overscroll-none bg-[#0b120f] text-[#0e1a15]">
        <LitigantPortal onOpenLegal={() => setLegalOpen(true)} />
        <LegalModal open={legalOpen} onClose={() => setLegalOpen(false)} />
      </div>
    );
  }

  // Mode Dasbor Operasional Lebar khusus Petugas & Admin (/petugas) bergaya editorial bersih
  return (
    <div className="flex min-h-screen flex-col bg-[#fafafa] text-[#0e1a15]">
      <header className="no-print border-b border-[#e2e4e3] bg-white">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex min-h-[52px] items-center gap-2.5 py-2 text-left"
          >
            <img
              src="/brand/adil-mark-light.svg"
              alt="Logo ADIL"
              className="h-8 w-8 shrink-0"
            />
            <span className="font-brand text-[15px] font-semibold tracking-[-0.01em] text-[#0e1a15]">
              ADIL
            </span>
            <span className="text-[#c5cbc8]" aria-hidden="true">
              /
            </span>
            <span className="text-xs font-medium text-[#5f6662] sm:text-[13px]">
              Pengadilan Agama Sanggau
            </span>
          </button>

          <nav className="flex items-center gap-5 text-[12.5px]" aria-label="Navigasi utama">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-[52px] border-b-2 border-transparent py-2 font-medium text-[#676b69] transition-colors hover:text-[#0e1a15]"
            >
              Portal Pihak
            </button>
            <button
              type="button"
              onClick={() => navigate('/display')}
              className="min-h-[52px] border-b-2 border-transparent py-2 font-medium text-[#676b69] transition-colors hover:text-[#0e1a15]"
            >
              Layar QR
            </button>
            <button
              type="button"
              onClick={() => navigate('/petugas')}
              className="min-h-[52px] border-b-2 border-[#0e1a15] py-2 font-semibold text-[#0e1a15]"
            >
              Panel Petugas
            </button>
          </nav>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        <Suspense
          fallback={
            <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-[var(--pa-ink-muted)]">
              Memuat panel petugas sidang...
            </div>
          }
        >
          <StaffDashboard />
        </Suspense>
      </main>

      <footer className="no-print border-t border-[var(--pa-border)] bg-white px-4 py-2 text-xs text-[var(--pa-ink-muted)]">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2">
          <p className="py-1">
            &copy; 2026 Pengadilan Agama Sanggau (Mahkamah Agung RI) • Ahmad Mufid Bisri &amp; Tim
            Inovasi PA Sanggau
          </p>
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="inline-flex min-h-[44px] items-center font-semibold text-[var(--pa-emerald)] underline-offset-2 hover:underline"
          >
            Hak Cipta (DJKI) &amp; Privasi UU PDP
          </button>
        </div>
      </footer>

      <LegalModal open={legalOpen} onClose={() => setLegalOpen(false)} />
    </div>
  );
}
