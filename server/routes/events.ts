import express from 'express';
import multer from 'multer';
import {
  createEvent,
  deleteEvent,
  getEventById,
  listEvents,
  updateEvent,
} from '../db/store';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { uploadPosterAsset } from '../services/cloudinaryService';
import {
  EVENT_CATEGORIES,
  eventInputSchema,
  isSafeUrl,
  sanitizeText,
} from '../utils/validation';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const availability =
      req.query.availability === 'available' || req.query.availability === 'full'
        ? req.query.availability
        : 'all';
    const pricing =
      req.query.pricing === 'free' || req.query.pricing === 'paid' ? req.query.pricing : 'all';
    const featured =
      req.query.featured === 'true' ? true : req.query.featured === 'false' ? false : undefined;
    const sort =
      req.query.sort === 'date-desc' || req.query.sort === 'popular' ? req.query.sort : 'date-asc';
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 12);

    const result = await listEvents({
      search,
      category,
      date,
      availability,
      pricing,
      featured,
      sort,
      page,
      limit,
    });

    res.json({
      success: true,
      categories: EVENT_CATEGORIES,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const event = await getEventById(req.params.id);
    if (!event) {
      res.status(404).json({ success: false, message: 'Event not found.' });
      return;
    }
    res.json({ success: true, event });
  } catch (err) {
    next(err);
  }
});

router.post('/upload-poster', requireAuth, requireAdmin, upload.single('poster'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, message: 'Please attach an image file (JPG, PNG, or WebP).' });
      return;
    }
    const result = await uploadPosterAsset({
      buffer: req.file.buffer,
      mimetype: req.file.mimetype,
      originalname: req.file.originalname,
    });
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    if ((err as Error).message === 'UNSUPPORTED_FILE_TYPE') {
      res.status(400).json({ success: false, message: 'Unsupported file format. Use JPG, PNG, or WebP.' });
      return;
    }
    next(err);
  }
});

router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const parsed = eventInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid event data.',
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    if (!isSafeUrl(parsed.data.posterUrl)) {
      res.status(400).json({ success: false, message: 'Poster URL must be an http(s) URL or relative path.' });
      return;
    }

    const created = await createEvent({
      ...parsed.data,
      title: sanitizeText(parsed.data.title),
      description: sanitizeText(parsed.data.description),
      venue: sanitizeText(parsed.data.venue),
      organizer: sanitizeText(parsed.data.organizer),
      rules: parsed.data.rules.map(sanitizeText),
    });

    res.status(201).json({ success: true, event: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const parsed = eventInputSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid event update payload.',
      });
      return;
    }

    if (parsed.data.posterUrl && !isSafeUrl(parsed.data.posterUrl)) {
      res.status(400).json({ success: false, message: 'Invalid poster URL.' });
      return;
    }

    const updates: Record<string, unknown> = { ...parsed.data };
    if (typeof parsed.data.title === 'string') updates.title = sanitizeText(parsed.data.title);
    if (typeof parsed.data.description === 'string') updates.description = sanitizeText(parsed.data.description);
    if (typeof parsed.data.venue === 'string') updates.venue = sanitizeText(parsed.data.venue);
    if (typeof parsed.data.organizer === 'string') updates.organizer = sanitizeText(parsed.data.organizer);
    if (Array.isArray(parsed.data.rules)) updates.rules = parsed.data.rules.map(sanitizeText);

    const updated = await updateEvent(req.params.id, updates);
    if (!updated) {
      res.status(404).json({ success: false, message: 'Event not found.' });
      return;
    }

    res.json({ success: true, event: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const deleted = await deleteEvent(req.params.id);
    if (!deleted) {
      res.status(404).json({ success: false, message: 'Event not found.' });
      return;
    }
    res.json({ success: true, message: 'Event deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
