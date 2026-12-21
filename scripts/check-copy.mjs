// Copy checks: customer-facing wording rules. No network.
// Run: node scripts/check-copy.mjs
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { AUTH_UNAVAILABLE, PROFILE_SETUP_FAILED, authErrorMessage } from '../lib/authMessages.js'

let passed = 0
const ok = (name) => { passed += 1; console.log(`ok - ${name}`) }

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.js') ? [path] : []
  })
}
const root = new URL('..', import.meta.url).pathname
const pages = [...files(join(root, 'app')), ...files(join(root, 'components'))]
  .filter((path) => !path.includes('/app/api/'))

// Developer setup instructions must never reach customers.
for (const path of pages) {
  const text = readFileSync(path, 'utf8')
  assert.ok(!/Supabase is not configured|Supabase RLS|profiles-disable-rls|SQL editor/.test(text), `developer message in ${path}`)
}
ok('no developer setup instructions in pages')

// Brief rule: "after login", never "in the app" / "in-app".
for (const path of pages) {
  const text = readFileSync(path, 'utf8')
  assert.ok(!/\bin-app\b|inside the app|in the app\b/i.test(text), `"in-app" wording in ${path}`)
}
ok('no "in-app" / "inside the app" wording')

// Unsupported claim removed.
assert.ok(!/top designers/i.test(pages.map((p) => readFileSync(p, 'utf8')).join('\n')))
ok('no "top designers" claim')

// Auth errors: plain wording, raw provider text never shown.
assert.equal(authErrorMessage({ code: 'invalid_credentials', message: 'Invalid login credentials' }), 'The email or password is incorrect. Please try again.')
assert.equal(authErrorMessage({ message: 'Invalid login credentials' }), 'The email or password is incorrect. Please try again.')
assert.match(authErrorMessage({ message: 'Email not confirmed' }), /confirm your email/)
assert.match(authErrorMessage({ message: 'Token has expired or is invalid' }), /incorrect or has expired/)
assert.match(authErrorMessage({ message: 'User already registered' }), /already exists/)
assert.match(authErrorMessage({ message: 'Failed to fetch' }), /internet connection/)
assert.equal(authErrorMessage({ message: 'duplicate key value violates unique constraint "x"' }), 'Something went wrong. Please try again.')
assert.equal(authErrorMessage({ message: 'profile_setup_failed', customerMessage: PROFILE_SETUP_FAILED }), PROFILE_SETUP_FAILED)
assert.equal(authErrorMessage(null), '')
assert.ok(AUTH_UNAVAILABLE && !/supabase|env/i.test(AUTH_UNAVAILABLE))
ok('auth errors mapped to plain English; unknown technical text hidden')

console.log(`\n${passed} copy checks passed`)
