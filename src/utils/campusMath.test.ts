import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleCalendarLink,
  getAvailabilitySummary,
  getSeatFillPercentage,
} from './campusMath';

test('getSeatFillPercentage clamps between 0 and 100', () => {
  assert.equal(getSeatFillPercentage(25, 100), 25);
  assert.equal(getSeatFillPercentage(120, 100), 100);
  assert.equal(getSeatFillPercentage(10, 0), 0);
});

test('getAvailabilitySummary signals low seats, full capacity, and nominal availability', () => {
  assert.deepEqual(
    getAvailabilitySummary({ availableSeats: 0, maxParticipants: 100, status: 'upcoming' }),
    { label: 'Capacity Full', tone: 'closed' }
  );
  assert.deepEqual(
    getAvailabilitySummary({ availableSeats: 8, maxParticipants: 100, status: 'upcoming' }),
    { label: '8 seats left', tone: 'warning' }
  );
  assert.deepEqual(
    getAvailabilitySummary({ availableSeats: 60, maxParticipants: 100, status: 'upcoming' }),
    { label: '60 / 100 seats', tone: 'nominal' }
  );
});

test('buildGoogleCalendarLink includes event metadata', () => {
  const url = buildGoogleCalendarLink({
    title: 'Robotics Expo',
    description: 'Rover competition',
    venue: 'Lab 204',
    date: '2026-12-28',
    startTime: '10:30',
    endTime: '17:00',
  });
  assert.ok(url.includes('Robotics+Expo'));
  assert.ok(url.includes('20261228T103000%2F20261228T170000'));
});
