import mongoose from 'mongoose'

const InfluencerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  username: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
  profilePic: { type: String },
  followers: { type: Number, default: 0 },
  following: { type: Number, default: 0 },
  postsCount: { type: Number, default: 0 },
  averages: {
    likes: { type: Number, default: 0 },
    comments: { type: Number, default: 0 }
  },
  engagementRate: { type: Number, default: 0 },
  lastComputedAt: { type: Date }
}, { timestamps: true })

export default mongoose.model('Influencer', InfluencerSchema)
