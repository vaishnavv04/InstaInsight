import axios from 'axios'
import { GoogleGenerativeAI } from '@google/generative-ai'

const FALLBACK_MODEL = 'gemini-2.5-flash'

let cachedModel = null
let cachedKey = null
let cachedModelName = null

function getModel() {
  const apiKey = process.env.GEMINI_API_KEY
  const modelName = process.env.GEMINI_MODEL || FALLBACK_MODEL

  if (!apiKey) return null

  if (!cachedModel || cachedKey !== apiKey || cachedModelName !== modelName) {
    const client = new GoogleGenerativeAI(apiKey)
    cachedModel = client.getGenerativeModel({ model: modelName })
    cachedKey = apiKey
    cachedModelName = modelName
  }

  return cachedModel
}

function clamp(value, min = 0, max = 1) {
  if (typeof value !== 'number' || Number.isNaN(value)) return null
  if (value > 1 && value <= 100) {
    return Math.max(min, Math.min(max, value / 100))
  }
  return Math.max(min, Math.min(max, value))
}

function normalizeQuality(quality) {
  if (!quality || typeof quality !== 'object') return null
  const lighting = clamp(Number.parseFloat(quality.lighting))
  const appeal = clamp(Number.parseFloat(quality.appeal))
  const consistency = clamp(Number.parseFloat(quality.consistency))

  if ([lighting, appeal, consistency].every(v => v === null)) {
    return null
  }
  return {
    lighting: lighting ?? 0.5,
    appeal: appeal ?? 0.5,
    consistency: consistency ?? 0.5
  }
}

function extractJson(text) {
  if (!text) return null
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    return JSON.parse(match[0])
  } catch (err) {
    return null
  }
}

async function fetchImageAsInlineData(url) {
  if (!url) return null
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; InstaInsightBot/1.0)',
      'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
    },
    timeout: Number.parseInt(process.env.MEDIA_PROXY_TIMEOUT_MS ?? '10000', 10)
  })

  const mimeType = response.headers['content-type'] || 'image/jpeg'
  const base64 = Buffer.from(response.data).toString('base64')
  return {
    inlineData: {
      data: base64,
      mimeType
    }
  }
}

async function analyzeSingleItem(model, item) {
  try {
    const imagePart = await fetchImageAsInlineData(item.imageUrl)
    if (!imagePart) {
      return null
    }

    const baseInstructions = 'Respond in valid JSON only with keys: tags (array of up to 6 lowercase keywords), vibe (short descriptive phrase), quality (lighting, appeal, consistency as decimals 0-1), insights (single concise sentence), objects (array of up to 5 nouns or short phrases naming notable subjects, scenes, or events).'
    const contextLine = item.type === 'reel'
      ? 'Treat this as an Instagram reel. Infer likely action or event from the thumbnail frame and caption; focus objects on activities, settings, or props that viewers would notice.'
      : 'Treat this as an Instagram photo post. Focus on styling, subject matter, and ambience in the frame.'

    const captionText = item.caption ? item.caption.trim() : 'No caption provided.'

    const result = await model.generateContent([
      { text: `You are assisting a marketing analyst. ${contextLine} ${baseInstructions}\n\nCaption: ${captionText}` },
      imagePart
    ])

    const text = result.response?.text?.() || ''
    const parsed = extractJson(text)
    if (!parsed) return null

    const tags = Array.isArray(parsed.tags)
      ? parsed.tags.map(tag => String(tag).trim().toLowerCase()).filter(Boolean).slice(0, 6)
      : []

    const vibe = parsed.vibe ? String(parsed.vibe).trim() : ''
    const quality = normalizeQuality(parsed.quality)
    const insights = parsed.insights ? String(parsed.insights).trim() : ''
    const objects = Array.isArray(parsed.objects)
      ? parsed.objects.map(obj => String(obj).trim().toLowerCase()).filter(Boolean).slice(0, 5)
      : []

    return {
      tags,
      vibe,
      quality,
      insights,
      objects
    }
  } catch (err) {
    console.warn(`Gemini analysis failed for ${item.type} ${item.id}:`, err?.message || err)
    return null
  }
}

export async function analyzeMediaBatch(items) {
  if (!Array.isArray(items) || !items.length) return new Map()
  const model = getModel()
  if (!model) return new Map()

  const results = new Map()
  for (const item of items) {
    if (!item?.imageUrl) continue
    const analysis = await analyzeSingleItem(model, item)
    if (analysis) {
      results.set(item.id, analysis)
    }
    await new Promise(resolve => setTimeout(resolve, Number.parseInt(process.env.AI_ANALYSIS_DELAY_MS ?? '250', 10)))
  }
  return results
}

export function isGeminiEnabled() {
  return Boolean(getModel())
}

export async function runGeminiSmokeTest() {
  const model = getModel()
  if (!model) {
    throw new Error('GEMINI_API_KEY is missing; cannot run smoke test')
  }

  const prompt = 'Provide three lowercase topic tags and a short vibe summary for the caption: "Sunset run along the beach with friends". Return JSON with keys tags (array) and vibe (string).'
  const result = await model.generateContent([{ text: prompt }])
  const raw = result.response?.text?.() || ''
  const parsed = extractJson(raw)
  return parsed || raw
}
