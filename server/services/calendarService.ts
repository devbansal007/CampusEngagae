import { buildGoogleCalendarUrl } from '../utils/validation';

export function generateIcsContent(event: {
  id: string;
  title: string;
  description: string;
  venue: string;
  date: string;
  startTime: string;
  endTime: string;
  organizer: string;
}): string {
  const compactDate = event.date.replace(/-/g, '');
  const dtStart = `${compactDate}T${event.startTime.replace(/:/g, '')}00`;
  const dtEnd = `${compactDate}T${event.endTime.replace(/:/g, '')}00`;
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

  const escapeIcs = (str: string) =>
    str.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CampusConnect//College Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.id}@campusconnect.edu`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(event.description)}`,
    `LOCATION:${escapeIcs(event.venue)}`,
    `ORGANIZER;CN=${escapeIcs(event.organizer)}:MAILTO:events@campusconnect.edu`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export { buildGoogleCalendarUrl };
