// HexBridge Keystone mark — final logo approved by Prem, 22 Dec 2026.
// Two Tiber piers, large gold trapezoid keystone at centre, arch cutout
// below forming the bridge. `tone="light"` renders white piers for use
// on the dark Tiber footer/sidebar; default is Tiber on light.
export default function Logo({ tone = 'dark', className = 'h-9 w-9' }) {
  const pier = tone === 'light' ? '#ffffff' : '#06392f'
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 240 240"
      role="img"
      aria-label="HexBridge logo"
      className={className}
    >
      <path fill={pier} d="M24 24h38v64h24l10 41c-18 7-34 26-34 49v38H24Z" />
      <path fill={pier} d="M216 24h-38v64h-24l-10 41c18 7 34 26 34 49v38h38Z" />
      <path fill="#c9a86a" d="M93 70h54l-14 61h-26Z" />
    </svg>
  )
}
