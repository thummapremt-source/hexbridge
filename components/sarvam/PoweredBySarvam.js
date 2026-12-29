// "Powered by Sarvam" placement, shown only when SARVAM_ENABLED and
// SARVAM_SHOW_POWERED_BY are on (off by default). Mock placement for
// Prem's approval: it always says preview, never that Sarvam is live.
export default function PoweredBySarvam({ tone = 'light', className = '' }) {
  const color = tone === 'dark' ? 'text-slate-300' : 'text-gray-500'
  return (
    <p className={`text-xs ${color} ${className}`} data-testid="powered-by-sarvam">
      Voice and translation preview · Powered by Sarvam AI · demo only, not live
    </p>
  )
}
