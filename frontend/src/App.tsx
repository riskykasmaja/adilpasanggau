import { MotionConfig } from 'motion/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { LitigantPortal } from './features/litigant/litigant-portal';

const DisplayBoard = lazy(() =>
  import('./features/display/display-board').then((m) => ({ default: m.DisplayBoard })),
);
const StaffDashboard = lazy(() =>
  import('./features/staff/staff-dashboard').then((m) => ({ default: m.StaffDashboard })),
);
const LegalModal = lazy(() =>
  import('./features/legal/legal-modal').then((m) => ({ default: m.LegalModal })),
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
      <MotionConfig reducedMotion="user">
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
      </MotionConfig>
    );
  }

  // Mode Mobile App Terkunci khusus Portal Pihak (/) — non-scroll & 100% terpisah dari jalur Petugas/TV
  if (route === '/') {
    return (
      <MotionConfig reducedMotion="user">
        <div className="h-[100dvh] w-full overflow-hidden overscroll-none bg-[#0b120f] text-[#0e1a15]">
          <LitigantPortal onOpenLegal={() => setLegalOpen(true)} />
          {legalOpen && (
            <Suspense fallback={null}>
              <LegalModal open={legalOpen} onClose={() => setLegalOpen(false)} />
            </Suspense>
          )}
        </div>
      </MotionConfig>
    );
  }

  // Mode Dasbor Operasional (/petugas) dengan kanvas Obsidian #0b120f & header editorial identik /display
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-[#0b120f] text-[#faf9f6]">
        <header className="no-print shrink-0 px-5 pt-4 sm:px-8 sm:pt-6">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-3 sm:pb-4">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex items-center gap-3 text-left"
            >
              <img
                src="/brand/adil-mark-banana.png"
                alt="Logo ADIL"
                width={44}
                height={44}
                className="h-10 w-10 shrink-0 object-contain sm:h-11 sm:w-11"
              />
              <span
                className="h-7 w-px shrink-0 bg-gradient-to-b from-[#c9a252] via-[#c9a252]/45 to-transparent"
                aria-hidden="true"
              />
              <div>
                <p className="text-[9.5px] font-semibold uppercase leading-none tracking-[0.24em] text-[#c9a252]">
                  Pengadilan Agama Sanggau
                </p>
                <p className="font-brand mt-1 text-lg font-semibold leading-none tracking-[0.02em] text-[#faf9f6] sm:text-xl">
                  ADIL &middot; Panel Petugas
                </p>
              </div>
            </button>

            <nav className="flex items-center gap-5 text-xs sm:text-[13px]" aria-label="Navigasi utama">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="border-b-2 border-transparent pb-1.5 font-medium text-[#9aa39e] transition-colors hover:text-[#faf9f6]"
              >
                Portal Pihak
              </button>
              <button
                type="button"
                onClick={() => navigate('/display')}
                className="border-b-2 border-transparent pb-1.5 font-medium text-[#9aa39e] transition-colors hover:text-[#faf9f6]"
              >
                Layar QR
              </button>
              <button
                type="button"
                onClick={() => navigate('/petugas')}
                aria-current="page"
                className="border-b-2 border-[#c9a252] pb-1.5 font-semibold text-[#faf9f6]"
              >
                Panel Petugas
              </button>
            </nav>
          </div>
        </header>

        <main className="flex flex-1 flex-col">
          <Suspense
            fallback={
              <div className="mx-auto max-w-4xl px-5 py-12 text-center text-sm text-[#9aa39e]">
                Memuat panel petugas sidang...
              </div>
            }
          >
            <StaffDashboard />
          </Suspense>
        </main>

        <footer className="no-print px-5 pb-4 pt-2 text-[11px] text-[#8d9490] sm:px-8">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
            <p>
              &copy; 2026 Pengadilan Agama Sanggau (Mahkamah Agung RI) &middot; Risky Kasmaja
              &amp; Tim Inovasi PA Sanggau
            </p>
            <button
              type="button"
              onClick={() => setLegalOpen(true)}
              className="inline-flex min-h-[44px] items-center font-medium text-[#d6dbd8] underline underline-offset-4 transition-colors hover:text-white"
            >
              Hak Cipta (DJKI) &amp; Privasi UU PDP
            </button>
          </div>
        </footer>

        {legalOpen && (
          <Suspense fallback={null}>
            <LegalModal open={legalOpen} onClose={() => setLegalOpen(false)} />
          </Suspense>
        )}
      </div>
    </MotionConfig>
  );
}
