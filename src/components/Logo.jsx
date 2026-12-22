import React, { useId } from 'react';

// Marca OpenStage: la "O" es una perilla con su indicador y la "S" una onda de señal.
export function LogoMarca({ size = 40, fondo = true }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="OpenStage">
      <defs>
        <linearGradient id={`${id}-trazo`} x1="80" y1="150" x2="440" y2="370" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#22D3EE" />
          <stop offset="0.55" stopColor="#38BDF8" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id={`${id}-fondo`} x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#121A2C" />
          <stop offset="1" stopColor="#05070D" />
        </linearGradient>
        <linearGradient id={`${id}-borde`} x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#22D3EE" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#1E293B" stopOpacity="0.4" />
          <stop offset="1" stopColor="#8B5CF6" stopOpacity="0.55" />
        </linearGradient>
        <filter id={`${id}-brillo`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>

      {fondo && (
        <>
          <rect x="16" y="16" width="480" height="480" rx="112" fill={`url(#${id}-fondo)`} />
          <rect x="17.5" y="17.5" width="477" height="477" rx="110.5" fill="none" stroke={`url(#${id}-borde)`} strokeWidth="3" />
        </>
      )}

      <g fill="none" stroke={`url(#${id}-trazo)`} strokeWidth="34" strokeLinecap="round" opacity="0.55" filter={`url(#${id}-brillo)`}>
        <path d="M 103.5 287.5 A 92 92 0 1 1 158.5 342.5" />
        <path d="M 415.2 194.3 A 46 46 0 1 0 372 256 A 46 46 0 1 1 328.8 317.7" />
      </g>

      <g fill="none" stroke={`url(#${id}-trazo)`} strokeWidth="34" strokeLinecap="round">
        <path d="M 103.5 287.5 A 92 92 0 1 1 158.5 342.5" />
        <path d="M 415.2 194.3 A 46 46 0 1 0 372 256 A 46 46 0 1 1 328.8 317.7" />
      </g>
      <circle cx="222" cy="224" r="15" fill="#E0F7FF" />
    </svg>
  );
}

export default LogoMarca;
