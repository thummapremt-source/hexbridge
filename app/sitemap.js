import { SITE_URL } from '../lib/publicSite'

const ROUTES = [
  ['', 1],
  ['/how-it-works', 0.9],
  ['/for-homeowners', 0.9],
  ['/for-designers', 0.9],
  ['/pricing', 0.9],
  ['/faq', 0.7],
  ['/about', 0.6],
  ['/contact', 0.6],
  ['/terms', 0.4],
  ['/privacy', 0.4],
]

export default function sitemap() {
  return ROUTES.map(([path, priority]) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency: path === '' ? 'weekly' : 'monthly',
    priority,
  }))
}
