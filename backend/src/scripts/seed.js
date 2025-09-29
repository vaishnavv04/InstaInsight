import dotenv from 'dotenv'
import mongoose from 'mongoose'
import Influencer from '../models/Influencer.js'
import Post from '../models/Post.js'
import Reel from '../models/Reel.js'

dotenv.config()

async function seed() {
  const uri = process.env.MONGODB_URI
  if (!uri) {
    console.error('MONGODB_URI missing')
    process.exit(1)
  }
  await mongoose.connect(uri)

  try {
    const username = 'demo_influencer'

    await Promise.all([
      Post.deleteMany({}),
      Reel.deleteMany({}),
      Influencer.deleteMany({ username })
    ])

    const influencer = await Influencer.create({
      name: 'Demo Influencer',
      username,
      profilePic: 'https://picsum.photos/200',
      followers: 120000,
      following: 350,
      postsCount: 500
    })

    const tagsPool = ['travel', 'food', 'fashion', 'fitness', 'tech', 'lifestyle']
    const vibes = ['casual', 'aesthetic', 'luxury', 'energetic']

    const posts = Array.from({ length: 10 }).map((_, i) => ({
      influencer: influencer._id,
      mediaUrl: `https://picsum.photos/seed/post${i}/600/600`,
      caption: `Demo post ${i + 1}`,
      likes: Math.floor(500 + Math.random() * 5000),
      comments: Math.floor(10 + Math.random() * 200),
      tags: [tagsPool[i % tagsPool.length]],
      vibe: vibes[i % vibes.length],
      quality: { lighting: Math.random(), appeal: Math.random(), consistency: Math.random() },
      postedAt: new Date(Date.now() - i * 86400000)
    }))

    const reels = Array.from({ length: 5 }).map((_, i) => ({
      influencer: influencer._id,
      thumbnailUrl: `https://picsum.photos/seed/reel${i}/600/600`,
      caption: `Demo reel ${i + 1}`,
      views: Math.floor(2000 + Math.random() * 20000),
      likes: Math.floor(200 + Math.random() * 3000),
      comments: Math.floor(5 + Math.random() * 150),
      tags: [tagsPool[(i + 2) % tagsPool.length]],
      vibe: vibes[(i + 1) % vibes.length],
      postedAt: new Date(Date.now() - i * 172800000)
    }))

    await Post.insertMany(posts)
    await Reel.insertMany(reels)

    const avgLikes = posts.reduce((s, p) => s + p.likes, 0) / posts.length
    const avgComments = posts.reduce((s, p) => s + p.comments, 0) / posts.length
    const engagementRate = ((avgLikes + avgComments) / influencer.followers) * 100

    influencer.averages = { likes: avgLikes, comments: avgComments }
    influencer.engagementRate = engagementRate
    influencer.lastComputedAt = new Date()
    await influencer.save()

    console.log('Seeded demo data for', username)
  } finally {
    await mongoose.disconnect()
  }
}

seed().catch((e) => { console.error(e); process.exit(1) })
