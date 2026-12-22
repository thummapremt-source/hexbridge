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
      <path fill={pier} d="M30 35h32v57h12l22 38c-17 9-32 24-32 45v30H30Z" />
      <path fill={pier} d="M210 35h-32v57h-12l-22 38c17 9 32 24 32 45v30h34Z" />
      <path fill="#c9a86a" d="M92 74h56l-14 58h-28Z" />
    </svg>
  )
}
