// Builds the Messages list from accepted bids, so a conversation appears
// as soon as a bid is accepted, even before anyone has written. Only
// projects where the signed-in user is the homeowner or the accepted
// designer are listed (admins see their own conversations only).
// Kept free of React so it can be tested directly.

export function buildConversations({ userId, acceptedBids = [], messages = [], counterparts = [], messagesUnavailable = false }) {
  const names = new Map(counterparts.map((row) => [row.project_id, row]))
  const latest = new Map()
  const unread = new Map()
  for (const message of messages) {
    const current = latest.get(message.project_id)
    if (!current || new Date(message.created_at) > new Date(current.created_at)) {
      latest.set(message.project_id, message)
    }
    if (message.receiver_id === userId && !message.is_read) {
      unread.set(message.project_id, (unread.get(message.project_id) || 0) + 1)
    }
  }

  const seen = new Set()
  const list = []
  for (const bid of acceptedBids) {
    const project = bid.projects
    if (!project?.id || seen.has(project.id)) continue
    const isHomeowner = project.homeowner_id === userId
    const isDesigner = bid.designer_id === userId
    if (!isHomeowner && !isDesigner) continue
    seen.add(project.id)
    const counterpart = names.get(project.id)
    list.push({
      projectId: project.id,
      title: project.title || 'Project conversation',
      counterpartName: counterpart?.display_name || (isHomeowner ? 'Designer' : 'Homeowner'),
      counterpartRole: isHomeowner ? 'designer' : 'homeowner',
      latestMessage: latest.get(project.id) || null,
      unreadCount: unread.get(project.id) || 0,
      messagesUnavailable,
      acceptedAt: bid.created_at || null,
    })
  }

  const sortKey = (item) => new Date(item.latestMessage?.created_at || item.acceptedAt || 0).getTime()
  return list.sort((a, b) => sortKey(b) - sortKey(a))
}

// Message load failures -> plain message + reference code.
export function messageLoadError(error) {
  const code = error?.code || ''
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return { code: 'load_timeout', message: 'Loading messages took too long. Please try again.' }
  }
  if (code === '42501' || /row-level security|permission denied/i.test(error?.message || '')) {
    return { code: 'load_not_allowed', message: 'We could not load the messages for this conversation right now. Please try again later.' }
  }
  if (/fetch|network/i.test(error?.message || '') || error?.name === 'TypeError') {
    return { code: 'network_error', message: 'We could not connect. Please check your internet connection and try again.' }
  }
  return { code: code ? `db_${String(code).slice(0, 10)}` : 'unknown', message: 'We could not load the messages. Please try again.' }
}

// Message send failures -> plain message + reference code.
export function messageSendError(error) {
  const code = error?.code || ''
  if (code === '42501' || /row-level security/i.test(error?.message || '')) {
    return {
      code: 'not_allowed',
      message: 'Messaging is open only between the homeowner and the designer whose bid was accepted.',
    }
  }
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return { code: 'client_timeout', message: 'Sending took too long. Please try again.' }
  }
  if (code === '23514') {
    return { code: 'too_long', message: 'Messages must be between 1 and 2000 characters.' }
  }
  return { code: code ? `db_${String(code).slice(0, 10)}` : 'unknown', message: 'Unable to send your message. Please try again.' }
}
