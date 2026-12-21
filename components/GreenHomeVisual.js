// Homepage visuals for a marketplace, not a design firm: no room photos.
// The hero shows the HexBridge "bridge" between homeowners and designers;
// cards use simple line icons.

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

export function CreditIcon(props) {
  return (
    <Icon {...props}>
      <ellipse cx="12" cy="6" rx="7" ry="2.5" />
      <path d="M5 6v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6" />
      <path d="M5 10v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4" />
      <path d="M5 14v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4" />
    </Icon>
  )
}

export function MapPinIcon(props) {
  return (
    <Icon {...props}>
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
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
// Sits straight on the warm page (no panel behind it). The hexagon itself
// carries Astronaut navy as the brand anchor, with a leaf-green ring. Solid colours, static on purpose.
export function BridgeVisual() {
  return (
    <svg viewBox="0 0 480 520" aria-hidden="true" className="block h-full w-full" preserveAspectRatio="xMidYMid meet">
      {/* The bridge from the homeowner side (top left) to the designer side (bottom right) */}
      <path d="M58 86 C 150 86, 170 196, 240 260 S 330 434, 422 434" fill="none" stroke="#3b5791" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="1 9" strokeLinecap="round" />

      {/* Soft outer ring */}
      <polygon points="240,96 382,178 382,342 240,424 98,342 98,178" fill="#eef2fb" stroke="#c9d4ee" strokeWidth="1.5" strokeLinejoin="round" />

      {/* Main hexagon in Astronaut navy */}
      <polygon points="240,120 361.2,190 361.2,330 240,400 118.8,330 118.8,190" fill="#263a66" strokeLinejoin="round" />
      <polygon points="240,146 338.7,203 338.7,317 240,374 141.3,317 141.3,203" fill="none" stroke="#86c65c" strokeOpacity="0.22" strokeWidth="1.5" strokeLinejoin="round" />

      {/* Inner hexagon: the HexBridge mark */}
      <polygon points="240,186 304.1,223 304.1,297 240,334 175.9,297 175.9,223" fill="none" stroke="#86c65c" strokeWidth="9" strokeLinejoin="round" />
      <polygon points="240,222 272.9,241 272.9,279 240,298 207.1,279 207.1,241" fill="#c9d4ee" />

      {/* End points */}
      <circle cx="58" cy="86" r="7" fill="#4f9a2a" />
      <circle cx="58" cy="86" r="15" fill="none" stroke="#4f9a2a" strokeOpacity="0.35" strokeWidth="2" />
      <circle cx="422" cy="434" r="7" fill="#4f9a2a" />
      <circle cx="422" cy="434" r="15" fill="none" stroke="#4f9a2a" strokeOpacity="0.35" strokeWidth="2" />
    </svg>
  )
}
