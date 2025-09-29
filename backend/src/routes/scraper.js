import { Router } from 'express'
import { scrapeAndIngest } from '../controllers/scraperController.js'

const router = Router()
router.post('/:username', scrapeAndIngest)
export default router
