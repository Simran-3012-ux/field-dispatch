import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { listAlerts, countAlerts, dismissAlert } from '../services/alerts.js';

const router = Router();
router.use(authenticate);

// Full list + count (the alerts page)
router.get('/', async (req, res, next) => {
  try { res.json(await listAlerts(req.user)); } catch (err) { next(err); }
});

// Count only (cheap, for the badge in the navigation)
router.get('/count', async (req, res, next) => {
  try { res.json({ count: await countAlerts(req.user) }); } catch (err) { next(err); }
});

// Dismiss (dispatcher only)
router.post('/:jobId/dismiss', requireRole('dispatcher'), async (req, res, next) => {
  try {
    const job = await dismissAlert(req.params.jobId, req.user);
    res.json({ ok: true, jobId: job._id });
  } catch (err) { next(err); }
});

export default router;