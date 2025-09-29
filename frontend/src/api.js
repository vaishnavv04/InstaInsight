export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'

export async function fetchJson(path, options) {
  const res = await fetch(`${API_BASE}${path}`, options)
  const contentType = res.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  const data = isJson ? await res.json() : await res.text()

  if (!res.ok) {
    const error = new Error((data && data.error) ? data.error : `Request failed: ${res.status}`)
    error.status = res.status
    error.body = data
    throw error
  }

  return data
}

export function buildMediaProxyUrl(originalUrl) {
  if (!originalUrl) return ''
  return `${API_BASE}/media?url=${encodeURIComponent(originalUrl)}`
}
