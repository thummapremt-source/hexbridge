# Sarvam Phase 0 (mock only)

Status: branch `sarvam-phase0-mock`. Mock provider only. No live Sarvam key,
no SQL applied, nothing merged or deployed to Production.

## Flags (server-only; never `NEXT_PUBLIC_`)

| Variable | Default | Effect |
| --- | --- | --- |
| `SARVAM_ENABLED` | off | Must be exactly `true` to show voice brief, Translate and Listen. |
| `SARVAM_PROVIDER` | `mock` | `real` selects a disabled stub that always refuses. |
| `SARVAM_KILL_SWITCH` | off | Any of `1/true/on/yes` turns everything off, overriding all. |
| `SARVAM_SHOW_POWERED_BY` | off | "Powered by Sarvam AI · demo only, not live" in footer + voice screen. |
| `SARVAM_API_KEY` | unset | Read only by the disabled stub. Not needed for Phase 0. |

Mock mode never runs on Vercel Production (`VERCEL_ENV=production`), even if
the flag is set. With the flag off, the typed post flow and the security
headers are identical to `main`. With it on (at build time) the headers also
allow `microphone=(self)` and `media-src 'self' blob:`.

## Fixed on the server
Models `saaras:v4` (voice), `mayura:v1` (translate), `bulbul:v4-flash` (listen).
Daily caps per user (India time): voice 5 × 3 min, translation 20, listen 10,
documents 5 (cap setting only, no route). Audio: WAV/WebM/OGG/MP3/M4A, 5 MB,
180 s, checked by content and size-for-length; never stored.

Cost estimate (ledger only, excluding GST, rates checked by Muse 29 Dec 2026):
voice ₹0.49/min, translation ₹2.00/1,000 chars, listen ₹2.00/1,000 chars.

## Phase 0 limitation
Caps, idempotency, cache and ledger live in server memory. On Vercel they
reset on cold start and are not shared between instances. Fine for mock only.
`supabase/sarvam-phase0-usage.sql` is the durable version: written and tested
on a local throwaway Postgres, NOT applied. The real provider refuses until a
durable store exists.

## Checks
`node scripts/check-sarvam.mjs` (no network). SQL: `bash supabase/local-tests/run-all.sh`
(local Postgres only, never Supabase).
