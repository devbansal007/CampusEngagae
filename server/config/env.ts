import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

// Ephemeral secure runtime secret when JWT_SECRET is not configured in env
const runtimeJwtSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3000').replace(/\/$/, ''),
  frontendUrl: (process.env.FRONTEND_URL || '').trim().replace(/\/$/, ''),
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim() || runtimeJwtSecret,
  adminSetupPasscode: (process.env.ADMIN_SETUP_PASSCODE || '').trim(),
  cloudinary: {
    cloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  },
  resend: {
    apiKey: (process.env.RESEND_API_KEY || '').trim(),
    fromEmail: (process.env.RESEND_FROM_EMAIL || 'CampusConnect <events@campusconnect.edu>').trim(),
  },
  googleCalendar: {
    clientId: (process.env.GOOGLE_CALENDAR_CLIENT_ID || '').trim(),
    clientSecret: (process.env.GOOGLE_CALENDAR_CLIENT_SECRET || '').trim(),
  },
};

export function getIntegrationStatus(activeDbMode?: 'mongodb' | 'postgres' | 'local-persistent') {
  const mode =
    activeDbMode ||
    (env.mongodbUri ? 'mongodb' : env.databaseUrl ? 'postgres' : 'local-persistent');

  const dbLabel =
    mode === 'mongodb'
      ? 'MongoDB Atlas Connected'
      : mode === 'postgres'
        ? 'PostgreSQL Database Connected (Render / Hosted SQL)'
        : 'Local Persistent Store Active (Set DATABASE_URL or MONGODB_URI for hosted DB)';

  return {
    database: {
      mode,
      configured: mode !== 'local-persistent',
      label: dbLabel,
    },
    cloudinary: {
      configured: Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret),
      label:
        env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret
          ? 'Cloudinary Connected'
          : 'Cloudinary Not Configured (Using local /uploads storage)',
    },
    resend: {
      configured: Boolean(env.resend.apiKey),
      label: env.resend.apiKey
        ? 'Resend Email Service Active'
        : 'Resend Not Configured (Set RESEND_API_KEY to send emails)',
    },
    googleCalendar: {
      oauthConfigured: Boolean(env.googleCalendar.clientId && env.googleCalendar.clientSecret),
      directLinksEnabled: true,
      label:
        env.googleCalendar.clientId && env.googleCalendar.clientSecret
          ? 'Google Calendar API + Direct Add-to-Calendar Links Active'
          : 'Direct Google Calendar Links & .ics Export Active (Set GOOGLE_CALENDAR_CLIENT_ID for OAuth sync)',
    },
  };
}
