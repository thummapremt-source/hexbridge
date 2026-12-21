// Inline illustration for the homepage hero: a calm interior with an arched
// window. Drawn in SVG so it loads instantly with no third-party request and
// is not presented as a real HexBridge project. To use a licensed photo
// instead, pass `photo` (a path under /public) to the hero.

export default function PearlArchIllustration() {
  return (
    <svg
      viewBox="0 0 400 500"
      role="img"
      aria-label="Illustration of a calm living room with an arched window"
      className="block h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="pa-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3f8ec" />
          <stop offset="1" stopColor="#e3eed8" />
        </linearGradient>
        <linearGradient id="pa-window" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e8f6dc" />
          <stop offset="0.45" stopColor="#bce29f" />
          <stop offset="1" stopColor="#86c65c" />
        </linearGradient>
        <linearGradient id="pa-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eef0e4" />
          <stop offset="1" stopColor="#dfe3d2" />
        </linearGradient>
        <linearGradient id="pa-sofa" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf9f6" />
          <stop offset="1" stopColor="#e9e2d8" />
        </linearGradient>
        <linearGradient id="pa-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="pa-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Wall and floor */}
      <rect width="400" height="500" fill="url(#pa-wall)" />
      <rect y="350" width="400" height="150" fill="url(#pa-floor)" />
      <rect y="348" width="400" height="3" fill="#ffffff" opacity="0.8" />

      {/* Arched window with green-tinted daylight */}
      <path d="M128 336 V168 A72 72 0 0 1 272 168 V336 Z" fill="#ffffff" />
      <path d="M136 330 V170 A64 64 0 0 1 264 170 V330 Z" fill="url(#pa-window)" />
      <path d="M200 106 V330 M136 236 H264" stroke="#ffffff" strokeWidth="4" />
      <path d="M136 330 L264 330 L318 500 L82 500 Z" fill="url(#pa-beam)" opacity="0.55" />

      {/* Pendant light */}
      <line x1="320" y1="0" x2="320" y2="92" stroke="#9fb38e" strokeWidth="1.5" />
      <circle cx="320" cy="110" r="44" fill="url(#pa-glow)" />
      <circle cx="320" cy="104" r="16" fill="#ffffff" stroke="#d6e6c8" />

      {/* Plant */}
      <rect x="40" y="318" width="40" height="40" rx="8" fill="#e8e1d7" />
      <g fill="#57a02b">
        <ellipse cx="60" cy="290" rx="9" ry="30" transform="rotate(-18 60 290)" />
        <ellipse cx="72" cy="282" rx="8" ry="34" transform="rotate(16 72 282)" />
        <ellipse cx="50" cy="296" rx="7" ry="24" transform="rotate(-40 50 296)" />
        <ellipse cx="80" cy="300" rx="7" ry="22" transform="rotate(38 80 300)" />
      </g>

      {/* Rug */}
      <ellipse cx="200" cy="440" rx="160" ry="30" fill="#d6ebc4" />
      <ellipse cx="200" cy="440" rx="132" ry="22" fill="none" stroke="#ffffff" strokeOpacity="0.8" />

      {/* Sofa */}
      <ellipse cx="200" cy="420" rx="150" ry="10" fill="#cfc5b8" opacity="0.45" />
      <rect x="78" y="322" width="244" height="58" rx="28" fill="url(#pa-sofa)" stroke="#e6ded3" />
      <rect x="62" y="356" width="276" height="56" rx="26" fill="url(#pa-sofa)" stroke="#e3dbd0" />
      <rect x="96" y="344" width="98" height="30" rx="15" fill="#fdfcfa" stroke="#ebe5dc" />
      <rect x="206" y="344" width="98" height="30" rx="15" fill="#fdfcfa" stroke="#ebe5dc" />
      <rect x="114" y="330" width="34" height="26" rx="10" fill="#bce29f" />
      <rect x="252" y="330" width="34" height="26" rx="10" fill="#86c65c" />

      {/* Side table */}
      <ellipse cx="358" cy="392" rx="24" ry="6" fill="#ffffff" stroke="#e2dad0" />
      <rect x="355" y="394" width="6" height="34" rx="3" fill="#d9d0c4" />
      <ellipse cx="358" cy="430" rx="16" ry="4" fill="#d9d0c4" />
      <rect x="350" y="376" width="14" height="16" rx="4" fill="#3b6e1d" />
    </svg>
  )
}
