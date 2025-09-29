import { Router } from 'express'
import { listReels } from '../controllers/reelController.js'

const router = Router()
router.get('/:username/reels', listReels)
export default router
