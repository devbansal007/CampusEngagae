export type EventCategory =
  | 'Technical'
  | 'Hackathons'
  | 'Cultural'
  | 'Sports'
  | 'Workshops'
  | 'Seminars'
  | 'Entrepreneurship'
  | 'Music and Entertainment';

export const EVENT_CATEGORIES: EventCategory[] = [
  'Technical',
  'Hackathons',
  'Cultural',
  'Sports',
  'Workshops',
  'Seminars',
  'Entrepreneurship',
  'Music and Entertainment',
];

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  posterUrl: string;
  date: string;
  startTime: string;
  endTime: string;
  venue: string;
  registrationDeadline: string;
  maxParticipants: number;
  registeredCount: number;
  availableSeats: number;
  organizer: string;
  fee: number;
  featured: boolean;
  rules: string[];
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  rollNumber: string;
  department: string;
  academicYear: string;
  role: 'student' | 'admin';
  createdAt: string;
}

export interface RegistrationItem {
  id: string;
  studentId: string;
  eventId: string;
  registrationDate: string;
  status: 'confirmed' | 'cancelled';
  googleCalendarUrl?: string | null;
  event?: CampusEvent | null;
  student?: UserProfile | null;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  eventId: string | null;
  eventTitle?: string | null;
  createdBy: string;
  publishedAt: string;
}

export function formatEventDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimeRange(start: string, end: string): string {
  return `${start} – ${end}`;
}

export function getSeatFillPercentage(registeredCount: number, maxParticipants: number): number {
  if (maxParticipants <= 0) return 0;
  return Math.min(100, Math.round((registeredCount / maxParticipants) * 100));
}

export function getAvailabilitySummary(event: Pick<CampusEvent, 'availableSeats' | 'maxParticipants' | 'status'>): {
  label: string;
  tone: 'nominal' | 'warning' | 'closed';
} {
  if (event.status === 'cancelled') return { label: 'Cancelled', tone: 'closed' };
  if (event.status === 'completed') return { label: 'Completed', tone: 'closed' };
  if (event.availableSeats <= 0) return { label: 'Capacity Full', tone: 'closed' };
  const ratio = event.maxParticipants > 0 ? event.availableSeats / event.maxParticipants : 1;
  if (ratio <= 0.15 || event.availableSeats <= 10) {
    return { label: `${event.availableSeats} seats left`, tone: 'warning' };
  }
  return { label: `${event.availableSeats} / ${event.maxParticipants} seats`, tone: 'nominal' };
}

export function buildGoogleCalendarLink(event: Pick<CampusEvent, 'title' | 'description' | 'venue' | 'date' | 'startTime' | 'endTime'>): string {
  const compactDate = event.date.replace(/-/g, '');
  const start = `${compactDate}T${event.startTime.replace(/:/g, '')}00`;
  const end = `${compactDate}T${event.endTime.replace(/:/g, '')}00`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${start}/${end}`,
    details: event.description.slice(0, 800),
    location: event.venue,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
