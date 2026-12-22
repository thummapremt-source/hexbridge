'use client'

import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabaseClient'
import { useRouter } from 'next/navigation'
import Sidebar from '../../../components/Sidebar'
import { buildConversations, messageLoadError } from '../../../lib/conversations'

const formatDate = (date) => new Date(date).toLocaleDateString('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

export default function MessagesPage() {
  const router = useRouter()
  const [conversations, setConversations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    async function loadConversations() {
      try {
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
          router.push('/login')
          return
        }

        // Every accepted bid is a conversation, even before the first
        // message. RLS limits bids to the user's own (designer) or bids on
        // their projects (homeowner); buildConversations keeps only
        // projects where the user is one of the two participants.
        const { data: acceptedBids, error: acceptedBidsError } = await supabase
          .from('bids')
          .select('project_id, designer_id, created_at, projects!inner(id, title, homeowner_id)')
          .eq('status', 'accepted')
          .order('created_at', { ascending: false })
          .limit(200)

        if (acceptedBidsError) throw acceptedBidsError

        const mine = (acceptedBids || []).filter((bid) => (
          bid.designer_id === user.id || bid.projects?.homeowner_id === user.id
        ))
        const projectIds = [...new Set(mine.map((bid) => bid.project_id))]

        if (projectIds.length === 0) {
          setConversations([])
          return
        }

        const [{ data: messages, error: messagesError }, { data: counterparts, error: counterpartsError }] = await Promise.all([
          supabase
            .from('messages')
            .select('id, project_id, sender_id, receiver_id, message, is_read, created_at')
            .in('project_id', projectIds)
            .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
            .order('created_at', { ascending: false })
            .abortSignal(AbortSignal.timeout(15000)),
          supabase.rpc('get_conversation_counterparts', { p_project_ids: projectIds }),
        ])

        if (messagesError) {
          // Conversations still come from accepted bids; only the message
          // previews are missing, so say so instead of "No messages yet".
          const info = messageLoadError(messagesError)
          console.warn('[messages] list lookup failed', info.code)
          setNotice(`${info.message} (Reference: message_load/${info.code})`)
        }
        if (counterpartsError) console.warn('[messages] names lookup failed', counterpartsError?.code || '')

        setConversations(buildConversations({
          messagesUnavailable: Boolean(messagesError),
          userId: user.id,
          acceptedBids: mine,
          messages: messages || [],
          counterparts: counterparts || [],
        }))
      } catch (loadError) {
        console.error('Error loading conversations:', loadError)
        setError('Unable to load your conversations. Please try again.')
      } finally {
        setLoading(false)
      }
    }

    loadConversations()
  }, [router])

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-[#06392f] text-xl font-semibold">Loading messages...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-100 lg:flex">
      <Sidebar />
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:ml-64">
        <div className="mx-auto max-w-4xl">
          <h1 className="mb-6 text-3xl font-bold text-[#06392f]">Messages</h1>

          {error && <div className="rounded-2xl bg-[#e6efea] p-6 text-red-500 shadow-xl">{error}</div>}
          {notice && <div className="mb-5 rounded-2xl bg-[#e6efea] p-4 text-sm text-red-600 shadow">{notice}</div>}

          {!error && conversations.length === 0 && (
            <div className="rounded-2xl bg-[#e6efea] p-6 text-center text-gray-600 shadow-xl">
              No conversations yet. Messages are available after a bid is accepted.
            </div>
          )}

          <div className="space-y-5">
            {conversations.map((conversation) => (
              <button
                key={conversation.projectId}
                type="button"
                onClick={() => router.push(`/dashboard/messages/${conversation.projectId}`)}
                className="w-full rounded-2xl bg-[#e6efea] p-4 text-left shadow-xl transition hover:shadow-2xl sm:p-6"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="break-words text-xl font-bold text-[#06392f]">{conversation.title}</h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Conversation with {conversation.counterpartName} ({conversation.counterpartRole})
                    </p>
                  </div>
                  {conversation.latestMessage && (
                    <span className="shrink-0 text-sm text-gray-500">{formatDate(conversation.latestMessage.created_at)}</span>
                  )}
                </div>
                <p className="mt-4 line-clamp-2 break-words text-gray-600">
                  {conversation.latestMessage
                    ? conversation.latestMessage.message
                    : conversation.messagesUnavailable
                      ? 'Open the conversation to view messages.'
                      : 'Bid accepted. No messages yet. Tap to start the conversation.'}
                </p>
                {conversation.unreadCount > 0 && (
                  <span className="mt-3 inline-block text-sm font-bold text-[#238763]">
                    {conversation.unreadCount} unread message{conversation.unreadCount === 1 ? '' : 's'}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}