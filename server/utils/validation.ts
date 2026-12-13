import { z } from 'zod';

export const EVENT_CATEGORIES = [
  'Technical',
  'Hackathons',
  'Cultural',
  'Sports',
  'Workshops',
  'Seminars',
  'Entrepreneurship',
  'Music and Entertainment',
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const EVENT_STATUSES = ['upcoming', 'ongoing', 'completed', 'cancelled'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const ACADEMIC_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'] as const;

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid college email address').toLowerCase(),
  rollNumber: z.string().trim().min(3, 'Roll number is required').max(32),
  department: z.string().trim().min(2, 'Department is required').max(64),
  academicYear: z.string().trim().min(2, 'Academic year is required').max(32),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  rollNumber: z.string().trim().min(3, 'Roll number is required').max(32),
  department: z.string().trim().min(2, 'Department is required').max(64),
  academicYear: z.string().trim().min(2, 'Academic year is required').max(32),
});

export const eventInputSchema = z.object({
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(140),
  description: z.string().trim().min(20, 'Description must be at least 20 characters').max(4000),
  category: z.enum(EVENT_CATEGORIES),
  posterUrl: z.string().trim().min(1, 'Poster URL is required'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Start time must be HH:MM'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'End time must be HH:MM'),
  venue: z.string().trim().min(2, 'Venue is required').max(160),
  registrationDeadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Deadline must be YYYY-MM-DD'),
  maxParticipants: z.coerce.number().int().min(1, 'Capacity must be at least 1').max(50000),
  organizer: z.string().trim().min(2, 'Organizer is required').max(120),
  fee: z.coerce.number().min(0).max(50000).default(0),
  featured: z.coerce.boolean().optional().default(false),
  rules: z.array(z.string().trim().min(1)).optional().default([]),
  status: z.enum(EVENT_STATUSES).optional().default('upcoming'),
});

export const announcementInputSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(2000),
  eventId: z.string().trim().optional().nullable(),
});

export function sanitizeText(value: string): string {
  return value.replace(/[<>]/g, '').trim();
}

export function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function computeAvailableSeats(maxParticipants: number, registeredCount: number): number {
  return Math.max(0, maxParticipants - registeredCount);
}

export function isRegistrationOpen(params: {
  status: string;
  registrationDeadline: string;
  maxParticipants: number;
  registeredCount: number;
  now?: Date;
}): { open: boolean; reason?: string } {
  const now = params.now || new Date();
  if (params.status === 'cancelled') {
    return { open: false, reason: 'Event cancelled' };
  }
  if (params.status === 'completed') {
    return { open: false, reason: 'Event completed' };
  }
  const deadlineEnd = new Date(`${params.registrationDeadline}T23:59:59`);
  if (!Number.isNaN(deadlineEnd.getTime()) && now > deadlineEnd) {
    return { open: false, reason: 'Registration deadline passed' };
  }
  if (computeAvailableSeats(params.maxParticipants, params.registeredCount) <= 0) {
    return { open: false, reason: 'Capacity full' };
  }
  return { open: true };
}

export function buildGoogleCalendarUrl(event: {
  title: string;
  description: string;
  venue: string;
  date: string;
  startTime: string;
  endTime: string;
}): string {
  const compactDate = event.date.replace(/-/g, '');
  const startCompact = `${compactDate}T${event.startTime.replace(/:/g, '')}00`;
  const endCompact = `${compactDate}T${event.endTime.replace(/:/g, '')}00`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${startCompact}/${endCompact}`,
    details: event.description.slice(0, 800),
    location: event.venue,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
