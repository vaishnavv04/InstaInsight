import { Router } from 'express'
import { getInfluencerProfile, upsertInfluencer, getAnalytics } from '../controllers/influencerController.js'

const router = Router()
router.get('/:username', getInfluencerProfile)
router.get('/:username/analytics', getAnalytics)
router.post('/', upsertInfluencer)
export default router
