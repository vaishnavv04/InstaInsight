import Post from '../models/Post.js'
import Influencer from '../models/Influencer.js'

export async function listPosts(req, res) {
  try {
    const { username } = req.params
    const normalized = username.replace(/^@/, '').toLowerCase()
    const influencer = await Influencer.findOne({ username: normalized })
    if (!influencer) return res.status(404).json({ error: 'Influencer not found' })
    const posts = await Post.find({ influencer: influencer._id }).sort({ postedAt: -1 }).limit(20)
    res.json(posts)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
}
