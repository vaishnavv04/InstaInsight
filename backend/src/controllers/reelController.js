import Reel from '../models/Reel.js'
import Influencer from '../models/Influencer.js'

export async function listReels(req, res) {
  try {
    const { username } = req.params
    const normalized = username.replace(/^@/, '').toLowerCase()
    const influencer = await Influencer.findOne({ username: normalized })
    if (!influencer) return res.status(404).json({ error: 'Influencer not found' })
    const reels = await Reel.find({ influencer: influencer._id }).sort({ postedAt: -1 }).limit(20)
    res.json(reels)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
}
