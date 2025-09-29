import { IgApiClient } from 'instagram-private-api'
import fs from 'fs/promises'
import { dirname, resolve } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const cacheDir = resolve(__dirname, '../../.cache')
const stateFilePath = resolve(cacheDir, 'ig-state.json')

let igClient
let loginPromise
const requestDelayMs = Number.parseInt(process.env.IG_REQUEST_DELAY_MS ?? '800', 10)

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function ensureCacheDir() {
  await fs.mkdir(cacheDir, { recursive: true })
}

function isIgnorableInstagramError(err) {
  if (!err) return false
  const message = err?.message || ''
  const status = err?.response?.statusCode
  if (status === 404 && message.includes('fbsearch/suggested_searches')) {
    return true
  }
  return false
}

async function loadState(ig) {
  try {
    const raw = await fs.readFile(stateFilePath, 'utf-8')
    await ig.state.deserialize(JSON.parse(raw))
    await ig.user.info(ig.state.cookieUserId)
    return true
  } catch (err) {
    return false
  }
}

async function saveState(ig) {
  try {
    const state = await ig.state.serialize()
    await fs.writeFile(stateFilePath, JSON.stringify(state))
  } catch (err) {
    console.warn('Failed to persist Instagram session state:', err?.message || err)
  }
}

async function login() {
  const username = process.env.IG_USERNAME
  const password = process.env.IG_PASSWORD
  if (!username || !password) {
    throw new Error('IG_USERNAME and IG_PASSWORD must be provided in environment variables')
  }

  const ig = new IgApiClient()
  ig.state.generateDevice(username)

  const proxyUrl = process.env.IG_PROXY
  if (proxyUrl) {
    ig.state.proxyUrl = proxyUrl
  }

  await ensureCacheDir()
  const hasState = await loadState(ig)
  if (!hasState) {
    try {
      await ig.simulate.preLoginFlow()
    } catch (err) {
      if (!isIgnorableInstagramError(err)) {
        throw err
      }
      console.warn('Instagram preLoginFlow warning:', err?.message || err)
    }

    await ig.account.login(username, password)

    try {
      await ig.simulate.postLoginFlow()
    } catch (err) {
      if (!isIgnorableInstagramError(err)) {
        throw err
      }
      console.warn('Instagram postLoginFlow warning:', err?.message || err)
    }
    await saveState(ig)
  }

  ig.request.end$.subscribe(async () => {
    await saveState(ig)
  })

  return ig
}

async function getClient() {
  if (igClient) return igClient
  if (!loginPromise) {
    loginPromise = login()
  }
  igClient = await loginPromise
  return igClient
}

function pickImageUrl(item) {
  const candidate = item?.image_versions2?.candidates?.[0]
  if (candidate?.url) return candidate.url
  if (item?.carousel_media?.length) {
    for (const media of item.carousel_media) {
      const url = media?.image_versions2?.candidates?.[0]?.url
      if (url) return url
    }
  }
  return null
}

export async function fetchInfluencerBundle(username, { postsLimit = 12, reelsLimit = 6 } = {}) {
  const ig = await getClient()
  const sanitizedUsername = username.replace(/^@/, '')
  const userId = await ig.user.getIdByUsername(sanitizedUsername)
  const profile = await ig.user.info(userId)

  const feed = ig.feed.user(userId)
  const feedItems = []
  const desired = Math.max(postsLimit * 2, reelsLimit * 3, 30)

  while (feedItems.length < desired) {
    if (requestDelayMs > 0 && feedItems.length > 0) {
      await delay(requestDelayMs)
    }
    const chunk = await feed.items()
    feedItems.push(...chunk)
    if (!feed.isMoreAvailable()) break
  }

  const posts = []
  const reels = []

  for (const item of feedItems) {
    const shortcode = item.code
    const productType = item.product_type
    const permalink = shortcode
      ? `https://www.instagram.com/${productType === 'clips' || productType === 'igtv' || productType === 'reels' ? 'reel' : 'p'}/${shortcode}/`
      : null

    const base = {
      id: item.id,
      shortcode,
      permalink,
      productType,
      caption: item.caption?.text || '',
      likes: item.like_count || 0,
      comments: item.comment_count || 0,
      takenAt: item.taken_at ? new Date(item.taken_at * 1000) : new Date(),
      tags: item.usertags?.in?.map(tag => tag.user?.username).filter(Boolean) || []
    }

    if (item.media_type === 2) {
      const views = item.play_count ?? item.video_view_count ?? item.view_count ?? 0
      reels.push({
        ...base,
        thumbnail: pickImageUrl(item),
        views
      })
    } else {
      posts.push({
        ...base,
        mediaUrl: pickImageUrl(item)
      })
    }
  }

  return {
    profile: {
      id: profile.pk,
      username: profile.username,
      fullName: profile.full_name || profile.username,
      biography: profile.biography || '',
      profilePic: profile.hd_profile_pic_url_info?.url || profile.profile_pic_url,
      followers: profile.follower_count || 0,
      following: profile.following_count || 0,
      postsCount: profile.media_count || profile.total_igtv_videos || 0,
      externalUrl: profile.external_url
    },
    posts: posts.slice(0, postsLimit),
    reels: reels.slice(0, reelsLimit)
  }
}
