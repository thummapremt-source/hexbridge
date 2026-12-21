// Bid placement from the browser. Every submission carries a request id
// (client_request_id). The database returns the SAME bid without charging
// again if that id arrives twice (double click, retry after a timeout,
// two tabs), so a retry is always safe. A new id is used only after a bid
// succeeds, when the designer chooses to bid again.
//
// Kept free of React and Next.js so it can be tested with a fake client.

export const BID_TIMEOUT_MS = 20000

export function newBidRequestId() {
  return globalThis.crypto.randomUUID()
}

export function creditsWord(n) {
  return `credit${n === 1 ? '' : 's'}`
}

// Text shown next to the confirm checkbox before submitting.
export function bidCostSummary({ cost, balance, existingBids }) {
  const after = balance - cost
  const lines = [
    `This bid uses ${cost} ${creditsWord(cost)}. Balance now ${balance}, after this bid ${after}.`,
  ]
  if (existingBids > 0) {
    lines.push(
      `You have already placed ${existingBids} bid${existingBids === 1 ? '' : 's'} on this project. ` +
      `This will be bid ${existingBids + 1}, charged separately.`,
    )
  }
  return lines
}

// Confirmation after the database answered.
export function bidSuccessMessage(result) {
  const spent = Number(result?.credits_spent) || 0
  const balance = Number(result?.balance) || 0
  const count = Number(result?.bid_count) || 1
  if (result?.replayed) {
    return `This bid was already placed. No extra credits were used. Balance: ${balance} ${creditsWord(balance)}.`
  }
  return `Bid placed (your bid ${count} on this project). ${spent} ${creditsWord(spent)} used. ` +
    `Balance: ${balance} ${creditsWord(balance)}.`
}

const KNOWN_DB_MESSAGES = [
  'Please sign in.',
  'Only designers can place bids.',
  'Complete designer verification before bidding.',
  'Project not found.',
  'This project is no longer open for bids.',
  'You cannot bid on your own project.',
  'Credit cost mismatch for this project tier.',
  'Insufficient bid credits.',
  'Enter a valid bid amount.',
  'Enter a timeline between 1 and 365 days.',
  'Bid message is too long.',
  'This bid request was already used. Please reload the page.',
]

// Maps a failure to { message, code, retrySafe }. retrySafe means the same
// request id should be kept so pressing Submit again cannot charge twice.
export function bidErrorInfo(error) {
  const name = error?.name || ''
  const text = String(error?.message || '')
  if (name === 'TimeoutError' || name === 'AbortError' || /aborted|timed out/i.test(text)) {
    return {
      code: 'client_timeout',
      retrySafe: true,
      message: 'We could not confirm your bid in time. Press Submit again: you will not be charged twice for this bid.',
    }
  }
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    return {
      code: 'bid_function_missing',
      retrySafe: false,
      message: 'Bidding is being updated. Please try again shortly. No credits were used.',
    }
  }
  if (error?.code === 'P0001' && KNOWN_DB_MESSAGES.includes(text)) {
    return { code: 'rejected', retrySafe: false, message: text }
  }
  if (/fetch|network/i.test(text) || name === 'TypeError') {
    return {
      code: 'network_error',
      retrySafe: true,
      message: 'Network problem. Press Submit again: you will not be charged twice for this bid.',
    }
  }
  return {
    code: error?.code ? `db_${String(error.code).slice(0, 10)}` : 'unknown',
    retrySafe: true,
    message: 'Could not place the bid. Press Submit again: you will not be charged twice for this bid.',
  }
}

export async function placeBid(client, {
  projectId, bidAmount, timelineDays, message, creditCost, requestId, timeoutMs = BID_TIMEOUT_MS,
}) {
  const { data, error } = await client
    .rpc('place_bid_with_credits', {
      p_project_id: projectId,
      p_bid_amount: bidAmount,
      p_timeline_days: timelineDays,
      p_message: message,
      p_credit_cost: creditCost,
      p_client_request_id: requestId,
    })
    .abortSignal(AbortSignal.timeout(timeoutMs))
  if (error) throw error
  if (!data?.ok || !data?.bid_id) {
    throw Object.assign(new Error('Unexpected reply from the server.'), { code: 'bad_reply' })
  }
  return data
}
