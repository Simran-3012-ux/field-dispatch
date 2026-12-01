import { Router } from 'express';
import User from '../models/User.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/technicians', authenticate, requireRole('dispatcher'), async (req, res, next) => {
  try {
    const techs = await User.find({ role: 'technician' }).select('name email').sort('name');
    res.json({ technicians: techs });
  } catch (err) { next(err); }
});

export default router;