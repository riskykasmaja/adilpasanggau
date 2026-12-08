import { Monitor, Shield, Users } from 'lucide-react';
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

  // Mode Dasbor Operasional Lebar khusus Petugas & Admin (/petugas) dengan palet ADIL selaras
  return (
    <div className="flex min-h-screen flex-col bg-[#fafafa] text-[#0e1a15]">
      <header className="no-print border-b border-[#c9a252] bg-[#0b120f] text-[#faf9f6]">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex min-h-[44px] items-center gap-3 text-left"
          >
            <img
              src="/brand/adil-mark-dark-bg.svg"
              alt="Logo ADIL"
              className="h-9 w-9 shrink-0"
            />
            <div className="border-l border-[#c9a252]/70 pl-3">
              <p className="font-brand text-sm font-semibold leading-tight tracking-[0.04em] sm:text-base">
                ADIL — Pengadilan Agama Sanggau
              </p>
              <p className="text-[11px] text-[#b8bfbc]">
                Panel Kendali Sidang &amp; Eviden Zona Integritas
              </p>
            </div>
          </button>

          <nav className="flex items-center gap-1 text-xs" aria-label="Navigasi utama">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2.5 py-1.5 font-medium text-[#d4d8d6] transition-colors hover:bg-white/10 hover:text-white"
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              Pihak
            </button>
            <button
              type="button"
              onClick={() => navigate('/display')}
              className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2.5 py-1.5 font-medium text-[#d4d8d6] transition-colors hover:bg-white/10 hover:text-white"
            >
              <Monitor className="h-3.5 w-3.5 shrink-0" />
              TV QR
            </button>
            <button
              type="button"
              onClick={() => navigate('/petugas')}
              className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#c9a252]/60 bg-[#0e1a15] px-2.5 py-1.5 font-semibold text-[#c9a252]"
            >
              <Shield className="h-3.5 w-3.5 shrink-0" />
              Petugas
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
