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

  // Mode Dasbor Operasional (/petugas) dengan kanvas terang ArgoLogics #f2f4f3
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-[#f2f4f3] text-[#0e1a15]">
        <main className="flex flex-1 flex-col">
          <Suspense
            fallback={
              <div className="mx-auto max-w-4xl px-5 py-12 text-center text-sm text-[#676b69]">
                Memuat panel petugas sidang...
              </div>
            }
          >
            <StaffDashboard />
          </Suspense>
        </main>

        <footer className="no-print px-5 pb-4 pt-2 text-[11px] text-[#676b69] sm:px-8">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 border-t border-[#e2e8e5] pt-3">
            <p>
              &copy; 2026 Pengadilan Agama Sanggau (Mahkamah Agung RI) &middot; Risky Kasmaja
              &amp; Tim Inovasi PA Sanggau
            </p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="font-medium text-[#454a48] hover:text-[#0b4f35]"
              >
                Portal Pihak
              </button>
              <button
                type="button"
                onClick={() => navigate('/display')}
                className="font-medium text-[#454a48] hover:text-[#0b4f35]"
              >
                Layar QR
              </button>
              <button
                type="button"
                onClick={() => setLegalOpen(true)}
                className="font-medium text-[#454a48] underline underline-offset-4 hover:text-[#0b4f35]"
              >
                Hak Cipta &amp; Privasi UU PDP
              </button>
            </div>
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
