import Influencer from '../models/Influencer.js'
import Post from '../models/Post.js'
import Reel from '../models/Reel.js'
import { fetchInfluencerBundle } from './instagramService.js'
import { extractTagsFromText, classifyVibe, computeQualityHeuristics } from '../utils/analysis.js'
import { analyzeMediaBatch, isGeminiEnabled } from './aiAnalysisService.js'

function computeAverages(items, followers) {
  if (!items.length) {
    return {
      likes: 0,
      comments: 0,
      engagementRate: 0
    }
  }

  const totals = items.reduce((acc, item) => {
    acc.likes += item.likes || 0
    acc.comments += item.comments || 0
    return acc
  }, { likes: 0, comments: 0 })

  const averages = {
    likes: totals.likes / items.length,
    comments: totals.comments / items.length
  }

  const engagementRate = followers > 0
    ? ((averages.likes + averages.comments) / followers) * 100
    : 0

  return { ...averages, engagementRate }
}

function safeQualityValue(value) {
  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value)) {
    return null
  }
  return Math.max(0, Math.min(1, value))
}

function mergeQualityScores(base, candidate) {
  if (!candidate) return base
  const lighting = safeQualityValue(candidate.lighting)
  const appeal = safeQualityValue(candidate.appeal)
  const consistency = safeQualityValue(candidate.consistency)

  return {
    lighting: lighting !== null ? (base.lighting + lighting) / 2 : base.lighting,
    appeal: appeal !== null ? (base.appeal + appeal) / 2 : base.appeal,
    consistency: consistency !== null ? (base.consistency + consistency) / 2 : base.consistency
  }
}

function normalizePosts(posts, influencerId, followers, aiInsights = new Map()) {
  return posts.reduce((acc, post) => {
    if (!post.mediaUrl) return acc
    const permalink = post.permalink || (post.shortcode ? `https://www.instagram.com/p/${post.shortcode}/` : null)
    if (!permalink) return acc

    const tags = new Set([...(post.tags || []), ...extractTagsFromText(post.caption)])
    const ai = aiInsights.get(post.id)
    const aiTags = Array.isArray(ai?.tags)
      ? ai.tags.map(tag => String(tag).trim().toLowerCase()).filter(Boolean)
      : []
    const aiObjects = Array.isArray(ai?.objects)
      ? ai.objects.map(obj => String(obj).trim().toLowerCase()).filter(Boolean)
      : []

  aiTags.forEach(tag => tags.add(tag))
  aiObjects.forEach(obj => tags.add(obj))

    const heuristicQuality = computeQualityHeuristics({ likes: post.likes, comments: post.comments, followers })
    const mergedQuality = ai?.quality ? mergeQualityScores(heuristicQuality, ai.quality) : heuristicQuality

    acc.push({
      influencer: influencerId,
      mediaUrl: post.mediaUrl,
      shortcode: post.shortcode,
      postUrl: permalink,
      caption: post.caption,
      likes: post.likes,
      comments: post.comments,
      tags: Array.from(tags),
      vibe: ai?.vibe || classifyVibe(post.caption),
      quality: mergedQuality,
      aiSummary: ai?.insights || null,
      aiTags,
      aiObjects,
      postedAt: post.takenAt
    })
    return acc
  }, [])
}

function normalizeReels(reels, influencerId, followers, aiInsights = new Map()) {
  return reels.reduce((acc, reel) => {
    if (!reel.thumbnail) return acc
    const permalink = reel.permalink || (reel.shortcode ? `https://www.instagram.com/reel/${reel.shortcode}/` : null)
    if (!permalink) return acc

    const tags = new Set([...(reel.tags || []), ...extractTagsFromText(reel.caption)])
    const ai = aiInsights.get(reel.id)
    const aiTags = Array.isArray(ai?.tags)
      ? ai.tags.map(tag => String(tag).trim().toLowerCase()).filter(Boolean)
      : []
    const aiObjects = Array.isArray(ai?.objects)
      ? ai.objects.map(obj => String(obj).trim().toLowerCase()).filter(Boolean)
      : []

  aiTags.forEach(tag => tags.add(tag))
  aiObjects.forEach(obj => tags.add(obj))

    const heuristicQuality = computeQualityHeuristics({ likes: reel.likes, comments: reel.comments, followers })
    const mergedQuality = ai?.quality ? mergeQualityScores(heuristicQuality, ai.quality) : heuristicQuality

    acc.push({
      influencer: influencerId,
      thumbnailUrl: reel.thumbnail,
      shortcode: reel.shortcode,
      reelUrl: permalink,
      caption: reel.caption,
      views: reel.views,
      likes: reel.likes,
      comments: reel.comments,
      tags: Array.from(tags),
      vibe: ai?.vibe || classifyVibe(reel.caption),
      quality: mergedQuality,
      aiSummary: ai?.insights || null,
      aiTags,
      aiObjects,
      postedAt: reel.takenAt
    })
    return acc
  }, [])
}

function sanitizeUsername(username) {
  return username.replace(/^@/, '').trim().toLowerCase()
}

function normalizeCooldownMinutes(raw) {
  const parsed = Number.parseInt(raw, 10)
  if (Number.isFinite(parsed) && parsed >= 0) return parsed
  return 180
}

async function gatherAiInsights(fetchedPosts, fetchedReels) {
  if (!isGeminiEnabled()) {
    return { postAnalyses: new Map(), reelAnalyses: new Map() }
  }

  let postAnalyses = new Map()
  let reelAnalyses = new Map()

  try {
    postAnalyses = await analyzeMediaBatch(
      (fetchedPosts || [])
        .filter(post => post.mediaUrl)
        .map(post => ({
          id: post.id,
          imageUrl: post.mediaUrl,
          caption: post.caption,
          type: 'post'
        }))
    )
  } catch (err) {
    console.warn('Gemini analysis for posts failed:', err?.message || err)
  }

  try {
    reelAnalyses = await analyzeMediaBatch(
      (fetchedReels || [])
        .filter(reel => reel.thumbnail)
        .map(reel => ({
          id: reel.id,
          imageUrl: reel.thumbnail,
          caption: reel.caption,
          type: 'reel'
        }))
    )
  } catch (err) {
    console.warn('Gemini analysis for reels failed:', err?.message || err)
  }

  return { postAnalyses, reelAnalyses }
}

export async function ingestInfluencer(username, options = {}) {
  const {
    postsLimit = 12,
    reelsLimit = 6,
    force = false
  } = options

  const rawCooldown = options.cooldownMinutes ?? process.env.IG_SCRAPE_COOLDOWN_MINUTES
  const cooldownMinutes = normalizeCooldownMinutes(rawCooldown)

  const sanitizedUsername = sanitizeUsername(username)
  const cooldownMs = Math.max(0, cooldownMinutes) * 60 * 1000

  const existingInfluencer = await Influencer.findOne({ username: sanitizedUsername })

  if (!force && cooldownMs > 0 && existingInfluencer?.lastComputedAt) {
    const ageMs = Date.now() - existingInfluencer.lastComputedAt.getTime()
    if (ageMs < cooldownMs) {
      const [postCount, reelCount] = await Promise.all([
        Post.countDocuments({ influencer: existingInfluencer._id }),
        Reel.countDocuments({ influencer: existingInfluencer._id })
      ])

      return {
        skipped: true,
        cooldownMinutes,
        nextEligibleAt: new Date(existingInfluencer.lastComputedAt.getTime() + cooldownMs),
        influencer: {
          id: existingInfluencer._id,
          username: existingInfluencer.username,
          name: existingInfluencer.name,
          followers: existingInfluencer.followers,
          following: existingInfluencer.following,
          postsCount: existingInfluencer.postsCount,
          profilePic: existingInfluencer.profilePic
        },
        counts: {
          posts: postCount,
          reels: reelCount
        },
        engagement: {
          averages: existingInfluencer.averages || { likes: 0, comments: 0 },
          rate: existingInfluencer.engagementRate || 0
        }
      }
    }
  }

  const bundle = await fetchInfluencerBundle(sanitizedUsername, { postsLimit, reelsLimit })
  const { profile, posts: fetchedPosts, reels: fetchedReels } = bundle

  if (!fetchedPosts.length && !fetchedReels.length) {
    throw Object.assign(new Error('No public media found for this account'), { code: 'NO_MEDIA' })
  }

  const { postAnalyses, reelAnalyses } = await gatherAiInsights(fetchedPosts, fetchedReels)

  const influencer = await Influencer.findOneAndUpdate(
    { username: profile.username.toLowerCase() },
    {
      $set: {
        name: profile.fullName,
        username: profile.username.toLowerCase(),
        profilePic: profile.profilePic,
        followers: profile.followers,
        following: profile.following,
        postsCount: profile.postsCount
      }
    },
    { upsert: true, new: true }
  )

  const normalizedPosts = normalizePosts(fetchedPosts, influencer._id, profile.followers, postAnalyses)
  const normalizedReels = normalizeReels(fetchedReels, influencer._id, profile.followers, reelAnalyses)

  await Promise.all([
    Post.deleteMany({ influencer: influencer._id }),
    Reel.deleteMany({ influencer: influencer._id })
  ])

  await Promise.all([
    normalizedPosts.length ? Post.insertMany(normalizedPosts) : Promise.resolve(),
    normalizedReels.length ? Reel.insertMany(normalizedReels) : Promise.resolve()
  ])

  const { likes, comments, engagementRate } = computeAverages(fetchedPosts, profile.followers)

  const lastComputedAt = new Date()

  await Influencer.updateOne(
    { _id: influencer._id },
    {
      $set: {
        averages: {
          likes: Math.round(likes),
          comments: Math.round(comments)
        },
        engagementRate,
        lastComputedAt
      }
    }
  )

  return {
    skipped: false,
    influencer: {
      id: influencer._id,
      username: influencer.username,
      name: influencer.name,
      followers: influencer.followers,
      following: influencer.following,
      postsCount: influencer.postsCount,
      profilePic: influencer.profilePic,
      lastComputedAt
    },
    counts: {
      posts: normalizedPosts.length,
      reels: normalizedReels.length
    },
    engagement: {
      averages: { likes, comments },
      rate: engagementRate
    }
  }
}
