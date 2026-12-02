import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { getDashboard } from '../services/dashboard.js';

const router = Router();

router.get('/', authenticate, requireRole('dispatcher'), async (req, res, next) => {
  try { res.json(await getDashboard(req.user)); } catch (err) { next(err); }
});

export default router;