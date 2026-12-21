import { NextResponse } from 'next/server'
import {
  clientIp,
  getAuthenticatedUser,
  rateLimit,
} from '../../../lib/server/auth'

const getModel = () => process.env.DEEPSEEK_MODEL || 'deepseek-chat'
const getApiUrl = () =>
  process.env.DEEPSEEK_API_URL || 'https://api.deepseek.com/v1/chat/completions'

export async function GET() {
  // Do not disclose configuration, model or upstream URL.
  return NextResponse.json({ error: 'Not found.' }, { status: 404 })
}

export async function POST(request) {
  try {
    const user = await getAuthenticatedUser(request)
    if (!user) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
    if (
      !rateLimit(`deepseek-user:${user.id}`, { limit: 10, windowMs: 60_000 }) ||
      !rateLimit(`deepseek-ip:${clientIp(request)}`, { limit: 20, windowMs: 60_000 })
    ) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 })
    }

    const apiKey = process.env.DEEPSEEK_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: 'The AI assistant is not available yet.' }, { status: 503 })
    }

    const body = await request.json().catch(() => ({}))
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : ''
    if (!prompt) return NextResponse.json({ error: 'Please enter a prompt.' }, { status: 400 })
    if (prompt.length > 4000) {
      return NextResponse.json({ error: 'Your request is too long. Please shorten it.' }, { status: 400 })
    }

    // Model, messages shape, temperature and token cap are server-fixed;
    // client-supplied values are ignored to prevent cost abuse.
    const response = await fetch(getApiUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: getModel(),
        messages: [
          {
            role: 'system',
            content: 'You are the HexBridge project assistant for interior design in India. Give practical, concise guidance. Do not ask for or reveal personal contact details.',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
        max_tokens: 800,
        stream: false,
      }),
    })

    if (!response.ok) {
      console.error('DeepSeek API request failed', response.status)
      return NextResponse.json({ error: 'The AI assistant could not respond. Please try again.' }, { status: 502 })
    }
    const data = await response.json().catch(() => null)
    const content = data?.choices?.[0]?.message?.content || ''
    return NextResponse.json({ content })
  } catch (error) {
    console.error('DeepSeek API error:', error)
    return NextResponse.json({ error: 'We could not reach the AI assistant. Please try again shortly.' }, { status: 500 })
  }
}
