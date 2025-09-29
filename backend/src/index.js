import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import healthRouter from './routes/health.js'
import influencersRouter from './routes/influencer.js'
import postsRouter from './routes/posts.js'
import reelsRouter from './routes/reels.js'
import scraperRouter from './routes/scraper.js'
import mediaRouter from './routes/media.js'
import { connectToDatabase } from './config/db.js'
import { ingestInfluencer } from './services/ingestService.js'

dotenv.config()
const app = express()
app.use(cors())
app.use(express.json())

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason)
})

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error)
})

app.get('/', (req, res) => {
  res.json({
    ok: true,
    service: 'InstaInsight API',
    uptimeSeconds: Number(process.uptime().toFixed(0)),
    timestamp: new Date().toISOString()
  })
})

app.use('/api', healthRouter)
app.use('/api/influencers', influencersRouter)
app.use('/api', postsRouter)
app.use('/api', reelsRouter)
app.use('/api/scrape', scraperRouter)
app.use('/api/media', mediaRouter)

const port = process.env.PORT || 8000
const mongoUri = process.env.MONGODB_URI

async function bootstrapInfluencer(username) {
  const label = username.startsWith('@') ? username : `@${username}`
  console.log(`Bootstrapping influencer data for ${label}`)
  try {
    const result = await ingestInfluencer(username)
    if (result?.skipped) {
      const waitUntil = result.nextEligibleAt ? `cooldown until ${result.nextEligibleAt.toISOString()}` : 'cooldown active'
      console.log(`Initial scrape for ${label} skipped (${waitUntil})`)
    } else {
      console.log(`Initial scrape for ${label} completed with ${result.counts?.posts ?? 0} posts and ${result.counts?.reels ?? 0} reels`)
    }
  } catch (err) {
    console.error(`Initial scrape for ${label} failed:`, err?.message || err)
  }
}

async function start() {
  let dbConnected = false
  try {
    if (mongoUri) {
      await connectToDatabase(mongoUri)
      dbConnected = true
    } else {
      console.warn('MONGODB_URI not provided; starting server without DB connection')
    }
  } catch (err) {
    console.warn('MongoDB connection failed; continuing without DB. Error:', err?.message || err)
  }

  const server = app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`)
  })

  server.on('error', (err) => {
    console.error('HTTP server failed:', err?.message || err)
  })

  const targetUsername = process.env.IG_TARGET_USERNAME || process.env.DEFAULT_INFLUENCER_USERNAME
  if (dbConnected && targetUsername) {
    const label = targetUsername.startsWith('@') ? targetUsername : `@${targetUsername}`
    console.log(`Scheduling initial scrape for ${label}`)
    setImmediate(() => {
      bootstrapInfluencer(targetUsername)
    })
  } else if (targetUsername && !dbConnected) {
    console.warn('Skipping initial scrape because database is not connected')
  } else if (!targetUsername) {
    console.log('No IG target username configured; awaiting manual scrape requests')
  }
}

start()
