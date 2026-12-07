import { Monitor, Scale, Shield, Users } from 'lucide-react';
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

  // Mode Kiosk TV FIDS murni untuk /display
  if (route === '/display') {
    return (
      <div className="flex min-h-screen flex-col bg-[#041c13] text-white">
        <Suspense
          fallback={
            <div className="mx-auto max-w-4xl px-4 py-12 text-center text-base text-[#b9d9ca]">
              Memuat papan ruang tunggu TV...
            </div>
          }
        >
          <DisplayBoard onExitKiosk={() => navigate('/')} />
        </Suspense>
      </div>
    );
  }

  // Mode Mobile App Flagship khusus Portal Pihak (/) — terasa seperti aplikasi check-in native
  if (route === '/') {
    return (
      <div className="min-h-screen bg-[var(--pa-stone)] text-[var(--pa-ink)]">
        <LitigantPortal
          onNavigateDisplay={() => navigate('/display')}
          onNavigateStaff={() => navigate('/petugas')}
          onOpenLegal={() => setLegalOpen(true)}
        />
        <LegalModal open={legalOpen} onClose={() => setLegalOpen(false)} />
      </div>
    );
  }

  // Mode Dasbor Operasional Lebar khusus Petugas & Eviden ZI (/petugas)
  return (
    <div className="flex min-h-screen flex-col bg-[var(--pa-canvas)] text-[var(--pa-ink)]">
      <header className="no-print border-b-2 border-[var(--pa-gold-bright)] bg-[var(--pa-emerald-deep)] text-white">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex min-h-[44px] items-center gap-2.5 text-left"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--pa-gold-bright)] bg-[#041c13]">
              <Scale className="h-5 w-5 text-[var(--pa-gold-bright)]" />
            </span>
            <div>
              <p className="font-institutional text-sm font-bold leading-tight sm:text-base">
                ADIL — Pengadilan Agama Sanggau
              </p>
              <p className="text-[11px] text-[#cde3d8]">
                Panel Kendali Sidang &amp; Eviden Zona Integritas
              </p>
            </div>
          </button>

          <nav className="flex items-center gap-1 text-xs" aria-label="Navigasi utama">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-[8px] px-2.5 py-1.5 font-medium text-white/90 transition-colors hover:bg-white/10"
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              Pihak
            </button>
            <button
              type="button"
              onClick={() => navigate('/display')}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-[8px] px-2.5 py-1.5 font-medium text-white/90 transition-colors hover:bg-white/10"
            >
              <Monitor className="h-3.5 w-3.5 shrink-0" />
              Layar TV
            </button>
            <button
              type="button"
              onClick={() => navigate('/petugas')}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[#041c13] px-2.5 py-1.5 font-semibold text-[var(--pa-gold-bright)]"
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
