/**
 * Pemuatan kondisional font IBM Plex Mono agar tidak menahan FCP/LCP pada layar welcome `/`.
 * Aman terhadap CSP karena tidak memakai inline event handler.
 */
export function ensureMonoFont(): void {
  const id = 'adil-mono-font';
  if (document.getElementById(id) !== null) {
    return;
  }
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&display=swap';
  document.head.appendChild(link);
}
