import express from 'express';
import { z } from 'zod';
import {
  cancelRegistration,
  getRegistrationById,
  listEventRegistrations,
  listMyRegistrations,
  registerForEvent,
} from '../db/store';
import { requireAdmin, requireAuth, type AuthenticatedRequest } from '../middleware/auth';
import { buildGoogleCalendarUrl, generateIcsContent } from '../services/calendarService';
import { sendRegistrationConfirmationEmail } from '../services/emailService';

const router = express.Router();

router.post('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z.object({ eventId: z.string().min(1, 'Event ID is required') }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Valid eventId is required.' });
      return;
    }

    const { registration, event } = await registerForEvent(req.user!.id, parsed.data.eventId);

    const emailStatus = await sendRegistrationConfirmationEmail({
      to: req.user!.email,
      studentName: req.user!.name,
      eventTitle: event.title,
      eventDate: event.date,
      startTime: event.startTime,
      venue: event.venue,
    });

    res.status(201).json({
      success: true,
      registration,
      event,
      googleCalendarUrl: buildGoogleCalendarUrl(event),
      emailStatus,
    });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === 'ALREADY_REGISTERED') {
      res.status(409).json({ success: false, message: 'You are already registered for this event.' });
      return;
    }
    if (msg === 'CAPACITY_FULL') {
      res.status(409).json({ success: false, message: 'This event has reached maximum participant capacity.' });
      return;
    }
    if (msg === 'REGISTRATION_CLOSED') {
      res.status(400).json({ success: false, message: 'Registration is closed for this event.' });
      return;
    }
    if (msg === 'EVENT_NOT_FOUND' || msg === 'INVALID_ID') {
      res.status(404).json({ success: false, message: 'Event not found.' });
      return;
    }
    next(err);
  }
});

router.get('/my', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const registrations = await listMyRegistrations(req.user!.id);
    const enriched = registrations.map((r) => ({
      ...r,
      googleCalendarUrl: r.event ? buildGoogleCalendarUrl(r.event) : null,
    }));
    res.json({ success: true, registrations: enriched });
  } catch (err) {
    next(err);
  }
});

router.get('/event/:eventId', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const registrations = await listEventRegistrations(String(req.params.eventId));
    res.json({ success: true, registrations });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/ics', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const reg = await getRegistrationById(String(req.params.id));
    if (!reg || !reg.event) {
      res.status(404).json({ success: false, message: 'Registration not found.' });
      return;
    }
    if (req.user!.role !== 'admin' && reg.studentId !== req.user!.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const ics = generateIcsContent(reg.event);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="campusconnect-${reg.event.id}.ics"`);
    res.send(ics);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await cancelRegistration(String(req.params.id), {
      id: req.user!.id,
      role: req.user!.role,
    });
    res.json({
      success: true,
      message: 'Registration cancelled.',
      registration: result.cancelled,
      event: result.event,
    });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === 'NOT_FOUND') {
      res.status(404).json({ success: false, message: 'Registration not found.' });
      return;
    }
    if (msg === 'FORBIDDEN') {
      res.status(403).json({ success: false, message: 'You can only cancel your own registrations.' });
      return;
    }
    if (msg === 'ALREADY_CANCELLED') {
      res.status(400).json({ success: false, message: 'Registration is already cancelled.' });
      return;
    }
    if (msg === 'CANNOT_CANCEL_COMPLETED') {
      res.status(400).json({ success: false, message: 'Completed event registrations cannot be cancelled.' });
      return;
    }
    next(err);
  }
});

export default router;
