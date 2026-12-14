import type { ItemType } from '../game/types';

export function CoinIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <circle cx="16" cy="16" r="14" fill="#F59E0B" stroke="#B45309" strokeWidth="2" />
      <circle cx="16" cy="15" r="10.5" fill="#FDE047" />
      <rect x="14" y="9.5" width="4" height="11" rx="2" fill="#D97706" />
    </svg>
  );
}

export function StarIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <path
        d="M16 3 L19.8 11 L28.5 12.2 L22.2 18.4 L23.8 27 L16 22.8 L8.2 27 L9.8 18.4 L3.5 12.2 L12.2 11 Z"
        fill="#FACC15"
        stroke="#B45309"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VillagerBadgeIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <circle cx="16" cy="11" r="6" fill="#FED7AA" stroke="#9A3412" strokeWidth="2" />
      <path d="M6 28 C6 20 26 20 26 28 Z" fill="#38BDF8" stroke="#0369A1" strokeWidth="2" />
    </svg>
  );
}

export function WarehouseBadgeIcon({ size = 20 }: { size?: number }) {
  return (
    <img
      src="./art/warehouse.png"
      alt="warehouse"
      width={size}
      height={size}
      style={{ objectFit: 'contain', display: 'block' }}
    />
  );
}

export function ExpandBadgeIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <rect x="4" y="6" width="24" height="20" rx="4" fill="#A7F3D0" stroke="#047857" strokeWidth="2" />
      <path d="M10 12 L14 8 M22 20 L18 24 M10 20 L14 24 M22 12 L18 8" stroke="#065F46" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="16" cy="16" r="3.5" fill="#FDE047" stroke="#B45309" strokeWidth="1.5" />
    </svg>
  );
}

export function BalloonBadgeIcon({ size = 20 }: { size?: number }) {
  return (
    <img
      src="./art/balloon.png"
      alt="balloon"
      width={size}
      height={size}
      style={{ objectFit: 'contain', display: 'block' }}
    />
  );
}

export function ItemIcon({ type, size = 18 }: { type: ItemType; size?: number }) {
  switch (type) {
    case 'wheat':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M12 20 L12 5" stroke="#CA8A04" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="9" cy="10" rx="2.5" ry="3.5" fill="#FACC15" transform="rotate(-25 9 10)" />
          <ellipse cx="15" cy="11" rx="2.5" ry="3.5" fill="#FACC15" transform="rotate(25 15 11)" />
          <ellipse cx="12" cy="6" rx="2.4" ry="3.5" fill="#FDE047" />
        </svg>
      );
    case 'flour':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="6" y="7" width="12" height="14" rx="4" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.8" />
          <path d="M9 7 L8 4 L16 4 L15 7" fill="#FDE68A" stroke="#D97706" strokeWidth="1.5" />
          <circle cx="12" cy="14" r="2.5" fill="#FDE047" />
        </svg>
      );
    case 'croissant':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M4 15 C6 8 18 8 20 15 C17 17 7 17 4 15 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.8" />
          <path d="M9 10 L10 15 M15 10 L14 15" stroke="#FEF3C7" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'wood':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="4" y="9" width="16" height="7" rx="3.5" fill="#B45309" stroke="#78350F" strokeWidth="1.6" />
          <circle cx="17.5" cy="12.5" r="2.5" fill="#FDE68A" />
        </svg>
      );
    case 'chair':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M7 5 L7 19 M17 12 L17 19 M7 13 L17 13" stroke="#92400E" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="6" y="11" width="12" height="3" rx="1" fill="#D97706" />
        </svg>
      );
    case 'berry':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="14" r="6.5" fill="#FB7185" stroke="#BE123C" strokeWidth="1.6" />
          <path d="M8 8 L12 6 L16 8" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'jam':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="6" y="8" width="12" height="12" rx="3" fill="#F43F5E" stroke="#9F1239" strokeWidth="1.6" />
          <rect x="7" y="4" width="10" height="4" rx="1.5" fill="#FDE047" stroke="#B45309" strokeWidth="1.4" />
        </svg>
      );
    case 'pie':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <ellipse cx="12" cy="15" rx="8.5" ry="5" fill="#F59E0B" stroke="#92400E" strokeWidth="1.6" />
          <ellipse cx="12" cy="13.5" rx="6.5" ry="3.5" fill="#EC4899" />
          <circle cx="12" cy="13" r="2" fill="#FFFBEB" />
        </svg>
      );
  }
}
