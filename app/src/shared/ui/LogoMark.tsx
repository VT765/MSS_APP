/** The M mark, drawn inline so it follows the theme colour (navy in light, light blue in dark) */
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="80 110 354 294" className={className} role="img" aria-label="Maruti Sales & Service logo">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="104">
        <line x1="138" y1="168" x2="256" y2="252" />
        <line x1="376" y1="168" x2="376" y2="346" />
      </g>
      <circle cx="138" cy="346" r="52" fill="currentColor" />
    </svg>
  );
}
