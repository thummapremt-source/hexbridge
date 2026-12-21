// Customer-facing wording for sign-in, sign-up and password errors.
// Raw provider messages (often technical) are never shown directly.

const BY_CODE = {
  invalid_credentials: 'The email or password is incorrect. Please try again.',
  email_not_confirmed: 'Please confirm your email address first. Check your inbox for the confirmation link.',
  user_already_exists: 'An account with this email already exists. Please sign in instead.',
  email_exists: 'An account with this email already exists. Please sign in instead.',
  phone_exists: 'An account with this mobile number already exists. Please sign in instead.',
  weak_password: 'Please choose a stronger password of at least 6 characters.',
  same_password: 'Your new password must be different from your current password.',
  otp_expired: 'This code has expired. Please request a new one.',
  over_email_send_rate_limit: 'Too many emails have been sent. Please wait a few minutes and try again.',
  over_sms_send_rate_limit: 'Too many codes have been sent. Please wait a few minutes and try again.',
  over_request_rate_limit: 'Too many attempts. Please wait a few minutes and try again.',
  validation_failed: 'Please check the details you entered and try again.',
  signup_disabled: 'New sign-ups are temporarily unavailable. Please try again later.',
  phone_provider_disabled: 'Mobile number sign-in is temporarily unavailable. Please use email instead.',
  sms_send_failed: 'We could not send the code to this number. Please check it and try again.',
}

const BY_TEXT = [
  [/invalid login credentials/i, BY_CODE.invalid_credentials],
  [/email not confirmed/i, BY_CODE.email_not_confirmed],
  [/already registered|already exists/i, BY_CODE.user_already_exists],
  [/token has expired|otp.*(expired|invalid)|invalid.*otp/i, 'This code is incorrect or has expired. Please request a new one.'],
  [/password should be at least/i, BY_CODE.weak_password],
  [/rate limit|too many/i, BY_CODE.over_request_rate_limit],
  [/invalid.*phone|phone.*invalid/i, 'Please enter a valid mobile number, including the country code (for example +91).'],
  [/invalid.*email|email.*invalid/i, 'Please enter a valid email address.'],
  [/failed to fetch|network/i, 'We could not connect. Please check your internet connection and try again.'],
]

export const AUTH_UNAVAILABLE = 'Sign-in is temporarily unavailable. Please try again later.'
export const PROFILE_SETUP_FAILED = 'We could not finish setting up your profile. Please try again in a few minutes.'

export function authErrorMessage(error) {
  if (!error) return ''
  if (error.code && BY_CODE[error.code]) return BY_CODE[error.code]
  const text = String(error.message || '')
  for (const [pattern, message] of BY_TEXT) {
    if (pattern.test(text)) return message
  }
  if (error.customerMessage) return error.customerMessage
  return 'Something went wrong. Please try again.'
}
