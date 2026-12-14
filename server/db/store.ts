import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../config/env';
import {
  AnnouncementModel,
  EventModel,
  PasswordResetModel,
  RegistrationModel,
  UserModel,
} from '../models/schemas';
import {
  computeAvailableSeats,
  isRegistrationOpen,
  type EventCategory,
  type EventStatus,
} from '../utils/validation';
import { getSeedEvents } from './seedData';
import {
  initPostgres,
  pgCancelRegistration,
  pgConsumePasswordResetToken,
  pgCreateAnnouncement,
  pgCreateEvent,
  pgCreatePasswordResetToken,
  pgCreateUser,
  pgDeleteAnnouncement,
  pgDeleteEvent,
  pgFindUserByEmail,
  pgFindUserById,
  pgFindUserByRollNumber,
  pgGetEventById,
  pgGetRegistrationById,
  pgHasAdminUser,
  pgListAllEvents,
  pgListAllRegistrations,
  pgListAllUsers,
  pgListAnnouncements,
  pgListEventRegistrations,
  pgListMyRegistrations,
  pgRegisterForEvent,
  pgUpdateAnnouncement,
  pgUpdateEvent,
  pgUpdateUserPassword,
  pgUpdateUserProfile,
} from './postgres';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  rollNumber: string;
  department: string;
  academicYear: string;
  role: 'student' | 'admin';
  createdAt: string;
}

export interface EventRecord {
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
  status: EventStatus;
  createdAt: string;
}

export interface RegistrationRecord {
  id: string;
  studentId: string;
  eventId: string;
  registrationDate: string;
  status: 'confirmed' | 'cancelled';
  event?: EventRecord | null;
  student?: Omit<UserRecord, 'passwordHash'> | null;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  message: string;
  eventId: string | null;
  eventTitle?: string | null;
  createdBy: string;
  publishedAt: string;
}

interface LocalDbSchema {
  users: UserRecord[];
  events: Omit<EventRecord, 'availableSeats'>[];
  registrations: Omit<RegistrationRecord, 'event' | 'student'>[];
  announcements: Omit<AnnouncementRecord, 'eventTitle'>[];
  passwordResets: {
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: string;
    used: boolean;
  }[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'campusconnect.json');

let useMongo = false;
let usePostgres = false;
let activeDbMode: 'mongodb' | 'postgres' | 'local-persistent' = 'local-persistent';
let writeQueue: Promise<void> = Promise.resolve();

function loadLocalDb(): LocalDbSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const empty: LocalDbSchema = {
      users: [],
      events: [],
      registrations: [],
      announcements: [],
      passwordResets: [],
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  return JSON.parse(raw) as LocalDbSchema;
}

function saveLocalDb(db: LocalDbSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

function withLocalWriteLock<T>(fn: (db: LocalDbSchema) => T): Promise<T> {
  const next = writeQueue.then(() => {
    const db = loadLocalDb();
    const result = fn(db);
    saveLocalDb(db);
    return result;
  });
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function enrichEvent(e: Omit<EventRecord, 'availableSeats'>): EventRecord {
  return {
    ...e,
    availableSeats: computeAvailableSeats(e.maxParticipants, e.registeredCount),
  };
}

function mapMongoUser(doc: any): UserRecord {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash,
    rollNumber: doc.rollNumber,
    department: doc.department,
    academicYear: doc.academicYear,
    role: doc.role,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

function mapMongoEvent(doc: any): EventRecord {
  return enrichEvent({
    id: String(doc._id),
    title: doc.title,
    description: doc.description,
    category: doc.category,
    posterUrl: doc.posterUrl,
    date: doc.date,
    startTime: doc.startTime,
    endTime: doc.endTime,
    venue: doc.venue,
    registrationDeadline: doc.registrationDeadline,
    maxParticipants: doc.maxParticipants,
    registeredCount: doc.registeredCount || 0,
    organizer: doc.organizer,
    fee: doc.fee || 0,
    featured: Boolean(doc.featured),
    rules: Array.isArray(doc.rules) ? doc.rules : [],
    status: doc.status,
    createdAt: new Date(doc.createdAt).toISOString(),
  });
}

export function publicUser(user: UserRecord): Omit<UserRecord, 'passwordHash'> {
  const { passwordHash: _removed, ...rest } = user;
  return rest;
}

export async function initDatabase(): Promise<void> {
  if (env.mongodbUri) {
    try {
      await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
      useMongo = true;
      activeDbMode = 'mongodb';
      const count = await EventModel.countDocuments();
      if (count === 0) {
        const createdEvents = await EventModel.insertMany(
          getSeedEvents().map((ev) => ({
            ...ev,
            registeredCount: 0,
          }))
        );
        const annCount = await AnnouncementModel.countDocuments();
        if (annCount === 0 && createdEvents.length > 0) {
          await AnnouncementModel.insertMany([
            {
              title: 'Spring Semester Event Schedule Published',
              message:
                'Registrations are now open across Hackathons, Robotics, Cultural Night, and Venture Pitch Finals. Reserve your seats before departmental quotas close.',
              eventId: createdEvents[0]._id,
              createdBy: 'system',
              publishedAt: new Date(),
            },
            {
              title: 'AetherHack 2026 Hardware Kits Check-In',
              message:
                'Registered hackathon teams may pick up microcontroller and sensor kits starting at 08:30 AM in Turing Innovation Commons.',
              eventId: createdEvents[0]._id,
              createdBy: 'system',
              publishedAt: new Date(Date.now() - 86400000),
            },
          ]);
        }
      }
      console.log('[CampusConnect] Connected to MongoDB.');
      return;
    } catch (err) {
      console.warn(
        '[CampusConnect] Could not connect to MONGODB_URI; checking PostgreSQL or local store.',
        (err as Error).message
      );
      useMongo = false;
    }
  }

  if (env.databaseUrl) {
    try {
      const pgReady = await initPostgres();
      if (pgReady) {
        usePostgres = true;
        activeDbMode = 'postgres';
        console.log('[CampusConnect] Connected to PostgreSQL database.');
        return;
      }
    } catch (err) {
      console.warn(
        '[CampusConnect] Could not connect to DATABASE_URL; falling back to local persistent store.',
        (err as Error).message
      );
      usePostgres = false;
    }
  }

  activeDbMode = 'local-persistent';
  await withLocalWriteLock((db) => {
    if (db.events.length === 0) {
      const now = new Date().toISOString();
      db.events = getSeedEvents().map((ev) => ({
        id: crypto.randomUUID(),
        ...ev,
        registeredCount: 0,
        createdAt: now,
      }));
    }
    if (db.announcements.length === 0 && db.events.length > 0) {
      db.announcements = [
        {
          id: crypto.randomUUID(),
          title: 'Spring Semester Event Schedule Published',
          message:
            'Registrations are now open across Hackathons, Robotics, Cultural Night, and Venture Pitch Finals. Reserve your seats before departmental quotas close.',
          eventId: db.events[0].id,
          createdBy: 'system',
          publishedAt: new Date().toISOString(),
        },
        {
          id: crypto.randomUUID(),
          title: 'AetherHack 2026 Hardware Kits Check-In',
          message:
            'Registered hackathon teams may pick up microcontroller and sensor kits starting at 08:30 AM in Turing Innovation Commons.',
          eventId: db.events[0].id,
          createdBy: 'system',
          publishedAt: new Date(Date.now() - 86400000).toISOString(),
        },
      ];
    }
  });
}

export function isUsingMongo(): boolean {
  return useMongo;
}

export function getActiveDbMode(): 'mongodb' | 'postgres' | 'local-persistent' {
  return activeDbMode;
}

export async function hasAdminUser(): Promise<boolean> {
  if (useMongo) {
    const count = await UserModel.countDocuments({ role: 'admin' });
    return count > 0;
  }
  if (usePostgres) return pgHasAdminUser();
  const db = loadLocalDb();
  return db.users.some((u) => u.role === 'admin');
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  if (useMongo) {
    const doc = await UserModel.findOne({ email: normalized }).lean();
    return doc ? mapMongoUser(doc) : null;
  }
  if (usePostgres) return pgFindUserByEmail(normalized);
  const db = loadLocalDb();
  return db.users.find((u) => u.email.toLowerCase() === normalized) || null;
}

export async function findUserByRollNumber(rollNumber: string): Promise<UserRecord | null> {
  const normalized = rollNumber.trim().toUpperCase();
  if (useMongo) {
    const doc = await UserModel.findOne({
      rollNumber: { $regex: `^${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    }).lean();
    return doc ? mapMongoUser(doc) : null;
  }
  if (usePostgres) return pgFindUserByRollNumber(normalized);
  const db = loadLocalDb();
  return db.users.find((u) => u.rollNumber.toUpperCase() === normalized) || null;
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await UserModel.findById(id).lean();
    return doc ? mapMongoUser(doc) : null;
  }
  if (usePostgres) return pgFindUserById(id);
  const db = loadLocalDb();
  return db.users.find((u) => u.id === id) || null;
}

export async function createUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  rollNumber: string;
  department: string;
  academicYear: string;
  role: 'student' | 'admin';
}): Promise<UserRecord> {
  if (useMongo) {
    const created = await UserModel.create({
      ...input,
      email: input.email.toLowerCase(),
    });
    return mapMongoUser(created);
  }
  if (usePostgres) return pgCreateUser(input);
  return withLocalWriteLock((db) => {
    const normalizedEmail = input.email.toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error('EMAIL_EXISTS');
    }
    if (db.users.some((u) => u.rollNumber.toUpperCase() === input.rollNumber.toUpperCase())) {
      throw new Error('ROLL_EXISTS');
    }
    const user: UserRecord = {
      id: crypto.randomUUID(),
      name: input.name,
      email: normalizedEmail,
      passwordHash: input.passwordHash,
      rollNumber: input.rollNumber,
      department: input.department,
      academicYear: input.academicYear,
      role: input.role,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    return user;
  });
}

export async function updateUserProfile(
  id: string,
  updates: { name: string; rollNumber: string; department: string; academicYear: string }
): Promise<UserRecord | null> {
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await UserModel.findByIdAndUpdate(id, { $set: updates }, { new: true }).lean();
    return doc ? mapMongoUser(doc) : null;
  }
  if (usePostgres) return pgUpdateUserProfile(id, updates);
  return withLocalWriteLock((db) => {
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    const conflict = db.users.find(
      (u) => u.id !== id && u.rollNumber.toUpperCase() === updates.rollNumber.toUpperCase()
    );
    if (conflict) throw new Error('ROLL_EXISTS');
    db.users[idx] = { ...db.users[idx], ...updates };
    return db.users[idx];
  });
}

export async function updateUserPassword(id: string, passwordHash: string): Promise<void> {
  if (useMongo) {
    await UserModel.findByIdAndUpdate(id, { $set: { passwordHash } });
    return;
  }
  if (usePostgres) {
    await pgUpdateUserPassword(id, passwordHash);
    return;
  }
  await withLocalWriteLock((db) => {
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx !== -1) {
      db.users[idx].passwordHash = passwordHash;
    }
  });
}

export async function createPasswordResetToken(
  userId: string,
  tokenHash: string,
  expiresAt: Date
): Promise<void> {
  if (useMongo) {
    await PasswordResetModel.create({ userId, tokenHash, expiresAt, used: false });
    return;
  }
  if (usePostgres) {
    await pgCreatePasswordResetToken(userId, tokenHash, expiresAt);
    return;
  }
  await withLocalWriteLock((db) => {
    db.passwordResets.push({
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      expiresAt: expiresAt.toISOString(),
      used: false,
    });
  });
}

export async function consumePasswordResetToken(tokenHash: string): Promise<string | null> {
  const now = new Date();
  if (useMongo) {
    const doc = await PasswordResetModel.findOneAndUpdate(
      { tokenHash, used: false, expiresAt: { $gt: now } },
      { $set: { used: true } },
      { new: true }
    );
    return doc ? String(doc.userId) : null;
  }
  if (usePostgres) return pgConsumePasswordResetToken(tokenHash);
  return withLocalWriteLock((db) => {
    const entry = db.passwordResets.find(
      (r) => r.tokenHash === tokenHash && !r.used && new Date(r.expiresAt) > now
    );
    if (!entry) return null;
    entry.used = true;
    return entry.userId;
  });
}

export async function listEvents(filters: {
  search?: string;
  category?: string;
  date?: string;
  availability?: 'all' | 'available' | 'full';
  pricing?: 'all' | 'free' | 'paid';
  featured?: boolean;
  sort?: 'date-asc' | 'date-desc' | 'popular';
  page?: number;
  limit?: number;
}): Promise<{ events: EventRecord[]; total: number; page: number; totalPages: number }> {
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(50, Math.max(1, filters.limit || 12));

  let allEvents: EventRecord[] = [];
  if (useMongo) {
    const docs = await EventModel.find({}).lean();
    allEvents = docs.map(mapMongoEvent);
  } else if (usePostgres) {
    allEvents = await pgListAllEvents();
  } else {
    const db = loadLocalDb();
    allEvents = db.events.map(enrichEvent);
  }

  let filtered = allEvents;

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    filtered = filtered.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.organizer.toLowerCase().includes(q) ||
        e.venue.toLowerCase().includes(q)
    );
  }

  if (filters.category && filters.category !== 'All') {
    filtered = filtered.filter((e) => e.category === filters.category);
  }

  if (filters.date && filters.date.trim()) {
    filtered = filtered.filter((e) => e.date >= filters.date!.trim());
  }

  if (filters.availability === 'available') {
    filtered = filtered.filter((e) => e.availableSeats > 0 && e.status === 'upcoming');
  } else if (filters.availability === 'full') {
    filtered = filtered.filter((e) => e.availableSeats === 0);
  }

  if (filters.pricing === 'free') {
    filtered = filtered.filter((e) => e.fee === 0);
  } else if (filters.pricing === 'paid') {
    filtered = filtered.filter((e) => e.fee > 0);
  }

  if (typeof filters.featured === 'boolean') {
    filtered = filtered.filter((e) => e.featured === filters.featured);
  }

  if (filters.sort === 'date-desc') {
    filtered.sort((a, b) => b.date.localeCompare(a.date));
  } else if (filters.sort === 'popular') {
    filtered.sort((a, b) => b.registeredCount - a.registeredCount);
  } else {
    filtered.sort((a, b) => a.date.localeCompare(b.date));
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  const events = filtered.slice(start, start + limit);

  return { events, total, page, totalPages };
}

export async function getEventById(id: string): Promise<EventRecord | null> {
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await EventModel.findById(id).lean();
    return doc ? mapMongoEvent(doc) : null;
  }
  if (usePostgres) return pgGetEventById(id);
  const db = loadLocalDb();
  const ev = db.events.find((e) => e.id === id);
  return ev ? enrichEvent(ev) : null;
}

export async function createEvent(input: Omit<EventRecord, 'id' | 'registeredCount' | 'availableSeats' | 'createdAt'>): Promise<EventRecord> {
  if (useMongo) {
    const doc = await EventModel.create({ ...input, registeredCount: 0 });
    return mapMongoEvent(doc);
  }
  if (usePostgres) return pgCreateEvent(input);
  return withLocalWriteLock((db) => {
    const ev: Omit<EventRecord, 'availableSeats'> = {
      id: crypto.randomUUID(),
      ...input,
      registeredCount: 0,
      createdAt: new Date().toISOString(),
    };
    db.events.push(ev);
    return enrichEvent(ev);
  });
}

export async function updateEvent(
  id: string,
  updates: Partial<Omit<EventRecord, 'id' | 'registeredCount' | 'availableSeats' | 'createdAt'>>
): Promise<EventRecord | null> {
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await EventModel.findByIdAndUpdate(id, { $set: updates }, { new: true }).lean();
    return doc ? mapMongoEvent(doc) : null;
  }
  if (usePostgres) return pgUpdateEvent(id, updates);
  return withLocalWriteLock((db) => {
    const idx = db.events.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    db.events[idx] = { ...db.events[idx], ...updates };
    return enrichEvent(db.events[idx]);
  });
}

export async function deleteEvent(id: string): Promise<boolean> {
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    const deleted = await EventModel.findByIdAndDelete(id);
    if (!deleted) return false;
    await RegistrationModel.deleteMany({ eventId: id });
    await AnnouncementModel.deleteMany({ eventId: id });
    return true;
  }
  if (usePostgres) return pgDeleteEvent(id);
  return withLocalWriteLock((db) => {
    const initialLen = db.events.length;
    db.events = db.events.filter((e) => e.id !== id);
    if (db.events.length === initialLen) return false;
    db.registrations = db.registrations.filter((r) => r.eventId !== id);
    db.announcements = db.announcements.map((a) => (a.eventId === id ? { ...a, eventId: null } : a));
    return true;
  });
}

export async function registerForEvent(studentId: string, eventId: string): Promise<{
  registration: RegistrationRecord;
  event: EventRecord;
}> {
  if (usePostgres) {
    return pgRegisterForEvent(studentId, eventId);
  }
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(eventId) || !mongoose.Types.ObjectId.isValid(studentId)) {
      throw new Error('INVALID_ID');
    }
    const existing = await RegistrationModel.findOne({ studentId, eventId, status: 'confirmed' }).lean();
    if (existing) throw new Error('ALREADY_REGISTERED');

    const eventDoc = await EventModel.findById(eventId).lean();
    if (!eventDoc) throw new Error('EVENT_NOT_FOUND');

    const eligibility = isRegistrationOpen({
      status: eventDoc.status,
      registrationDeadline: eventDoc.registrationDeadline,
      maxParticipants: eventDoc.maxParticipants,
      registeredCount: eventDoc.registeredCount || 0,
    });
    if (!eligibility.open) {
      throw new Error(eligibility.reason === 'Capacity full' ? 'CAPACITY_FULL' : 'REGISTRATION_CLOSED');
    }

    // Atomic capacity increment guard to prevent overbooking under concurrent requests
    const updatedEvent = await EventModel.findOneAndUpdate(
      {
        _id: eventId,
        status: { $in: ['upcoming', 'ongoing'] },
        $expr: { $lt: ['$registeredCount', '$maxParticipants'] },
      },
      { $inc: { registeredCount: 1 } },
      { new: true }
    ).lean();

    if (!updatedEvent) {
      throw new Error('CAPACITY_FULL');
    }

    try {
      const reg = await RegistrationModel.create({
        studentId,
        eventId,
        status: 'confirmed',
        registrationDate: new Date(),
      });
      const mappedEvent = mapMongoEvent(updatedEvent);
      return {
        registration: {
          id: String(reg._id),
          studentId,
          eventId,
          registrationDate: new Date(reg.registrationDate).toISOString(),
          status: 'confirmed',
          event: mappedEvent,
        },
        event: mappedEvent,
      };
    } catch (err) {
      await EventModel.findByIdAndUpdate(eventId, { $inc: { registeredCount: -1 } });
      throw err;
    }
  }

  return withLocalWriteLock((db) => {
    const evIdx = db.events.findIndex((e) => e.id === eventId);
    if (evIdx === -1) throw new Error('EVENT_NOT_FOUND');
    const ev = db.events[evIdx];

    const duplicate = db.registrations.find(
      (r) => r.studentId === studentId && r.eventId === eventId && r.status === 'confirmed'
    );
    if (duplicate) throw new Error('ALREADY_REGISTERED');

    const eligibility = isRegistrationOpen({
      status: ev.status,
      registrationDeadline: ev.registrationDeadline,
      maxParticipants: ev.maxParticipants,
      registeredCount: ev.registeredCount,
    });
    if (!eligibility.open) {
      throw new Error(eligibility.reason === 'Capacity full' ? 'CAPACITY_FULL' : 'REGISTRATION_CLOSED');
    }

    ev.registeredCount += 1;
    const reg = {
      id: crypto.randomUUID(),
      studentId,
      eventId,
      registrationDate: new Date().toISOString(),
      status: 'confirmed' as const,
    };
    db.registrations.push(reg);
    const enriched = enrichEvent(ev);
    return {
      registration: { ...reg, event: enriched },
      event: enriched,
    };
  });
}

export async function listMyRegistrations(studentId: string): Promise<RegistrationRecord[]> {
  if (usePostgres) return pgListMyRegistrations(studentId);
  if (useMongo) {
    const regs = await RegistrationModel.find({ studentId }).sort({ registrationDate: -1 }).lean();
    const eventIds = regs.map((r: any) => r.eventId);
    const events = await EventModel.find({ _id: { $in: eventIds } }).lean();
    const eventMap = new Map(events.map((e: any) => [String(e._id), mapMongoEvent(e)]));
    return regs.map((r: any) => ({
      id: String(r._id),
      studentId: String(r.studentId),
      eventId: String(r.eventId),
      registrationDate: new Date(r.registrationDate).toISOString(),
      status: r.status,
      event: eventMap.get(String(r.eventId)) || null,
    }));
  }

  const db = loadLocalDb();
  const eventMap = new Map(db.events.map((e) => [e.id, enrichEvent(e)]));
  return db.registrations
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => b.registrationDate.localeCompare(a.registrationDate))
    .map((r) => ({
      ...r,
      event: eventMap.get(r.eventId) || null,
    }));
}

export async function listEventRegistrations(eventId: string): Promise<RegistrationRecord[]> {
  if (usePostgres) return pgListEventRegistrations(eventId);
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(eventId)) return [];
    const regs = await RegistrationModel.find({ eventId }).sort({ registrationDate: -1 }).lean();
    const studentIds = regs.map((r: any) => r.studentId);
    const students = await UserModel.find({ _id: { $in: studentIds } }).lean();
    const studentMap = new Map(students.map((s: any) => [String(s._id), publicUser(mapMongoUser(s))]));
    return regs.map((r: any) => ({
      id: String(r._id),
      studentId: String(r.studentId),
      eventId: String(r.eventId),
      registrationDate: new Date(r.registrationDate).toISOString(),
      status: r.status,
      student: studentMap.get(String(r.studentId)) || null,
    }));
  }

  const db = loadLocalDb();
  const studentMap = new Map(db.users.map((u) => [u.id, publicUser(u)]));
  return db.registrations
    .filter((r) => r.eventId === eventId)
    .sort((a, b) => b.registrationDate.localeCompare(a.registrationDate))
    .map((r) => ({
      ...r,
      student: studentMap.get(r.studentId) || null,
    }));
}

export async function getRegistrationById(id: string): Promise<RegistrationRecord | null> {
  if (usePostgres) return pgGetRegistrationById(id);
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const reg: any = await RegistrationModel.findById(id).lean();
    if (!reg) return null;
    const ev = await getEventById(String(reg.eventId));
    return {
      id: String(reg._id),
      studentId: String(reg.studentId),
      eventId: String(reg.eventId),
      registrationDate: new Date(reg.registrationDate).toISOString(),
      status: reg.status,
      event: ev,
    };
  }
  const db = loadLocalDb();
  const reg = db.registrations.find((r) => r.id === id);
  if (!reg) return null;
  const ev = db.events.find((e) => e.id === reg.eventId);
  return {
    ...reg,
    event: ev ? enrichEvent(ev) : null,
  };
}

export async function cancelRegistration(
  registrationId: string,
  requester: { id: string; role: 'student' | 'admin' }
): Promise<{ cancelled: RegistrationRecord; event: EventRecord | null }> {
  if (usePostgres) return pgCancelRegistration(registrationId, requester);
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(registrationId)) throw new Error('NOT_FOUND');
    const reg: any = await RegistrationModel.findById(registrationId).lean();
    if (!reg) throw new Error('NOT_FOUND');
    if (requester.role !== 'admin' && String(reg.studentId) !== requester.id) {
      throw new Error('FORBIDDEN');
    }
    if (reg.status === 'cancelled') throw new Error('ALREADY_CANCELLED');

    const eventDoc: any = await EventModel.findById(reg.eventId).lean();
    if (eventDoc && eventDoc.status === 'completed' && requester.role !== 'admin') {
      throw new Error('CANNOT_CANCEL_COMPLETED');
    }

    await RegistrationModel.findByIdAndUpdate(registrationId, { $set: { status: 'cancelled' } });
    const updatedEvent = await EventModel.findOneAndUpdate(
      { _id: reg.eventId, registeredCount: { $gt: 0 } },
      { $inc: { registeredCount: -1 } },
      { new: true }
    ).lean();

    return {
      cancelled: {
        id: String(reg._id),
        studentId: String(reg.studentId),
        eventId: String(reg.eventId),
        registrationDate: new Date(reg.registrationDate).toISOString(),
        status: 'cancelled',
      },
      event: updatedEvent ? mapMongoEvent(updatedEvent) : null,
    };
  }

  return withLocalWriteLock((db) => {
    const reg = db.registrations.find((r) => r.id === registrationId);
    if (!reg) throw new Error('NOT_FOUND');
    if (requester.role !== 'admin' && reg.studentId !== requester.id) {
      throw new Error('FORBIDDEN');
    }
    if (reg.status === 'cancelled') throw new Error('ALREADY_CANCELLED');

    const ev = db.events.find((e) => e.id === reg.eventId);
    if (ev && ev.status === 'completed' && requester.role !== 'admin') {
      throw new Error('CANNOT_CANCEL_COMPLETED');
    }

    reg.status = 'cancelled';
    if (ev && ev.registeredCount > 0) {
      ev.registeredCount -= 1;
    }
    return {
      cancelled: { ...reg },
      event: ev ? enrichEvent(ev) : null,
    };
  });
}

export async function listAnnouncements(): Promise<AnnouncementRecord[]> {
  if (usePostgres) return pgListAnnouncements();
  if (useMongo) {
    const docs = await AnnouncementModel.find({}).sort({ publishedAt: -1 }).lean();
    const events = await EventModel.find({}).select('title').lean();
    const eventTitles = new Map(events.map((e: any) => [String(e._id), e.title]));
    return docs.map((a: any) => ({
      id: String(a._id),
      title: a.title,
      message: a.message,
      eventId: a.eventId ? String(a.eventId) : null,
      eventTitle: a.eventId ? eventTitles.get(String(a.eventId)) || null : null,
      createdBy: String(a.createdBy),
      publishedAt: new Date(a.publishedAt).toISOString(),
    }));
  }

  const db = loadLocalDb();
  const eventTitles = new Map(db.events.map((e) => [e.id, e.title]));
  return [...db.announcements]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .map((a) => ({
      ...a,
      eventTitle: a.eventId ? eventTitles.get(a.eventId) || null : null,
    }));
}

export async function createAnnouncement(input: {
  title: string;
  message: string;
  eventId: string | null;
  createdBy: string;
}): Promise<AnnouncementRecord> {
  if (usePostgres) return pgCreateAnnouncement(input);
  if (useMongo) {
    const created = await AnnouncementModel.create({
      title: input.title,
      message: input.message,
      eventId: input.eventId || null,
      createdBy: input.createdBy,
      publishedAt: new Date(),
    });
    const ev = input.eventId ? await getEventById(input.eventId) : null;
    return {
      id: String(created._id),
      title: created.title,
      message: created.message,
      eventId: input.eventId || null,
      eventTitle: ev?.title || null,
      createdBy: input.createdBy,
      publishedAt: new Date(created.publishedAt).toISOString(),
    };
  }

  return withLocalWriteLock((db) => {
    const ev = input.eventId ? db.events.find((e) => e.id === input.eventId) : null;
    const item = {
      id: crypto.randomUUID(),
      title: input.title,
      message: input.message,
      eventId: ev ? ev.id : null,
      createdBy: input.createdBy,
      publishedAt: new Date().toISOString(),
    };
    db.announcements.unshift(item);
    return {
      ...item,
      eventTitle: ev?.title || null,
    };
  });
}

export async function updateAnnouncement(
  id: string,
  updates: { title: string; message: string; eventId: string | null }
): Promise<AnnouncementRecord | null> {
  if (usePostgres) return pgUpdateAnnouncement(id, updates);
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const updated: any = await AnnouncementModel.findByIdAndUpdate(
      id,
      { $set: { ...updates, eventId: updates.eventId || null } },
      { new: true }
    ).lean();
    if (!updated) return null;
    const ev = updated.eventId ? await getEventById(String(updated.eventId)) : null;
    return {
      id: String(updated._id),
      title: updated.title,
      message: updated.message,
      eventId: updated.eventId ? String(updated.eventId) : null,
      eventTitle: ev?.title || null,
      createdBy: String(updated.createdBy),
      publishedAt: new Date(updated.publishedAt).toISOString(),
    };
  }

  return withLocalWriteLock((db) => {
    const idx = db.announcements.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    const ev = updates.eventId ? db.events.find((e) => e.id === updates.eventId) : null;
    db.announcements[idx] = {
      ...db.announcements[idx],
      title: updates.title,
      message: updates.message,
      eventId: ev ? ev.id : null,
    };
    return {
      ...db.announcements[idx],
      eventTitle: ev?.title || null,
    };
  });
}

export async function deleteAnnouncement(id: string): Promise<boolean> {
  if (usePostgres) return pgDeleteAnnouncement(id);
  if (useMongo) {
    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    const deleted = await AnnouncementModel.findByIdAndDelete(id);
    return Boolean(deleted);
  }
  return withLocalWriteLock((db) => {
    const len = db.announcements.length;
    db.announcements = db.announcements.filter((a) => a.id !== id);
    return db.announcements.length < len;
  });
}

export async function listUsers(search?: string): Promise<Omit<UserRecord, 'passwordHash'>[]> {
  let users: UserRecord[] = [];
  if (useMongo) {
    const docs = await UserModel.find({}).sort({ createdAt: -1 }).lean();
    users = docs.map(mapMongoUser);
  } else if (usePostgres) {
    users = await pgListAllUsers();
  } else {
    const db = loadLocalDb();
    users = [...db.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const sanitized = users.map(publicUser);
  if (!search || !search.trim()) return sanitized;
  const q = search.trim().toLowerCase();
  return sanitized.filter(
    (u) =>
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.rollNumber.toLowerCase().includes(q) ||
      u.department.toLowerCase().includes(q)
  );
}

export async function getAdminAnalytics() {
  let events: EventRecord[] = [];
  let registrations: { id: string; studentId: string; eventId: string; registrationDate: string; status: string }[] = [];
  let users: Omit<UserRecord, 'passwordHash'>[] = [];
  let announcementsCount = 0;

  if (useMongo) {
    const [eDocs, rDocs, uDocs, aCount] = await Promise.all([
      EventModel.find({}).lean(),
      RegistrationModel.find({}).lean(),
      UserModel.find({}).lean(),
      AnnouncementModel.countDocuments(),
    ]);
    events = eDocs.map(mapMongoEvent);
    registrations = rDocs.map((r: any) => ({
      id: String(r._id),
      studentId: String(r.studentId),
      eventId: String(r.eventId),
      registrationDate: new Date(r.registrationDate).toISOString(),
      status: r.status,
    }));
    users = uDocs.map((u: any) => publicUser(mapMongoUser(u)));
    announcementsCount = aCount;
  } else if (usePostgres) {
    const [pgEvents, pgRegs, pgUsers, pgAnns] = await Promise.all([
      pgListAllEvents(),
      pgListAllRegistrations(),
      pgListAllUsers(),
      pgListAnnouncements(),
    ]);
    events = pgEvents;
    registrations = pgRegs;
    users = pgUsers.map(publicUser);
    announcementsCount = pgAnns.length;
  } else {
    const db = loadLocalDb();
    events = db.events.map(enrichEvent);
    registrations = db.registrations;
    users = db.users.map(publicUser);
    announcementsCount = db.announcements.length;
  }

  const confirmedRegistrations = registrations.filter((r) => r.status === 'confirmed');
  const totalCapacity = events.reduce((sum, e) => sum + e.maxParticipants, 0);
  const totalRegistered = events.reduce((sum, e) => sum + e.registeredCount, 0);
  const fillRate =
    totalCapacity > 0 ? Number(((totalRegistered / totalCapacity) * 100).toFixed(1)) : 0;

  const byCategoryMap = new Map<string, { category: string; events: number; registrations: number; capacity: number }>();
  for (const ev of events) {
    const current = byCategoryMap.get(ev.category) || {
      category: ev.category,
      events: 0,
      registrations: 0,
      capacity: 0,
    };
    current.events += 1;
    current.registrations += ev.registeredCount;
    current.capacity += ev.maxParticipants;
    byCategoryMap.set(ev.category, current);
  }

  const topEvents = [...events]
    .sort((a, b) => b.registeredCount - a.registeredCount)
    .slice(0, 5)
    .map((e) => ({
      id: e.id,
      title: e.title,
      category: e.category,
      registeredCount: e.registeredCount,
      maxParticipants: e.maxParticipants,
      fillPercent: e.maxParticipants > 0 ? Math.round((e.registeredCount / e.maxParticipants) * 100) : 0,
      status: e.status,
    }));

  const studentUsers = users.filter((u) => u.role === 'student');
  const byDepartmentMap = new Map<string, number>();
  for (const s of studentUsers) {
    byDepartmentMap.set(s.department, (byDepartmentMap.get(s.department) || 0) + 1);
  }

  const recentRegistrations = [...confirmedRegistrations]
    .sort((a, b) => b.registrationDate.localeCompare(a.registrationDate))
    .slice(0, 8)
    .map((r) => {
      const ev = events.find((e) => e.id === r.eventId);
      const st = users.find((u) => u.id === r.studentId);
      return {
        id: r.id,
        registrationDate: r.registrationDate,
        eventTitle: ev?.title || 'Event',
        studentName: st?.name || 'Student',
        rollNumber: st?.rollNumber || '',
      };
    });

  return {
    summary: {
      totalEvents: events.length,
      upcomingEvents: events.filter((e) => e.status === 'upcoming').length,
      totalStudents: studentUsers.length,
      totalConfirmedRegistrations: confirmedRegistrations.length,
      totalCapacity,
      fillRate,
      announcementsCount,
    },
    byCategory: Array.from(byCategoryMap.values()),
    byDepartment: Array.from(byDepartmentMap.entries()).map(([department, count]) => ({
      department,
      count,
    })),
    topEvents,
    recentRegistrations,
  };
}
