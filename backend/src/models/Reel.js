import mongoose from 'mongoose'

const ReelSchema = new mongoose.Schema({
  influencer: { type: mongoose.Schema.Types.ObjectId, ref: 'Influencer', index: true },
  thumbnailUrl: { type: String, required: true },
  shortcode: { type: String },
  reelUrl: { type: String, unique: true, sparse: true },
  caption: { type: String },
  views: { type: Number, default: 0 },
  likes: { type: Number, default: 0 },
  comments: { type: Number, default: 0 },
  tags: [{ type: String }],
  vibe: { type: String },
  quality: {
    lighting: { type: Number, min: 0, max: 1 },
    appeal: { type: Number, min: 0, max: 1 },
    consistency: { type: Number, min: 0, max: 1 }
  },
  aiTags: [{ type: String }],
  aiObjects: [{ type: String }],
  aiSummary: { type: String },
  postedAt: { type: Date, default: Date.now }
}, { timestamps: true })

export default mongoose.model('Reel', ReelSchema)
