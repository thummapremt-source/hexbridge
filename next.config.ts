import type { NextConfig } from "next";

// Content-Security-Policy is intentionally compatible with Razorpay
// Checkout and Supabase. Test payments/auth in Preview before merging;
// tighten script-src with nonces in a later phase if inline scripts are
// removed.
// Sarvam Phase 0: the voice brief needs the microphone and in-page audio
// playback. Both are allowed ONLY when SARVAM_ENABLED is exactly "true"
// (and the kill switch is off) at build time. With the flag off, these
// headers are byte-for-byte what they were before.
const sarvamOn =
  process.env.SARVAM_ENABLED === 'true' &&
  !/^(1|true|on|yes)$/i.test(String(process.env.SARVAM_KILL_SWITCH || '').trim());

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "form-action 'self' https://api.razorpay.com https://checkout.razorpay.com",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com",
  "frame-src https://api.razorpay.com https://checkout.razorpay.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  ...(sarvamOn ? ["media-src 'self' blob:"] : []),
  "upgrade-insecure-requests",
].join('; ');

const microphone = sarvamOn ? 'microphone=(self)' : 'microphone=()';

const nextConfig: NextConfig = {
  allowedDevOrigins: ['192.168.29.163'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: `camera=(), ${microphone}, geolocation=(), payment=(self "https://checkout.razorpay.com")` },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        ],
      },
    ];
  },
};

export default nextConfig;
