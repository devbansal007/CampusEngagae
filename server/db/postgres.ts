import crypto from 'crypto';
import { Pool } from 'pg';
import { env } from '../config/env';
import {
  computeAvailableSeats,
  isRegistrationOpen,
  type EventCategory,
  type EventStatus,
} from '../utils/validation';
import { getSeedEvents } from './seedData';
import type {
  AnnouncementRecord,
  EventRecord,
  RegistrationRecord,
  UserRecord,
} from './store';

let pool: Pool | null = null;

function getPool(): Pool {
  if (!pool) {
    throw new Error('PostgreSQL pool is not initialized.');
  }
  return pool;
}

function mapPgUser(row: any): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    rollNumber: row.roll_number,
    department: row.department,
    academicYear: row.academic_year,
    role: row.role,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function mapPgEvent(row: any): EventRecord {
  const registeredCount = Number(row.registered_count || 0);
  const maxParticipants = Number(row.max_participants);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category as EventCategory,
    posterUrl: row.poster_url,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    venue: row.venue,
    registrationDeadline: row.registration_deadline,
    maxParticipants,
    registeredCount,
    availableSeats: computeAvailableSeats(maxParticipants, registeredCount),
    organizer: row.organizer,
    fee: Number(row.fee || 0),
    featured: Boolean(row.featured),
    rules: Array.isArray(row.rules) ? row.rules : [],
    status: row.status as EventStatus,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

async function connectPgPool(useSsl: boolean): Promise<{ candidatePool: Pool; client: import('pg').PoolClient }> {
  const candidatePool = new Pool({
    connectionString: env.databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    max: 10,
    connectionTimeoutMillis: 8000,
  });
  try {
    const client = await candidatePool.connect();
    return { candidatePool, client };
  } catch (err) {
    await candidatePool.end().catch(() => undefined);
    throw err;
  }
}

export async function initPostgres(): Promise<boolean> {
  if (!env.databaseUrl) return false;

  const isRenderInternal = /^postgres(ql)?:\/\/[^@]+@dpg-[^./]+(:\d+)?\//i.test(env.databaseUrl);
  const preferSsl =
    !isRenderInternal &&
    (env.databaseUrl.includes('render.com') ||
      env.databaseUrl.includes('sslmode=require') ||
      (env.nodeEnv === 'production' &&
        !env.databaseUrl.includes('localhost') &&
        !env.databaseUrl.includes('127.0.0.1')));

  let candidatePool: Pool | null = null;
  let client: import('pg').PoolClient | null = null;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const conn = await connectPgPool(preferSsl);
      candidatePool = conn.candidatePool;
      client = conn.client;
      break;
    } catch (err) {
      lastError = err;
      const msg = (err as Error)?.message || '';
      if (preferSsl && /does not support SSL/i.test(msg)) {
        try {
          const fallbackConn = await connectPgPool(false);
          candidatePool = fallbackConn.candidatePool;
          client = fallbackConn.client;
          break;
        } catch (fallbackErr) {
          lastError = fallbackErr;
        }
      }
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }

  if (!candidatePool || !client) {
    throw lastError instanceof Error ? lastError : new Error('Could not connect to PostgreSQL.');
  }

  // Verify connectivity and create schema
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        roll_number TEXT NOT NULL UNIQUE,
        department TEXT NOT NULL,
        academic_year TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('student', 'admin')) DEFAULT 'student',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL,
        poster_url TEXT NOT NULL,
        date TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        venue TEXT NOT NULL,
        registration_deadline TEXT NOT NULL,
        max_participants INTEGER NOT NULL CHECK (max_participants >= 1),
        registered_count INTEGER NOT NULL DEFAULT 0 CHECK (registered_count >= 0),
        organizer TEXT NOT NULL,
        fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
        featured BOOLEAN NOT NULL DEFAULT FALSE,
        rules JSONB NOT NULL DEFAULT '[]'::jsonb,
        status TEXT NOT NULL DEFAULT 'upcoming',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS registrations (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        registration_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        status TEXT NOT NULL CHECK (status IN ('confirmed', 'cancelled')) DEFAULT 'confirmed'
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_confirmed_registration
        ON registrations (student_id, event_id)
        WHERE status = 'confirmed';

      CREATE TABLE IF NOT EXISTS announcements (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
        created_by TEXT NOT NULL,
        published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS password_resets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        used BOOLEAN NOT NULL DEFAULT FALSE
      );
    `);

    const countRes = await client.query('SELECT COUNT(*)::int AS cnt FROM events');
    if (countRes.rows[0].cnt === 0) {
      const seedEvents = getSeedEvents();
      let firstEventId: string | null = null;
      for (const ev of seedEvents) {
        const id = crypto.randomUUID();
        if (!firstEventId) firstEventId = id;
        await client.query(
          `INSERT INTO events (
            id, title, description, category, poster_url, date, start_time, end_time,
            venue, registration_deadline, max_participants, registered_count,
            organizer, fee, featured, rules, status
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0,$12,$13,$14,$15::jsonb,$16)`,
          [
            id,
            ev.title,
            ev.description,
            ev.category,
            ev.posterUrl,
            ev.date,
            ev.startTime,
            ev.endTime,
            ev.venue,
            ev.registrationDeadline,
            ev.maxParticipants,
            ev.organizer,
            ev.fee,
            ev.featured,
            JSON.stringify(ev.rules),
            ev.status,
          ]
        );
      }

      if (firstEventId) {
        await client.query(
          `INSERT INTO announcements (id, title, message, event_id, created_by, published_at)
           VALUES ($1,$2,$3,$4,'system',NOW()), ($5,$6,$7,$4,'system',NOW() - INTERVAL '1 day')`,
          [
            crypto.randomUUID(),
            'Spring Semester Event Schedule Published',
            'Registrations are now open across Hackathons, Robotics, Cultural Night, and Venture Pitch Finals. Reserve your seats before departmental quotas close.',
            firstEventId,
            crypto.randomUUID(),
            'AetherHack 2026 Hardware Kits Check-In',
            'Registered hackathon teams may pick up microcontroller and sensor kits starting at 08:30 AM in Turing Innovation Commons.',
          ]
        );
      }
    }
  } finally {
    client.release();
  }

  pool = candidatePool;
  return true;
}

export async function pgHasAdminUser(): Promise<boolean> {
  const res = await getPool().query("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1");
  return (res.rowCount || 0) > 0;
}

export async function pgFindUserByEmail(email: string): Promise<UserRecord | null> {
  const res = await getPool().query('SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [
    email.trim(),
  ]);
  return res.rows[0] ? mapPgUser(res.rows[0]) : null;
}

export async function pgFindUserByRollNumber(rollNumber: string): Promise<UserRecord | null> {
  const res = await getPool().query(
    'SELECT * FROM users WHERE UPPER(roll_number) = UPPER($1) LIMIT 1',
    [rollNumber.trim()]
  );
  return res.rows[0] ? mapPgUser(res.rows[0]) : null;
}

export async function pgFindUserById(id: string): Promise<UserRecord | null> {
  const res = await getPool().query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
  return res.rows[0] ? mapPgUser(res.rows[0]) : null;
}

export async function pgCreateUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  rollNumber: string;
  department: string;
  academicYear: string;
  role: 'student' | 'admin';
}): Promise<UserRecord> {
  const id = crypto.randomUUID();
  try {
    const res = await getPool().query(
      `INSERT INTO users (id, name, email, password_hash, roll_number, department, academic_year, role)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        id,
        input.name,
        input.email.toLowerCase(),
        input.passwordHash,
        input.rollNumber,
        input.department,
        input.academicYear,
        input.role,
      ]
    );
    return mapPgUser(res.rows[0]);
  } catch (err: any) {
    if (err?.code === '23505') {
      const detail = String(err.detail || '');
      if (detail.includes('roll_number')) throw new Error('ROLL_EXISTS');
      throw new Error('EMAIL_EXISTS');
    }
    throw err;
  }
}

export async function pgUpdateUserProfile(
  id: string,
  updates: { name: string; rollNumber: string; department: string; academicYear: string }
): Promise<UserRecord | null> {
  try {
    const res = await getPool().query(
      `UPDATE users
       SET name = $2, roll_number = $3, department = $4, academic_year = $5
       WHERE id = $1
       RETURNING *`,
      [id, updates.name, updates.rollNumber, updates.department, updates.academicYear]
    );
    return res.rows[0] ? mapPgUser(res.rows[0]) : null;
  } catch (err: any) {
    if (err?.code === '23505') throw new Error('ROLL_EXISTS');
    throw err;
  }
}

export async function pgUpdateUserPassword(id: string, passwordHash: string): Promise<void> {
  await getPool().query('UPDATE users SET password_hash = $2 WHERE id = $1', [id, passwordHash]);
}

export async function pgCreatePasswordResetToken(
  userId: string,
  tokenHash: string,
  expiresAt: Date
): Promise<void> {
  await getPool().query(
    'INSERT INTO password_resets (id, user_id, token_hash, expires_at, used) VALUES ($1,$2,$3,$4,FALSE)',
    [crypto.randomUUID(), userId, tokenHash, expiresAt]
  );
}

export async function pgConsumePasswordResetToken(tokenHash: string): Promise<string | null> {
  const res = await getPool().query(
    `UPDATE password_resets
     SET used = TRUE
     WHERE token_hash = $1 AND used = FALSE AND expires_at > NOW()
     RETURNING user_id`,
    [tokenHash]
  );
  return res.rows[0]?.user_id || null;
}

export async function pgListAllEvents(): Promise<EventRecord[]> {
  const res = await getPool().query('SELECT * FROM events ORDER BY date ASC');
  return res.rows.map(mapPgEvent);
}

export async function pgGetEventById(id: string): Promise<EventRecord | null> {
  const res = await getPool().query('SELECT * FROM events WHERE id = $1 LIMIT 1', [id]);
  return res.rows[0] ? mapPgEvent(res.rows[0]) : null;
}

export async function pgCreateEvent(
  input: Omit<EventRecord, 'id' | 'registeredCount' | 'availableSeats' | 'createdAt'>
): Promise<EventRecord> {
  const id = crypto.randomUUID();
  const res = await getPool().query(
    `INSERT INTO events (
      id, title, description, category, poster_url, date, start_time, end_time,
      venue, registration_deadline, max_participants, registered_count,
      organizer, fee, featured, rules, status
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0,$12,$13,$14,$15::jsonb,$16)
    RETURNING *`,
    [
      id,
      input.title,
      input.description,
      input.category,
      input.posterUrl,
      input.date,
      input.startTime,
      input.endTime,
      input.venue,
      input.registrationDeadline,
      input.maxParticipants,
      input.organizer,
      input.fee,
      input.featured,
      JSON.stringify(input.rules),
      input.status,
    ]
  );
  return mapPgEvent(res.rows[0]);
}

export async function pgUpdateEvent(
  id: string,
  updates: Partial<Omit<EventRecord, 'id' | 'registeredCount' | 'availableSeats' | 'createdAt'>>
): Promise<EventRecord | null> {
  const current = await pgGetEventById(id);
  if (!current) return null;
  const merged = { ...current, ...updates };
  const res = await getPool().query(
    `UPDATE events
     SET title=$2, description=$3, category=$4, poster_url=$5, date=$6, start_time=$7,
         end_time=$8, venue=$9, registration_deadline=$10, max_participants=$11,
         organizer=$12, fee=$13, featured=$14, rules=$15::jsonb, status=$16
     WHERE id=$1
     RETURNING *`,
    [
      id,
      merged.title,
      merged.description,
      merged.category,
      merged.posterUrl,
      merged.date,
      merged.startTime,
      merged.endTime,
      merged.venue,
      merged.registrationDeadline,
      merged.maxParticipants,
      merged.organizer,
      merged.fee,
      merged.featured,
      JSON.stringify(merged.rules),
      merged.status,
    ]
  );
  return res.rows[0] ? mapPgEvent(res.rows[0]) : null;
}

export async function pgDeleteEvent(id: string): Promise<boolean> {
  const res = await getPool().query('DELETE FROM events WHERE id = $1', [id]);
  return (res.rowCount || 0) > 0;
}

export async function pgRegisterForEvent(
  studentId: string,
  eventId: string
): Promise<{ registration: RegistrationRecord; event: EventRecord }> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const evRes = await client.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [eventId]);
    if (evRes.rows.length === 0) {
      throw new Error('EVENT_NOT_FOUND');
    }
    const ev = mapPgEvent(evRes.rows[0]);

    const dupRes = await client.query(
      "SELECT 1 FROM registrations WHERE student_id = $1 AND event_id = $2 AND status = 'confirmed' LIMIT 1",
      [studentId, eventId]
    );
    if ((dupRes.rowCount || 0) > 0) {
      throw new Error('ALREADY_REGISTERED');
    }

    const eligibility = isRegistrationOpen({
      status: ev.status,
      registrationDeadline: ev.registrationDeadline,
      maxParticipants: ev.maxParticipants,
      registeredCount: ev.registeredCount,
    });
    if (!eligibility.open) {
      throw new Error(eligibility.reason === 'Capacity full' ? 'CAPACITY_FULL' : 'REGISTRATION_CLOSED');
    }

    const updEvRes = await client.query(
      'UPDATE events SET registered_count = registered_count + 1 WHERE id = $1 RETURNING *',
      [eventId]
    );
    const updatedEvent = mapPgEvent(updEvRes.rows[0]);

    const regId = crypto.randomUUID();
    const regRes = await client.query(
      `INSERT INTO registrations (id, student_id, event_id, registration_date, status)
       VALUES ($1,$2,$3,NOW(),'confirmed')
       RETURNING *`,
      [regId, studentId, eventId]
    );
    await client.query('COMMIT');

    return {
      registration: {
        id: regRes.rows[0].id,
        studentId,
        eventId,
        registrationDate: new Date(regRes.rows[0].registration_date).toISOString(),
        status: 'confirmed',
        event: updatedEvent,
      },
      event: updatedEvent,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function pgListMyRegistrations(studentId: string): Promise<RegistrationRecord[]> {
  const res = await getPool().query(
    `SELECT r.*, row_to_json(e.*) AS event_row
     FROM registrations r
     LEFT JOIN events e ON e.id = r.event_id
     WHERE r.student_id = $1
     ORDER BY r.registration_date DESC`,
    [studentId]
  );
  return res.rows.map((row: any) => ({
    id: row.id,
    studentId: row.student_id,
    eventId: row.event_id,
    registrationDate: new Date(row.registration_date).toISOString(),
    status: row.status,
    event: row.event_row ? mapPgEvent(row.event_row) : null,
  }));
}

export async function pgListEventRegistrations(eventId: string): Promise<RegistrationRecord[]> {
  const res = await getPool().query(
    `SELECT r.*, u.id AS u_id, u.name AS u_name, u.email AS u_email,
            u.roll_number AS u_roll, u.department AS u_dept,
            u.academic_year AS u_year, u.role AS u_role, u.created_at AS u_created
     FROM registrations r
     LEFT JOIN users u ON u.id = r.student_id
     WHERE r.event_id = $1
     ORDER BY r.registration_date DESC`,
    [eventId]
  );
  return res.rows.map((row: any) => ({
    id: row.id,
    studentId: row.student_id,
    eventId: row.event_id,
    registrationDate: new Date(row.registration_date).toISOString(),
    status: row.status,
    student: row.u_id
      ? {
          id: row.u_id,
          name: row.u_name,
          email: row.u_email,
          rollNumber: row.u_roll,
          department: row.u_dept,
          academicYear: row.u_year,
          role: row.u_role,
          createdAt: new Date(row.u_created).toISOString(),
        }
      : null,
  }));
}

export async function pgGetRegistrationById(id: string): Promise<RegistrationRecord | null> {
  const res = await getPool().query(
    `SELECT r.*, row_to_json(e.*) AS event_row
     FROM registrations r
     LEFT JOIN events e ON e.id = r.event_id
     WHERE r.id = $1 LIMIT 1`,
    [id]
  );
  if (!res.rows[0]) return null;
  const row = res.rows[0];
  return {
    id: row.id,
    studentId: row.student_id,
    eventId: row.event_id,
    registrationDate: new Date(row.registration_date).toISOString(),
    status: row.status,
    event: row.event_row ? mapPgEvent(row.event_row) : null,
  };
}

export async function pgCancelRegistration(
  registrationId: string,
  requester: { id: string; role: 'student' | 'admin' }
): Promise<{ cancelled: RegistrationRecord; event: EventRecord | null }> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const regRes = await client.query('SELECT * FROM registrations WHERE id = $1 FOR UPDATE', [
      registrationId,
    ]);
    if (regRes.rows.length === 0) throw new Error('NOT_FOUND');
    const reg = regRes.rows[0];
    if (requester.role !== 'admin' && reg.student_id !== requester.id) {
      throw new Error('FORBIDDEN');
    }
    if (reg.status === 'cancelled') throw new Error('ALREADY_CANCELLED');

    const evRes = await client.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [reg.event_id]);
    const evRow = evRes.rows[0];
    if (evRow && evRow.status === 'completed' && requester.role !== 'admin') {
      throw new Error('CANNOT_CANCEL_COMPLETED');
    }

    await client.query("UPDATE registrations SET status = 'cancelled' WHERE id = $1", [registrationId]);
    let updatedEvent: EventRecord | null = null;
    if (evRow) {
      const upd = await client.query(
        'UPDATE events SET registered_count = GREATEST(0, registered_count - 1) WHERE id = $1 RETURNING *',
        [reg.event_id]
      );
      updatedEvent = upd.rows[0] ? mapPgEvent(upd.rows[0]) : null;
    }

    await client.query('COMMIT');
    return {
      cancelled: {
        id: reg.id,
        studentId: reg.student_id,
        eventId: reg.event_id,
        registrationDate: new Date(reg.registration_date).toISOString(),
        status: 'cancelled',
      },
      event: updatedEvent,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function pgListAnnouncements(): Promise<AnnouncementRecord[]> {
  const res = await getPool().query(
    `SELECT a.*, e.title AS event_title
     FROM announcements a
     LEFT JOIN events e ON e.id = a.event_id
     ORDER BY a.published_at DESC`
  );
  return res.rows.map((row: any) => ({
    id: row.id,
    title: row.title,
    message: row.message,
    eventId: row.event_id || null,
    eventTitle: row.event_title || null,
    createdBy: row.created_by,
    publishedAt: new Date(row.published_at).toISOString(),
  }));
}

export async function pgCreateAnnouncement(input: {
  title: string;
  message: string;
  eventId: string | null;
  createdBy: string;
}): Promise<AnnouncementRecord> {
  const id = crypto.randomUUID();
  const res = await getPool().query(
    `INSERT INTO announcements (id, title, message, event_id, created_by, published_at)
     VALUES ($1,$2,$3,$4,$5,NOW())
     RETURNING *`,
    [id, input.title, input.message, input.eventId || null, input.createdBy]
  );
  const ev = input.eventId ? await pgGetEventById(input.eventId) : null;
  return {
    id: res.rows[0].id,
    title: res.rows[0].title,
    message: res.rows[0].message,
    eventId: res.rows[0].event_id || null,
    eventTitle: ev?.title || null,
    createdBy: res.rows[0].created_by,
    publishedAt: new Date(res.rows[0].published_at).toISOString(),
  };
}

export async function pgUpdateAnnouncement(
  id: string,
  updates: { title: string; message: string; eventId: string | null }
): Promise<AnnouncementRecord | null> {
  const res = await getPool().query(
    `UPDATE announcements SET title=$2, message=$3, event_id=$4 WHERE id=$1 RETURNING *`,
    [id, updates.title, updates.message, updates.eventId || null]
  );
  if (!res.rows[0]) return null;
  const ev = res.rows[0].event_id ? await pgGetEventById(res.rows[0].event_id) : null;
  return {
    id: res.rows[0].id,
    title: res.rows[0].title,
    message: res.rows[0].message,
    eventId: res.rows[0].event_id || null,
    eventTitle: ev?.title || null,
    createdBy: res.rows[0].created_by,
    publishedAt: new Date(res.rows[0].published_at).toISOString(),
  };
}

export async function pgDeleteAnnouncement(id: string): Promise<boolean> {
  const res = await getPool().query('DELETE FROM announcements WHERE id = $1', [id]);
  return (res.rowCount || 0) > 0;
}

export async function pgListAllUsers(): Promise<UserRecord[]> {
  const res = await getPool().query('SELECT * FROM users ORDER BY created_at DESC');
  return res.rows.map(mapPgUser);
}

export async function pgListAllRegistrations(): Promise<
  { id: string; studentId: string; eventId: string; registrationDate: string; status: string }[]
> {
  const res = await getPool().query('SELECT * FROM registrations');
  return res.rows.map((r: any) => ({
    id: r.id,
    studentId: r.student_id,
    eventId: r.event_id,
    registrationDate: new Date(r.registration_date).toISOString(),
    status: r.status,
  }));
}
