import { handleTranslate } from '../../../../lib/server/sarvam'
import { bearer, sarvamDeps, send, unexpected } from '../../../../lib/server/sarvamHttp'

// Translate a brief or message (by id) or a homeowner's own draft.
// Only source, target language and idempotency key are read from the
// request; model and limits are fixed on the server.
export const maxDuration = 30

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const input = {
      source: body?.source && typeof body.source === 'object'
        ? { kind: body.source.kind, id: body.source.id, text: body.source.text }
        : null,
      target: body?.target,
      language: body?.language,
      idempotencyKey: body?.idempotencyKey,
    }
    return send(await handleTranslate({ token: bearer(request), input, deps: sarvamDeps('translate') }))
  } catch (error) {
    return unexpected('translate', error)
  }
}
