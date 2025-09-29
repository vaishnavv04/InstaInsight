import { useEffect, useMemo, useState } from 'react'
import { buildMediaProxyUrl, fetchJson } from '../api'
import BarChart from '../components/BarChart'

function normalizeUsername(raw) {
  const value = (raw ?? '').trim()
  if (!value) return ''
  return value
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/^@/, '')
    .trim()
    .toLowerCase()
}

const DEFAULT_USERNAME = normalizeUsername(
  import.meta.env.VITE_DEFAULT_USERNAME || import.meta.env.VITE_IG_TARGET_USERNAME || 'demo_influencer'
) || 'demo_influencer'

const compactFormatter = new Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'short', maximumFractionDigits: 1 })
const fullFormatter = new Intl.NumberFormat('en-US')

function formatNumber(value, { compact = false } = {}) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return compact ? compactFormatter.format(value) : fullFormatter.format(Math.round(value))
}

function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return `${value.toFixed(1)}%`
}

export default function ProfilePage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statusMessage, setStatusMessage] = useState('Loading influencer insights…')

  const influencer = data?.profile?.influencer ?? null
  const posts = data?.profile?.posts ?? []
  const reels = data?.profile?.reels ?? []
  const averages = data?.analytics?.averages ?? { likes: 0, comments: 0 }
  const engagementRate = data?.analytics?.engagementRate ?? 0
  const categories = data?.analytics?.categories ?? {}

  useEffect(() => {
    let cancelled = false
    const username = DEFAULT_USERNAME

    async function load() {
      setLoading(true)
      setError(null)
      setStatusMessage('Loading influencer insights…')

      const loadProfile = () => Promise.all([
        fetchJson(`/influencers/${username}`),
        fetchJson(`/influencers/${username}/analytics`)
      ])

      try {
        const [profile, analytics] = await loadProfile()
        if (!cancelled) {
          setData({ profile, analytics })
        }
      } catch (initialError) {
        if (initialError?.status === 404) {
          if (cancelled) return
          try {
            setStatusMessage('Fetching fresh data from Instagram…')
            await fetchJson(`/scrape/${username}`, { method: 'POST' })
            const [profile, analytics] = await loadProfile()
            if (!cancelled) {
              setData({ profile, analytics })
              setError(null)
            }
          } catch (scrapeError) {
            if (!cancelled) {
              setError(scrapeError)
            }
          }
        } else if (!cancelled) {
          setError(initialError)
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [])

  const profileImage = influencer?.profilePic ? (buildMediaProxyUrl(influencer.profilePic) || influencer.profilePic) : ''
  const sortedCategories = useMemo(() => Object.fromEntries(Object.entries(categories).sort((a, b) => b[1] - a[1])), [categories])

  const postsWithMedia = useMemo(() => posts.map((post) => ({
    ...post,
    mediaProxyUrl: buildMediaProxyUrl(post.mediaUrl),
    likesFormatted: formatNumber(post.likes, { compact: true }),
    commentsFormatted: formatNumber(post.comments, { compact: true }),
    aiTags: Array.isArray(post.aiTags) ? post.aiTags.slice(0, 6) : [],
    aiObjects: Array.isArray(post.aiObjects) ? post.aiObjects.slice(0, 5) : [],
    aiSummary: post.aiSummary || '',
    aiVibe: post.vibe || '',
    quality: post.quality || null
  })), [posts])

  const reelsWithMedia = useMemo(() => reels.map((reel) => ({
    ...reel,
    thumbnailProxyUrl: buildMediaProxyUrl(reel.thumbnailUrl),
    likesFormatted: formatNumber(reel.likes, { compact: true }),
    commentsFormatted: formatNumber(reel.comments, { compact: true }),
    viewsFormatted: formatNumber(reel.views, { compact: true }),
    aiTags: Array.isArray(reel.aiTags) ? reel.aiTags.slice(0, 6) : [],
    aiObjects: Array.isArray(reel.aiObjects) ? reel.aiObjects.slice(0, 5) : [],
    aiSummary: reel.aiSummary || '',
    aiVibe: reel.vibe || '',
    quality: reel.quality || null
  })), [reels])

  const aiInsights = useMemo(() => {
    const tagCounts = new Map()
    const objectCounts = new Map()
    const vibeCounts = new Map()
    const summaries = []

    const register = (items) => {
      items.forEach((item) => {
        const tags = (item.aiTags?.length ? item.aiTags : item.tags) || []
        tags.forEach((tag) => {
          const normalized = tag.toLowerCase()
          tagCounts.set(normalized, (tagCounts.get(normalized) || 0) + 1)
        })
        const objects = item.aiObjects || []
        objects.forEach((obj) => {
          const normalized = obj.toLowerCase()
          objectCounts.set(normalized, (objectCounts.get(normalized) || 0) + 1)
        })
        if (item.aiVibe) {
          const normalizedVibe = item.aiVibe.trim()
          if (normalizedVibe) {
            vibeCounts.set(normalizedVibe, (vibeCounts.get(normalizedVibe) || 0) + 1)
          }
        }
        if (item.aiSummary) {
          summaries.push(item.aiSummary)
        }
      })
    }

    register(postsWithMedia)
    register(reelsWithMedia)

    const topEntries = (map, limit = 5) => Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([label, count]) => ({ label, count }))

    return {
      tags: topEntries(tagCounts, 6),
      objects: topEntries(objectCounts, 6),
      vibes: topEntries(vibeCounts, 4),
      summaries: summaries.slice(0, 6)
    }
  }, [postsWithMedia, reelsWithMedia])

  const aiProfileSummary = useMemo(() => {
    const primarySummary = aiInsights.summaries[0]
    const vibeLine = aiInsights.vibes.length ? aiInsights.vibes.slice(0, 2).map(({ label }) => label).join(' & ') : null
    const tagLine = aiInsights.tags.length ? aiInsights.tags.slice(0, 3).map(({ label }) => `#${label.replace(/\s+/g, '')}`).join(', ') : null
    const objectLine = aiInsights.objects.length ? aiInsights.objects.slice(0, 2).map(({ label }) => label).join(' and ') : null

    if (primarySummary) {
      return primarySummary
    }

    const parts = []
    if (vibeLine) parts.push(`Feed leans ${vibeLine}`)
    if (tagLine) parts.push(`Top tags: ${tagLine}`)
    if (objectLine) parts.push(`Frequent subjects: ${objectLine}`)

    if (parts.length) {
      return parts.join('. ') + '.'
    }

    return `Spotlighting the latest performance, engagement, and creative signals for ${influencer?.name ?? 'this creator'}.`
  }, [aiInsights, influencer?.name])

  const tagCloud = useMemo(() => {
    const counts = {}
    posts.forEach((post) => {
      (post.tags || []).forEach((tag) => {
        counts[tag] = (counts[tag] || 0) + 1
      })
    })
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8)
  }, [posts])

  const qualityScores = useMemo(() => {
    if (!posts.length) return null
    const totals = posts.reduce((acc, post) => {
      acc.lighting += post.quality?.lighting ?? 0
      acc.appeal += post.quality?.appeal ?? 0
      acc.consistency += post.quality?.consistency ?? 0
      return acc
    }, { lighting: 0, appeal: 0, consistency: 0 })
    return {
      lighting: Math.round((totals.lighting / posts.length) * 100),
      appeal: Math.round((totals.appeal / posts.length) * 100),
      consistency: Math.round((totals.consistency / posts.length) * 100)
    }
  }, [posts])

  if (loading) {
    return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-200">{statusMessage}</div>
  }

  if (error) {
    return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-red-400">{String(error)}</div>
  }

  if (!data || !data.profile || !data.analytics || !influencer) {
    return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-200">No data available yet. Try triggering a scrape or refreshing in a moment.</div>
  }

  const statCards = [
    { label: 'Engagement rate', value: formatPercent(engagementRate), hint: 'Across the latest posts' },
    { label: 'Avg likes per post', value: formatNumber(averages.likes, { compact: true }), hint: `${formatNumber(averages.likes)} likes` },
    { label: 'Avg comments per post', value: formatNumber(averages.comments, { compact: true }), hint: `${formatNumber(averages.comments)} comments` },
    { label: 'Followers', value: formatNumber(influencer.followers, { compact: true }), hint: `${formatNumber(influencer.followers)} total` },
    { label: 'Following', value: formatNumber(influencer.following, { compact: true }), hint: `${formatNumber(influencer.following)} accounts` },
    { label: 'Posts analysed', value: posts.length.toString(), hint: `${formatNumber(influencer.postsCount)} lifetime posts` }
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-50">
      <div className="max-w-7xl mx-auto px-6 py-10 space-y-10">
        {/* Profile hero */}
        <section className="bg-slate-900/60 border border-white/5 backdrop-blur rounded-3xl p-8 md:p-10 shadow-2xl shadow-slate-950/60">
          <div className="flex flex-col md:flex-row md:items-center gap-8">
            <div className="relative h-28 w-28 shrink-0">
              <div className="absolute inset-0 rounded-full bg-gradient-to-br from-emerald-500 via-purple-500 to-blue-500 blur-xl opacity-60" />
              <img
                src={profileImage}
                alt={`${influencer.name} avatar`}
                className="relative h-full w-full rounded-full object-cover border-4 border-white/20 shadow-lg"
                loading="lazy"
              />
            </div>
            <div className="flex-1 space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-3xl md:text-4xl font-bold tracking-tight">{influencer.name}</h1>
                  <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-sm font-medium">Instagram Creator</span>
                </div>
                <p className="text-slate-400 mt-1 text-lg">@{influencer.username}</p>
              </div>
              <p className="text-slate-300 max-w-2xl">
                {aiProfileSummary}
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href={`https://www.instagram.com/${influencer.username}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500 text-slate-900 font-semibold shadow-lg shadow-emerald-500/30 hover:bg-emerald-400 transition"
                >
                  <span>View on Instagram</span>
                  <span aria-hidden>↗</span>
                </a>
                <button className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-white/10 text-slate-200 hover:border-emerald-400 transition">
                  <span>Share report</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Stats grid */}
        <section className="grid gap-4 md:grid-cols-3">
          {statCards.map((card) => (
            <div key={card.label} className="bg-slate-900/70 border border-white/5 rounded-2xl p-5 shadow-xl shadow-black/20">
              <p className="text-sm uppercase tracking-wide text-slate-400">{card.label}</p>
              <p className="mt-3 text-2xl font-semibold text-white">{card.value}</p>
              <p className="mt-2 text-xs text-slate-500">{card.hint}</p>
            </div>
          ))}
        </section>

        {(aiInsights.tags.length || aiInsights.objects.length || aiInsights.vibes.length || aiInsights.summaries.length) ? (
          <section className="grid lg:grid-cols-[1.4fr_1fr] gap-6">
            <div className="bg-slate-900/70 border border-emerald-500/20 rounded-3xl p-6 space-y-6 shadow-xl shadow-emerald-900/40">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-xl font-semibold text-emerald-200">Gemini creative intelligence</h2>
                <span className="text-xs uppercase tracking-wide text-emerald-300/80">AI-enriched view</span>
              </div>
              <div className="grid md:grid-cols-2 gap-5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-300 mb-2">Top creative tags</h3>
                  {aiInsights.tags.length ? (
                    <ul className="space-y-2 text-sm text-slate-200">
                      {aiInsights.tags.map(({ label, count }) => (
                        <li key={label} className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 text-xs">#{count}</span>
                          <span className="capitalize">{label}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-slate-500">Tags will populate after the next scrape.</p>
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-300 mb-2">Prominent objects</h3>
                  {aiInsights.objects.length ? (
                    <ul className="space-y-2 text-sm text-slate-200">
                      {aiInsights.objects.map(({ label, count }) => (
                        <li key={label} className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-xs text-slate-400">{count}×</span>
                          <span className="capitalize">{label}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-slate-500">Objects will appear once Gemini completes its scan.</p>
                  )}
                </div>
              </div>
              {aiInsights.vibes.length ? (
                <div>
                  <h3 className="text-sm font-semibold text-slate-300 mb-2">Dominant vibes</h3>
                  <div className="flex flex-wrap gap-2">
                    {aiInsights.vibes.map(({ label, count }) => (
                      <span key={label} className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-sm text-slate-200">
                        {label} · {count}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="bg-slate-900/70 border border-white/5 rounded-3xl p-6 space-y-4 shadow-xl shadow-black/30">
              <div>
                <h3 className="text-lg font-semibold text-white">AI narrative snapshots</h3>
                <p className="text-sm text-slate-400">Short summaries generated from Gemini across the latest media.</p>
              </div>
              {aiInsights.summaries.length ? (
                <ul className="space-y-3 text-sm text-slate-200">
                  {aiInsights.summaries.map((summary, idx) => (
                    <li key={`${summary}-${idx}`} className="p-3 rounded-2xl bg-slate-950/60 border border-white/5">
                      {summary}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">Summaries will appear after the next analysis run.</p>
              )}
            </div>
          </section>
        ) : null}

        <section className="grid lg:grid-cols-[2fr_1fr] gap-6">
          {/* Performance breakdown */}
          <div className="bg-slate-900/70 border border-white/5 rounded-2xl p-6 space-y-6 shadow-xl shadow-black/30">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Content performance</h2>
              <span className="text-sm text-slate-500">Last {posts.length} posts</span>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-400 mb-2">Audience interests</h3>
                <BarChart data={sortedCategories} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-400 mb-2">Quality indicators</h3>
                {qualityScores ? (
                  <div className="space-y-3">
                    {Object.entries(qualityScores).map(([label, value]) => (
                      <div key={label}>
                        <div className="flex justify-between text-xs uppercase tracking-wide text-slate-400 mb-1">
                          <span>{label}</span>
                          <span>{value}%</span>
                        </div>
                        <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-emerald-400 via-blue-500 to-purple-500" style={{ width: `${value}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">Not enough data yet.</p>
                )}
              </div>
            </div>

            {tagCloud.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-slate-400 mb-3">Trending tags</h3>
                <div className="flex flex-wrap gap-2">
                  {tagCloud.map(([tag, count]) => (
                    <span key={tag} className="px-3 py-1 rounded-full bg-white/5 text-slate-200 text-sm border border-white/10">
                      #{tag} · {count}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Summary sidebar */}
          <div className="bg-slate-900/70 border border-white/5 rounded-2xl p-6 space-y-6 shadow-xl shadow-black/30">
            <div>
              <h2 className="text-xl font-semibold">Rapid insights</h2>
              <p className="text-sm text-slate-500 mt-1">Snapshot of the audience and cadence.</p>
            </div>
            <ul className="space-y-4 text-sm text-slate-300">
              <li>• Average post reaches <strong>{formatNumber(averages.likes + averages.comments, { compact: true })}</strong> interactions.</li>
              <li>• Audience leans into <strong>{Object.keys(sortedCategories)[0] || 'mixed themes'}</strong>.</li>
              <li>• Reels currently generate <strong>{formatNumber(reels.reduce((sum, r) => sum + (r.views || 0), 0) / Math.max(reels.length, 1), { compact: true })}</strong> average views.</li>
              <li>• Last updated <strong>{influencer.lastComputedAt ? new Date(influencer.lastComputedAt).toLocaleString() : 'recently'}</strong>.</li>
            </ul>
          </div>
        </section>

        {/* Posts grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">Recent posts</h2>
            <span className="text-sm text-slate-500">Tap a tile to view on Instagram</span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {postsWithMedia.map((post) => (
              <a
                key={post._id || post.shortcode}
                href={post.postUrl}
                target="_blank"
                rel="noreferrer"
                className="group relative overflow-hidden rounded-3xl border border-white/5 bg-slate-900/60 shadow-xl shadow-black/30 hover:shadow-emerald-500/20 transition"
              >
                <div className="aspect-square bg-slate-800">
                  {post.mediaProxyUrl ? (
                    <img src={post.mediaProxyUrl} alt={post.caption || 'Instagram post'} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-slate-500">No media</div>
                  )}
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent opacity-0 group-hover:opacity-100 transition" />
                <div className="absolute bottom-0 left-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition">
                  <div className="rounded-2xl border border-white/10 bg-slate-950/75 p-3 space-y-3">
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-300/80">Image analysis</p>
                      <p className="text-sm font-semibold text-white leading-snug max-h-14 overflow-hidden">{post.caption || 'No caption provided'}</p>
                    </div>
                    <div className="space-y-2 text-xs text-slate-200">
                      <p className="leading-relaxed max-h-20 overflow-hidden">
                        {post.aiSummary ? `“${post.aiSummary}”` : 'AI summary arriving soon. We’ll highlight the creative angle once analysis completes.'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {post.aiVibe ? <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 uppercase tracking-wide">{post.aiVibe}</span> : null}
                        {(post.aiTags.length ? post.aiTags : post.tags || []).slice(0, 3).map((tag) => (
                          <span key={`post-${post._id || post.shortcode}-tag-${tag}`} className="px-2 py-0.5 rounded-full bg-white/10 text-slate-100">#{tag}</span>
                        ))}
                        {post.aiObjects.slice(0, 3).map((obj) => (
                          <span key={`post-${post._id || post.shortcode}-obj-${obj}`} className="px-2 py-0.5 rounded-full bg-slate-800/70 border border-white/10 text-slate-200 capitalize">{obj}</span>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2 text-[11px] text-slate-300">
                      <div className="flex items-center gap-3 uppercase tracking-wide text-slate-400">
                        <span>❤️ {post.likesFormatted}</span>
                        <span>💬 {post.commentsFormatted}</span>
                      </div>
                      {post.quality ? (
                        <div className="space-y-1">
                          {['lighting', 'appeal', 'consistency'].map((metric) => (
                            <div key={metric}>
                              <div className="flex justify-between text-[10px] uppercase tracking-wide text-slate-500">
                                <span>{metric}</span>
                                <span>{Math.round((post.quality?.[metric] ?? 0) * 100)}%</span>
                              </div>
                              <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                <div className="h-full bg-gradient-to-r from-emerald-400 via-blue-500 to-purple-500" style={{ width: `${Math.round((post.quality?.[metric] ?? 0) * 100)}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </section>

        {/* Reels strip */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">Reels spotlight</h2>
            <span className="text-sm text-slate-500">{reels.length} featured reels</span>
          </div>
          <div className="flex gap-5 overflow-x-auto pb-4 snap-x">
            {reelsWithMedia.map((reel) => (
              <a
                key={reel._id || reel.shortcode}
                href={reel.reelUrl}
                target="_blank"
                rel="noreferrer"
                className="snap-start min-w-[220px] max-w-[260px] bg-slate-900/70 border border-white/5 rounded-3xl overflow-hidden shadow-xl shadow-black/40 hover:border-emerald-400/50 transition group"
              >
                <div className="relative aspect-[9/16] bg-slate-800">
                  {reel.thumbnailProxyUrl ? (
                    <img src={reel.thumbnailProxyUrl} alt={reel.caption || 'Instagram reel'} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-slate-500">No thumbnail</div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent opacity-0 group-hover:opacity-100 transition" />
                  <div className="absolute bottom-0 left-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition">
                    <div className="rounded-2xl border border-white/10 bg-slate-950/80 p-3 space-y-3">
                      <div className="space-y-1">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-300/80">Video analysis</p>
                        <p className="text-sm font-semibold text-white leading-snug max-h-24 overflow-hidden">{reel.caption || 'No caption provided'}</p>
                      </div>
                      <div className="space-y-2 text-xs text-slate-200">
                        <p className="leading-relaxed max-h-20 overflow-hidden">
                          {reel.aiSummary ? `“${reel.aiSummary}”` : 'Gemini will surface a reel breakdown after the next scan.'}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {reel.aiVibe ? <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 uppercase tracking-wide">{reel.aiVibe}</span> : null}
                          {(reel.aiTags.length ? reel.aiTags : reel.tags || []).slice(0, 3).map((tag) => (
                            <span key={`reel-${reel._id || reel.shortcode}-tag-${tag}`} className="px-2 py-0.5 rounded-full bg-white/10 text-slate-100">#{tag}</span>
                          ))}
                          {reel.aiObjects.slice(0, 3).map((obj) => (
                            <span key={`reel-${reel._id || reel.shortcode}-obj-${obj}`} className="px-2 py-0.5 rounded-full bg-slate-800/70 border border-white/10 text-slate-200 capitalize">{obj}</span>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-2 text-[11px] text-slate-300">
                        <div className="flex items-center gap-3 uppercase tracking-wide text-slate-400">
                          <span>▶️ {reel.viewsFormatted}</span>
                          <span>❤️ {reel.likesFormatted}</span>
                          <span>💬 {reel.commentsFormatted}</span>
                        </div>
                        {reel.quality ? (
                          <div className="space-y-1">
                            {['lighting', 'appeal', 'consistency'].map((metric) => (
                              <div key={metric}>
                                <div className="flex justify-between text-[10px] uppercase tracking-wide text-slate-500">
                                  <span>{metric}</span>
                                  <span>{Math.round((reel.quality?.[metric] ?? 0) * 100)}%</span>
                                </div>
                                <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                  <div className="h-full bg-gradient-to-r from-emerald-400 via-blue-500 to-purple-500" style={{ width: `${Math.round((reel.quality?.[metric] ?? 0) * 100)}%` }} />
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}