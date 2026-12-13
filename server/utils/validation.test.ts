import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleCalendarUrl,
  computeAvailableSeats,
  isRegistrationOpen,
  isSafeUrl,
  registerSchema,
  sanitizeText,
} from './validation';

test('computeAvailableSeats never returns negative capacity', () => {
  assert.equal(computeAvailableSeats(100, 42), 58);
  assert.equal(computeAvailableSeats(50, 50), 0);
  assert.equal(computeAvailableSeats(50, 65), 0);
});

test('isRegistrationOpen checks status, deadline, and capacity', () => {
  const futureNow = new Date('2026-01-01T10:00:00Z');
  assert.deepEqual(
    isRegistrationOpen({
      status: 'upcoming',
      registrationDeadline: '2026-12-20',
      maxParticipants: 100,
      registeredCount: 10,
      now: futureNow,
    }),
    { open: true }
  );

  assert.deepEqual(
    isRegistrationOpen({
      status: 'upcoming',
      registrationDeadline: '2026-12-20',
      maxParticipants: 10,
      registeredCount: 10,
      now: futureNow,
    }),
    { open: false, reason: 'Capacity full' }
  );

  assert.deepEqual(
    isRegistrationOpen({
      status: 'cancelled',
      registrationDeadline: '2026-12-20',
      maxParticipants: 100,
      registeredCount: 10,
      now: futureNow,
    }),
    { open: false, reason: 'Event cancelled' }
  );

  assert.deepEqual(
    isRegistrationOpen({
      status: 'upcoming',
      registrationDeadline: '2025-12-01',
      maxParticipants: 100,
      registeredCount: 10,
      now: futureNow,
    }),
    { open: false, reason: 'Registration deadline passed' }
  );
});

test('isSafeUrl rejects javascript: and protocol-relative URLs', () => {
  assert.equal(isSafeUrl('https://res.cloudinary.com/demo/image.jpg'), true);
  assert.equal(isSafeUrl('/src/assets/images/poster.jpg'), true);
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUrl('//evil.example.com/a.jpg'), false);
});

test('sanitizeText strips angle brackets cleanly', () => {
  assert.equal(sanitizeText('  <b>Hackathon</b>  '), 'bHackathon/b');
});

test('registerSchema rejects short passwords and invalid emails', () => {
  const invalid = registerSchema.safeParse({
    name: 'A',
    email: 'not-an-email',
    rollNumber: 'CS01',
    department: 'CSE',
    academicYear: '2nd Year',
    password: '123',
  });
  assert.equal(invalid.success, false);

  const valid = registerSchema.safeParse({
    name: 'Maya Patel',
    email: 'maya@university.edu',
    rollNumber: 'CS2024018',
    department: 'Computer Science',
    academicYear: '3rd Year',
    password: 'StrongPassword123',
  });
  assert.equal(valid.success, true);
});

test('buildGoogleCalendarUrl formats dates and venue query parameters', () => {
  const url = buildGoogleCalendarUrl({
    title: 'AetherHack 2026',
    description: 'Annual college hackathon',
    venue: 'Innovation Commons',
    date: '2026-12-20',
    startTime: '09:00',
    endTime: '18:00',
  });
  assert.ok(url.startsWith('https://calendar.google.com/calendar/render?'));
  assert.ok(url.includes('dates=20261220T090000%2F20261220T180000'));
  assert.ok(url.includes('location=Innovation+Commons'));
});
