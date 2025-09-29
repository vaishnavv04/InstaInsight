import Influencer from '../models/Influencer.js'
import Post from '../models/Post.js'
import Reel from '../models/Reel.js'

export async function getInfluencerProfile(req, res) {
  try {
    const { username } = req.params
    const normalized = username.replace(/^@/, '').toLowerCase()
    const influencer = await Influencer.findOne({ username: normalized })
    if (!influencer) return res.status(404).json({ error: 'Influencer not found' })

    const [posts, reels] = await Promise.all([
      Post.find({ influencer: influencer._id }).sort({ postedAt: -1 }).limit(10),
      Reel.find({ influencer: influencer._id }).sort({ postedAt: -1 }).limit(5)
    ])

    return res.json({ influencer, posts, reels })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
}

export async function upsertInfluencer(req, res) {
  try {
    const data = req.body
    const influencer = await Influencer.findOneAndUpdate(
      { username: data.username },
      { $set: data },
      { new: true, upsert: true }
    )
    res.json(influencer)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
}

export async function getAnalytics(req, res) {
  try {
    const { username } = req.params
    const normalized = username.replace(/^@/, '').toLowerCase()
    const influencer = await Influencer.findOne({ username: normalized })
    if (!influencer) return res.status(404).json({ error: 'Influencer not found' })

    const posts = await Post.find({ influencer: influencer._id })
    const reels = await Reel.find({ influencer: influencer._id })

    const postCount = posts.length || 1
    const avgLikes = posts.reduce((s, p) => s + (p.likes || 0), 0) / postCount
    const avgComments = posts.reduce((s, p) => s + (p.comments || 0), 0) / postCount

    const followers = influencer.followers || 0
    const engagementRate = followers > 0 ? ((avgLikes + avgComments) / followers) * 100 : 0

    const categories = {}
    posts.forEach(p => (p.tags || []).forEach(t => { categories[t] = (categories[t] || 0) + 1 }))

    res.json({
      averages: { likes: avgLikes, comments: avgComments },
      engagementRate,
      totals: { posts: posts.length, reels: reels.length, followers },
      categories
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
}
