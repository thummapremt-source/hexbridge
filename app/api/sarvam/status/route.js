import { handleStatus } from '../../../../lib/server/sarvam'
import { bearer, sarvamDeps, send, unexpected } from '../../../../lib/server/sarvamHttp'

// Signed-in users only. Says whether voice/translation are on for them.
export const dynamic = 'force-dynamic'

export async function GET(request) {
  try {
    return send(await handleStatus({ token: bearer(request), deps: sarvamDeps('status') }))
  } catch (error) {
    return unexpected('status', error)
  }
}
