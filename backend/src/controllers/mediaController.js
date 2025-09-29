import axios from 'axios'
import { URL } from 'url'

const ALLOWED_HOST_PATTERNS = [/\.cdninstagram\.com$/i, /\.fbcdn\.net$/i, /\.akamaihd\.net$/i]
const DEFAULT_CACHE_SECONDS = Number.parseInt(process.env.MEDIA_PROXY_CACHE_SECONDS ?? '900', 10)
const REQUEST_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0 Safari/537.36',
  'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9'
}

function isAllowedHost(hostname = '') {
  return ALLOWED_HOST_PATTERNS.some(pattern => pattern.test(hostname))
}

export async function proxyMedia(req, res) {
  try {
    const { url } = req.query
    if (!url) {
      return res.status(400).json({ error: 'Missing media url query parameter' })
    }

    let parsed
    try {
      parsed = new URL(url)
    } catch (err) {
      return res.status(400).json({ error: 'Invalid media url' })
    }

    if (!isAllowedHost(parsed.hostname)) {
      return res.status(400).json({ error: 'Host not allowed' })
    }

    const response = await axios.get(parsed.toString(), {
      responseType: 'stream',
      headers: REQUEST_HEADERS,
      timeout: Number.parseInt(process.env.MEDIA_PROXY_TIMEOUT_MS ?? '10000', 10)
    })

    const cacheSeconds = Number.isFinite(DEFAULT_CACHE_SECONDS) && DEFAULT_CACHE_SECONDS > 0 ? DEFAULT_CACHE_SECONDS : 900
    if (response.headers['content-type']) {
      res.setHeader('Content-Type', response.headers['content-type'])
    }
    res.setHeader('Cache-Control', `public, max-age=${cacheSeconds}`)

    response.data.on('error', (err) => {
      console.error('Error streaming proxied media:', err)
      if (!res.headersSent) {
        res.status(502).end('Upstream error')
      } else {
        res.end()
      }
    })

    response.data.pipe(res)
  } catch (err) {
    console.error('Media proxy failed:', err?.message || err)
    if (err?.response?.status) {
      return res.status(err.response.status).end()
    }
    res.status(502).json({ error: 'Failed to fetch media' })
  }
}
