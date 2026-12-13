import mongoose, { Schema, type Document } from 'mongoose';
import { EVENT_CATEGORIES, EVENT_STATUSES } from '../utils/validation';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  rollNumber: string;
  department: string;
  academicYear: string;
  role: 'student' | 'admin';
  createdAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    rollNumber: { type: String, required: true, unique: true, trim: true },
    department: { type: String, required: true, trim: true },
    academicYear: { type: String, required: true, trim: true },
    role: { type: String, enum: ['student', 'admin'], default: 'student', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export interface IEvent extends Document {
  title: string;
  description: string;
  category: (typeof EVENT_CATEGORIES)[number];
  posterUrl: string;
  date: string;
  startTime: string;
  endTime: string;
  venue: string;
  registrationDeadline: string;
  maxParticipants: number;
  registeredCount: number;
  organizer: string;
  fee: number;
  featured: boolean;
  rules: string[];
  status: (typeof EVENT_STATUSES)[number];
  createdAt: Date;
}

const eventSchema = new Schema<IEvent>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: String, enum: EVENT_CATEGORIES, required: true, index: true },
    posterUrl: { type: String, required: true },
    date: { type: String, required: true, index: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    venue: { type: String, required: true },
    registrationDeadline: { type: String, required: true },
    maxParticipants: { type: Number, required: true, min: 1 },
    registeredCount: { type: Number, default: 0, min: 0 },
    organizer: { type: String, required: true },
    fee: { type: Number, default: 0, min: 0 },
    featured: { type: Boolean, default: false },
    rules: { type: [String], default: [] },
    status: { type: String, enum: EVENT_STATUSES, default: 'upcoming', index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

eventSchema.index({ title: 'text', description: 'text', organizer: 'text', venue: 'text' });

export interface IRegistration extends Document {
  studentId: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  registrationDate: Date;
  status: 'confirmed' | 'cancelled';
}

const registrationSchema = new Schema<IRegistration>({
  studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  registrationDate: { type: Date, default: Date.now },
  status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed' },
});

// Prevent duplicate active registrations at the database layer
registrationSchema.index(
  { studentId: 1, eventId: 1 },
  { unique: true, partialFilterExpression: { status: 'confirmed' } }
);

export interface IAnnouncement extends Document {
  title: string;
  message: string;
  eventId?: mongoose.Types.ObjectId | null;
  createdBy: mongoose.Types.ObjectId;
  publishedAt: Date;
}

const announcementSchema = new Schema<IAnnouncement>({
  title: { type: String, required: true, trim: true },
  message: { type: String, required: true },
  eventId: { type: Schema.Types.ObjectId, ref: 'Event', default: null },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  publishedAt: { type: Date, default: Date.now, index: true },
});

export interface IPasswordReset extends Document {
  userId: mongoose.Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  used: boolean;
}

const passwordResetSchema = new Schema<IPasswordReset>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  used: { type: Boolean, default: false },
});

export const UserModel = mongoose.models.User || mongoose.model<IUser>('User', userSchema);
export const EventModel = mongoose.models.Event || mongoose.model<IEvent>('Event', eventSchema);
export const RegistrationModel =
  mongoose.models.Registration || mongoose.model<IRegistration>('Registration', registrationSchema);
export const AnnouncementModel =
  mongoose.models.Announcement || mongoose.model<IAnnouncement>('Announcement', announcementSchema);
export const PasswordResetModel =
  mongoose.models.PasswordReset || mongoose.model<IPasswordReset>('PasswordReset', passwordResetSchema);
