// Canonical origin for Supabase auth email links (password reset, sign-up
// confirmation). Supabase only honours redirectTo/emailRedirectTo values that
// are on its Redirect URLs allow-list; anything else silently falls back to
// the project's Site URL. Building the URL from window.location.origin meant
// a request made from a preview/localhost origin produced a redirect Supabase
// does not allow, so users were sent to the Site URL (localhost:3000).
//
// Set NEXT_PUBLIC_SITE_URL to override (e.g. http://localhost:3000 for local
// development, which must also be on the Supabase allow-list). Otherwise the
// production origin is always used, wherever the request was made from.
const PRODUCTION_SITE_URL = 'https://www.hexbridge.in'

export function authRedirectUrl(path) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '')
  const origin = configured || PRODUCTION_SITE_URL
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`
}
