function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value))
}

export function extractTagsFromText(text = '') {
  const map = {
    travel: /(trip|beach|flight|hotel|travel)/i,
    food: /(food|pizza|burger|coffee|restaurant|cook)/i,
    fashion: /(outfit|dress|style|fashion)/i,
    fitness: /(gym|workout|run|fitness)/i,
    tech: /(gadget|phone|tech|laptop)/i,
    lifestyle: /(daily|vlog|morning|routine|life)/i
  }
  return Object.entries(map).filter(([k, r]) => r.test(text)).map(([k]) => k)
}

export function classifyVibe(text = '') {
  if (/luxury|hotel|resort|fine|premium/i.test(text)) return 'luxury'
  if (/party|dance|energetic|run|workout/i.test(text)) return 'energetic'
  if (/aesthetic|style|design|palette/i.test(text)) return 'aesthetic'
  return 'casual'
}

export function computeQualityHeuristics({ likes = 0, comments = 0, followers = 0 } = {}) {
  const engagementRatio = followers > 0 ? (likes + comments) / followers : 0
  const likesWeight = followers > 0 ? likes / followers : likes / 1000
  const commentLikeRatio = likes > 0 ? comments / likes : 0

  const lighting = clamp(0.35 + engagementRatio * 3)
  const appeal = clamp(0.3 + likesWeight * 5)
  const consistency = clamp(0.4 + commentLikeRatio * 2)

  return { lighting, appeal, consistency }
}
