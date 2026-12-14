import type { BuildingType } from '../game/types';

interface Props {
  type: BuildingType | 'road' | 'select' | 'eraser' | 'build';
  size?: number;
}

const ART_IMAGES: Partial<Record<Props['type'], string>> = {
  wheat_field: './art/wheat_field.png',
  mill: './art/mill.png',
  bakery: './art/bakery.png',
  cottage: './art/cottage.png',
  warehouse: './art/warehouse.png',
};

export function BuildingIcon({ type, size = 44 }: Props) {
  const imgSrc = ART_IMAGES[type];
  if (imgSrc) {
    return (
      <img
        src={imgSrc}
        alt={type}
        width={size}
        height={size}
        style={{ objectFit: 'contain', display: 'block', pointerEvents: 'none' }}
      />
    );
  }

  switch (type) {
    case 'wheat_field':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="8" y="34" width="48" height="20" rx="6" fill="#92400E" />
          <rect x="10" y="32" width="44" height="14" rx="4" fill="#B45309" />
          {[18, 28, 38, 46].map((x) => (
            <g key={x}>
              <path d={`M${x} 38 L${x} 16`} stroke="#FACC15" strokeWidth="3.5" strokeLinecap="round" />
              <ellipse cx={x - 3} cy="20" rx="3" ry="5" fill="#FDE047" transform={`rotate(-20 ${x - 3} 20)`} />
              <ellipse cx={x + 3} cy="22" rx="3" ry="5" fill="#FACC15" transform={`rotate(20 ${x + 3} 22)`} />
              <ellipse cx={x} cy="14" rx="2.8" ry="4.5" fill="#FEF08A" />
            </g>
          ))}
        </svg>
      );

    case 'mill':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <path d="M22 54 L26 24 L38 24 L42 54 Z" fill="#FFFBEB" stroke="#D97706" strokeWidth="2" />
          <path d="M23 24 L32 10 L41 24 Z" fill="#38BDF8" stroke="#0284C7" strokeWidth="2" />
          <rect x="29" y="42" width="6" height="12" rx="2" fill="#92400E" />
          <g transform="translate(32 28)">
            <rect x="-2.5" y="-18" width="5" height="36" rx="2" fill="#FDE047" stroke="#D97706" strokeWidth="1.5" />
            <rect x="-18" y="-2.5" width="36" height="5" rx="2" fill="#FDE047" stroke="#D97706" strokeWidth="1.5" />
            <circle cx="0" cy="0" r="4" fill="#F59E0B" />
          </g>
        </svg>
      );

    case 'bakery':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="40" y="10" width="8" height="14" rx="2" fill="#EF4444" />
          <circle cx="44" cy="6" r="3" fill="#FFFFFF" opacity="0.8" />
          <rect x="12" y="28" width="40" height="26" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
          <path d="M8 30 L16 18 L48 18 L56 30 Z" fill="#FB923C" stroke="#C2410C" strokeWidth="2" />
          <rect x="26" y="38" width="12" height="16" rx="6" fill="#92400E" />
          <path d="M22 25 C26 20 38 20 42 25" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );

    case 'cottage':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="18" y="32" width="28" height="22" rx="5" fill="#FFFBEB" stroke="#B45309" strokeWidth="2" />
          <path d="M10 34 C10 14 54 14 54 34 Z" fill="#FB7185" stroke="#E11D48" strokeWidth="2" />
          <circle cx="23" cy="24" r="3.5" fill="#FFFFFF" />
          <circle cx="38" cy="21" r="4" fill="#FFFFFF" />
          <circle cx="44" cy="28" r="2.5" fill="#FFFFFF" />
          <rect x="27" y="40" width="10" height="14" rx="5" fill="#92400E" />
        </svg>
      );

    case 'flowerbed':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="10" y="38" width="44" height="14" rx="4" fill="#92400E" />
          <rect x="12" y="36" width="40" height="6" rx="2" fill="#4ADE80" />
          {[
            { x: 20, c: '#F472B6' },
            { x: 32, c: '#FDE047' },
            { x: 44, c: '#FB7185' },
          ].map((f) => (
            <g key={f.x}>
              <line x1={f.x} y1="36" x2={f.x} y2="22" stroke="#16A34A" strokeWidth="3" />
              <circle cx={f.x} cy="20" r="6" fill={f.c} />
            </g>
          ))}
        </svg>
      );

    case 'lumber_camp':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="20" y="38" width="6" height="14" fill="#92400E" />
          <path d="M10 40 L23 16 L36 40 Z" fill="#16A34A" />
          <path d="M13 28 L23 10 L33 28 Z" fill="#22C55E" />
          <ellipse cx="44" cy="48" rx="10" ry="5" fill="#B45309" />
          <ellipse cx="44" cy="42" rx="10" ry="5" fill="#D97706" />
          <circle cx="44" cy="42" r="3" fill="#FDE68A" />
        </svg>
      );

    case 'carpenter':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="14" y="28" width="36" height="26" rx="4" fill="#FED7AA" stroke="#9A3412" strokeWidth="2" />
          <path d="M10 30 L32 12 L54 30 Z" fill="#B45309" stroke="#78350F" strokeWidth="2" />
          <rect x="26" y="38" width="12" height="16" rx="2" fill="#92400E" />
          <circle cx="32" cy="23" r="4" fill="#FDE047" />
        </svg>
      );

    case 'berry_orchard':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <circle cx="24" cy="36" r="14" fill="#16A34A" />
          <circle cx="40" cy="36" r="14" fill="#22C55E" />
          <circle cx="32" cy="28" r="14" fill="#4ADE80" />
          {[
            [22, 32],
            [34, 24],
            [42, 35],
            [28, 40],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="4" fill="#FB7185" />
          ))}
        </svg>
      );

    case 'jam_house':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="16" y="32" width="32" height="22" rx="6" fill="#FFE4E6" stroke="#E11D48" strokeWidth="2" />
          <path d="M12 34 C12 16 52 16 52 34 Z" fill="#F43F5E" stroke="#BE123C" strokeWidth="2" />
          <circle cx="32" cy="14" r="5" fill="#FDE047" />
          <rect x="26" y="40" width="12" height="14" rx="5" fill="#9F1239" />
        </svg>
      );

    case 'clock_tower':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="22" y="24" width="20" height="32" rx="3" fill="#FFFBEB" stroke="#1D4ED8" strokeWidth="2" />
          <path d="M20 26 L32 8 L44 26 Z" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="2" />
          <circle cx="32" cy="34" r="6" fill="#FDE047" stroke="#B45309" strokeWidth="1.5" />
          <path d="M32 34 L32 30 M32 34 L35 34" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'road':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="10" y="18" width="44" height="28" rx="8" fill="#E7E5E4" stroke="#A8A29E" strokeWidth="2" />
          <circle cx="22" cy="28" r="5" fill="#D6D3D1" />
          <circle cx="38" cy="26" r="6" fill="#D6D3D1" />
          <circle cx="28" cy="39" r="5" fill="#D6D3D1" />
          <circle cx="43" cy="38" r="4" fill="#D6D3D1" />
        </svg>
      );

    case 'build':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="14" y="26" width="36" height="26" rx="5" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
          <path d="M10 28 L32 10 L54 28 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="2.5" />
          <rect x="27" y="36" width="10" height="16" rx="3" fill="#B45309" />
        </svg>
      );

    case 'eraser':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <rect x="18" y="22" width="28" height="30" rx="5" fill="#FDA4AF" stroke="#E11D48" strokeWidth="2.5" />
          <rect x="14" y="16" width="36" height="8" rx="3" fill="#FB7185" stroke="#E11D48" strokeWidth="2" />
          <line x1="26" y1="30" x2="26" y2="44" stroke="#E11D48" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="38" y1="30" x2="38" y2="44" stroke="#E11D48" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    default:
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="20" fill="#FDE047" stroke="#D97706" strokeWidth="2.5" />
          <path d="M26 24 L26 42 L31 37 L36 45 L40 43 L35 35 L42 35 Z" fill="#FFFFFF" stroke="#92400E" strokeWidth="2" />
        </svg>
      );
  }
}
