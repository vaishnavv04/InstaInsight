import { Router } from 'express'
import { listPosts } from '../controllers/postController.js'

const router = Router()
router.get('/:username/posts', listPosts)
export default router
