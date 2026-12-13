import express from 'express';
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  listUsers,
  updateAnnouncement,
} from '../db/store';
import { requireAdmin, requireAuth, type AuthenticatedRequest } from '../middleware/auth';
import { sendAnnouncementNotificationEmail } from '../services/emailService';
import { announcementInputSchema, sanitizeText } from '../utils/validation';

const router = express.Router();

router.get('/', async (_req, res, next) => {
  try {
    const announcements = await listAnnouncements();
    res.json({ success: true, announcements });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = announcementInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid announcement data.',
      });
      return;
    }

    const announcement = await createAnnouncement({
      title: sanitizeText(parsed.data.title),
      message: sanitizeText(parsed.data.message),
      eventId: parsed.data.eventId || null,
      createdBy: req.user!.id,
    });

    const users = await listUsers();
    const studentEmails = users.filter((u) => u.role === 'student').map((u) => u.email);
    const emailStatus = await sendAnnouncementNotificationEmail({
      recipients: studentEmails,
      title: announcement.title,
      message: announcement.message,
    });

    res.status(201).json({
      success: true,
      announcement,
      emailStatus,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const parsed = announcementInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid announcement update.',
      });
      return;
    }

    const updated = await updateAnnouncement(String(req.params.id), {
      title: sanitizeText(parsed.data.title),
      message: sanitizeText(parsed.data.message),
      eventId: parsed.data.eventId || null,
    });

    if (!updated) {
      res.status(404).json({ success: false, message: 'Announcement not found.' });
      return;
    }

    res.json({ success: true, announcement: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const deleted = await deleteAnnouncement(String(req.params.id));
    if (!deleted) {
      res.status(404).json({ success: false, message: 'Announcement not found.' });
      return;
    }
    res.json({ success: true, message: 'Announcement deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
