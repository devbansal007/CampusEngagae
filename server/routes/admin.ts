import express from 'express';
import { getIntegrationStatus } from '../config/env';
import { getActiveDbMode, getAdminAnalytics, listUsers } from '../db/store';
import { requireAdmin, requireAuth } from '../middleware/auth';

const router = express.Router();

router.use(requireAuth, requireAdmin);

router.get('/dashboard', async (_req, res, next) => {
  try {
    const analytics = await getAdminAnalytics();
    res.json({
      success: true,
      ...analytics,
      integrations: getIntegrationStatus(getActiveDbMode()),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const users = await listUsers(search);
    res.json({ success: true, users });
  } catch (err) {
    next(err);
  }
});

router.get('/analytics', async (_req, res, next) => {
  try {
    const analytics = await getAdminAnalytics();
    res.json({ success: true, ...analytics });
  } catch (err) {
    next(err);
  }
});

export default router;
