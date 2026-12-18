/**
 * Paket ikon arsitektural khusus ADIL PA Sanggau.
 * Dibangun di atas grid 24x24 dengan ketebalan garis seragam 1.5px dan ujung tajam
 * agar selaras dengan geometri logo ADIL tanpa mengandalkan ikon generik.
 */
import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function IconArrowRight(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <path d="M4 12H19" />
      <path d="M13.5 6.5L19.5 12L13.5 17.5" />
    </svg>
  );
}

export function IconLocate(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 2.5V5.5M12 18.5V21.5M2.5 12H5.5M18.5 12H21.5" />
      <rect x="10.75" y="10.75" width="2.5" height="2.5" transform="rotate(45 12 12)" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconQrFrame(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <path d="M3.5 8V3.5H8M16 3.5H20.5V8M20.5 16V20.5H16M8 20.5H3.5V16" />
      <rect x="7.5" y="7.5" width="3.5" height="3.5" />
      <rect x="13" y="7.5" width="3.5" height="3.5" />
      <rect x="7.5" y="13" width="3.5" height="3.5" />
      <path d="M13 13H16.5V16.5" />
    </svg>
  );
}

export function IconStaffVerify(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <circle cx="9.5" cy="7.5" r="3.25" />
      <path d="M3.5 19.5V17.5C3.5 14.8 5.8 13.5 9.5 13.5C11.4 13.5 12.9 13.9 14 14.7" />
      <path d="M14.5 17.2L16.8 19.5L21 14.5" />
    </svg>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <path d="M4.5 12.5L9.5 17.5L19.5 6.5" />
    </svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" aria-hidden="true" {...props}>
      <path d="M6 6L18 18M18 6L6 18" />
    </svg>
  );
}

export function IconRefresh(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <path d="M19.5 12A7.5 7.5 0 1 1 17.3 6.7" />
      <path d="M19.5 4.5V8.5H15.5" />
    </svg>
  );
}

export function IconExit(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <path d="M13 4H5V20H13" />
      <path d="M10 12H20M16.5 8.5L20 12L16.5 15.5" />
    </svg>
  );
}

export function IconAlert(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <path d="M12 3.5L21 19.5H3L12 3.5Z" />
      <path d="M12 9.5V13.8" />
      <rect x="11.25" y="16" width="1.5" height="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconPin(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <path d="M12 21L17.5 13.8A6.5 6.5 0 1 0 6.5 13.8L12 21Z" />
      <rect x="10.75" y="8.75" width="2.5" height="2.5" transform="rotate(45 12 10)" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconStar({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="miter"
      aria-hidden="true"
      {...props}
    >
      <path d="M12 3L14.7 8.7L21 9.5L16.4 13.9L17.6 20.2L12 17.1L6.4 20.2L7.6 13.9L3 9.5L9.3 8.7L12 3Z" />
    </svg>
  );
}

export function IconWhatsApp(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <path d="M4 19.5L5.4 15.2A7.8 7.8 0 1 1 8.8 18.6L4 19.5Z" />
      <path d="M9.6 9.2C9.4 10.6 10.7 13.1 12.7 14.1C13.5 14.5 14.3 14.5 14.8 14.1L15.4 13.3L13.9 12.2L13.2 12.8C12.4 12.4 11.4 11.4 11 10.6L11.6 9.9L10.5 8.4L9.6 9.2Z" />
    </svg>
  );
}

export function IconShieldCheck(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...props}>
      <path d="M12 3L19.5 6V11.8C19.5 16.4 16.2 19.8 12 21C7.8 19.8 4.5 16.4 4.5 11.8V6L12 3Z" />
      <path d="M8.8 12.2L11 14.4L15.5 9.6" />
    </svg>
  );
}
