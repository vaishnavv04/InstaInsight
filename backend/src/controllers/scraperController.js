import { ingestInfluencer } from '../services/ingestService.js'

export async function scrapeAndIngest(req, res) {
  try {
    const { username } = req.params
    const force = req.query.force === '1' || req.query.force === 'true' || req.body?.force === true
    const cooldownMinutes = req.query.cooldownMinutes
      ? Number.parseInt(req.query.cooldownMinutes, 10)
      : undefined

    const result = await ingestInfluencer(username, {
      postsLimit: 12,
      reelsLimit: 6,
      force,
      cooldownMinutes
    })

    if (result.skipped) {
      return res.status(200).json({ ok: true, skipped: true, reason: 'cooldown', ...result })
    }

    res.json({ ok: true, skipped: false, username: result.influencer.username, ...result })
  } catch (err) {
    console.error(err)
    if (err?.name === 'IgExactUserNotFoundError' || err?.response?.body?.message === 'User not found') {
      return res.status(404).json({ error: 'Influencer not found or account is private' })
    }
    if (err?.message?.includes('IG_USERNAME')) {
      return res.status(400).json({ error: err.message })
    }
    if (err?.code === 'NO_MEDIA') {
      return res.status(404).json({ error: err.message })
    }
    res.status(502).json({ error: 'Instagram scraping failed', details: err?.message || err })
  }
}
