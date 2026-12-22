// HexBridge Keystone mark — final logo approved by Prem, 22 Dec 2026.
// Two piers joined by a gold keystone. `tone="light"` renders white piers
// for use on the dark Tiber footer/sidebar; default is Tiber on light.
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
      <path fill={pier} d="M52 44h44v62h48V44h44v152h-44v-52H96v52H52Z" />
      <path fill="#c9a86a" d="M102 44h36l-8 48h-20Z" />
    </svg>
  )
}
