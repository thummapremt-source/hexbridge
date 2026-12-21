// Homepage visuals for a marketplace, not a design firm: no room photos or
// room pictures. The hero shows the HexBridge "bridge" between homeowners
// and designers; the cards use simple line icons.

function Icon({ children, className = 'h-6 w-6' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

export function HomeIcon(props) {
  return (
    <Icon {...props}>
      <path d="M3 11 12 4l9 7" />
      <path d="M5 10v10h14V10" />
      <path d="M10 20v-6h4v6" />
    </Icon>
  )
}

export function DesignerIcon(props) {
  return (
    <Icon {...props}>
      <path d="M4 20 16.5 7.5" />
      <path d="m15 6 3-3 3 3-3 3" />
      <path d="M4 20h6" />
      <path d="M3 4h7v7" />
    </Icon>
  )
}

export function ShieldIcon(props) {
  return (
    <Icon {...props}>
      <path d="M12 3 5 6v6c0 4 3 7.5 7 9 4-1.5 7-5 7-9V6Z" />
      <path d="m9 12 2 2 4-4" />
    </Icon>
  )
}

export function ChatIcon(props) {
  return (
    <Icon {...props}>
      <path d="M4 5h16v11H9l-5 4Z" />
      <path d="M8 10h8M8 13h5" />
    </Icon>
  )
}

export function QuoteIcon(props) {
  return (
    <Icon {...props}>
      <path d="M9 7H5v5h4v-1c0 2-1 3-3 4" />
      <path d="M19 7h-4v5h4v-1c0 2-1 3-3 4" />
    </Icon>
  )
}

// One line icon per kind of space a homeowner can post.
export function SpaceIcon({ kind, className = 'h-7 w-7' }) {
  if (kind === 'living') {
    return (
      <Icon className={className}>
        <path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3" />
        <path d="M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3Z" />
        <path d="M5 18v2M19 18v2" />
      </Icon>
    )
  }
  if (kind === 'kitchen') {
    return (
      <Icon className={className}>
        <rect x="3" y="10" width="18" height="10" rx="1" />
        <path d="M3 14h18M9 10v10" />
        <path d="M5 4h14v3H5Z" />
        <circle cx="14" cy="12" r="0.5" />
        <circle cx="17" cy="12" r="0.5" />
      </Icon>
    )
  }
  if (kind === 'bedroom') {
    return (
      <Icon className={className}>
        <path d="M3 18V7M21 18v-5a3 3 0 0 0-3-3h-8v5" />
        <path d="M3 14h18" />
        <circle cx="6.5" cy="11" r="1.5" />
        <path d="M3 18h18" />
      </Icon>
    )
  }
  if (kind === 'wardrobe') {
    return (
      <Icon className={className}>
        <rect x="5" y="3" width="14" height="18" rx="1" />
        <path d="M12 3v18M10 11v2M14 11v2" />
      </Icon>
    )
  }
  return (
    <Icon className={className}>
      <rect x="3" y="4" width="18" height="16" rx="1" />
      <path d="M11 4v7H3M11 15v5M11 15h4M19 11h-4v-1M15 15v-4" />
    </Icon>
  )
}

// Hero: homeowners and designers joined by the HexBridge hexagon.
export function BridgeVisual() {
  return (
    <svg viewBox="0 0 480 560" aria-hidden="true" className="block h-full w-full" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="gh-bv-stroke" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#bce29f" />
          <stop offset="0.45" stopColor="#57a02b" />
          <stop offset="0.7" stopColor="#ffffff" />
          <stop offset="1" stopColor="#86c65c" />
        </linearGradient>
        <linearGradient id="gh-bv-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="0.5" stopColor="#e8f6dc" stopOpacity="0.55" />
          <stop offset="1" stopColor="#bce29f" stopOpacity="0.6" />
        </linearGradient>
        <linearGradient id="gh-bv-sheen" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="gh-bv-core" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#bce29f" />
          <stop offset="1" stopColor="#3b6e1d" />
        </radialGradient>
        <filter id="gh-bv-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
      </defs>

      {/* Soft green light behind the hexagon */}
      <circle cx="240" cy="280" r="150" fill="#86c65c" opacity="0.35" filter="url(#gh-bv-blur)" />

      {/* The bridge: two curves from the homeowner side to the designer side */}
      <path className="gh-bridge-line" d="M70 120 C 150 120, 170 230, 240 280 S 330 440, 410 440" fill="none" stroke="url(#gh-bv-stroke)" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
      <path d="M60 150 C 140 160, 180 250, 240 280 S 320 420, 420 410" fill="none" stroke="url(#gh-bv-stroke)" strokeWidth="1.5" opacity="0.6" />

      {/* Outer glass hexagon */}
      <polygon points="240,120 378.6,200 378.6,360 240,440 101.4,360 101.4,200" fill="url(#gh-bv-fill)" stroke="url(#gh-bv-stroke)" strokeWidth="3" strokeLinejoin="round" />
      <polygon points="240,140 361.2,210 361.2,350 240,420 118.8,350 118.8,210" fill="none" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M118 214 L240 142 L300 177" stroke="url(#gh-bv-sheen)" strokeWidth="6" strokeLinecap="round" fill="none" />

      {/* Inner hexagon (the HexBridge mark) */}
      <polygon points="240,200 309.3,240 309.3,320 240,360 170.7,320 170.7,240" fill="none" stroke="url(#gh-bv-stroke)" strokeWidth="10" strokeLinejoin="round" />
      <polygon points="240,236 278.1,258 278.1,302 240,324 201.9,302 201.9,258" fill="url(#gh-bv-core)" opacity="0.85" />

      {/* End points of the bridge */}
      <circle cx="70" cy="120" r="7" fill="#57a02b" />
      <circle cx="70" cy="120" r="14" fill="none" stroke="#57a02b" strokeOpacity="0.35" strokeWidth="2" />
      <circle cx="410" cy="440" r="7" fill="#3b6e1d" />
      <circle cx="410" cy="440" r="14" fill="none" stroke="#3b6e1d" strokeOpacity="0.35" strokeWidth="2" />
    </svg>
  )
}
