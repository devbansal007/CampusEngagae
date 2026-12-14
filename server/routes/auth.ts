import crypto from 'crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../config/env';
import {
  consumePasswordResetToken,
  createPasswordResetToken,
  createUser,
  findUserByEmail,
  findUserByRollNumber,
  hasAdminUser,
  publicUser,
  updateUserPassword,
  updateUserProfile,
} from '../db/store';
import {
  authRateLimiter,
  clearAuthCookie,
  requireAuth,
  setAuthCookie,
  signAuthToken,
  type AuthenticatedRequest,
} from '../middleware/auth';
import { sendPasswordResetEmail } from '../services/emailService';
import { loginSchema, profileUpdateSchema, registerSchema, sanitizeText } from '../utils/validation';

const router = express.Router();

const adminClaimSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required').max(80),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  department: z.string().trim().min(2, 'Department is required').max(64),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  passcode: z.string().optional(),
});

router.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid registration data.',
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { name, email, rollNumber, department, academicYear, password } = parsed.data;
    const existingEmail = await findUserByEmail(email);
    if (existingEmail) {
      res.status(409).json({ success: false, message: 'An account with this college email already exists.' });
      return;
    }
    const existingRoll = await findUserByRollNumber(rollNumber);
    if (existingRoll) {
      res.status(409).json({ success: false, message: 'This roll number is already registered.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    // Role is strictly forced to 'student' regardless of request body
    const user = await createUser({
      name: sanitizeText(name),
      email,
      passwordHash,
      rollNumber: sanitizeText(rollNumber).toUpperCase(),
      department: sanitizeText(department),
      academicYear: sanitizeText(academicYear),
      role: 'student',
    });

    const token = signAuthToken(user);
    setAuthCookie(req, res, token);

    res.status(201).json({
      success: true,
      token,
      user: publicUser(user),
    });
  } catch (err) {
    if ((err as Error).message === 'EMAIL_EXISTS') {
      res.status(409).json({ success: false, message: 'An account with this college email already exists.' });
      return;
    }
    if ((err as Error).message === 'ROLL_EXISTS') {
      res.status(409).json({ success: false, message: 'This roll number is already registered.' });
      return;
    }
    next(err);
  }
});

router.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Email and password are required.',
      });
      return;
    }

    const { email, password } = parsed.data;
    const user = await findUserByEmail(email);
    if (!user) {
      res.status(401).json({ success: false, message: 'Invalid email or password.' });
      return;
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      res.status(401).json({ success: false, message: 'Invalid email or password.' });
      return;
    }

    const token = signAuthToken(user);
    setAuthCookie(req, res, token);

    res.json({
      success: true,
      token,
      user: publicUser(user),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  clearAuthCookie(req, res);
  res.json({ success: true, message: 'Signed out successfully.' });
});

router.get('/session', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : typeof req.cookies?.cc_token === 'string'
          ? req.cookies.cc_token
          : null;
    if (!token) {
      res.json({ success: true, user: null });
      return;
    }
    const jwt = (await import('jsonwebtoken')).default;
    const { env: envCfg } = await import('../config/env');
    const { findUserById } = await import('../db/store');
    const decoded = jwt.verify(token, envCfg.jwtSecret) as { sub: string };
    const user = await findUserById(decoded.sub);
    res.json({ success: true, user: user ? publicUser(user) : null });
  } catch {
    res.json({ success: true, user: null });
  }
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({
    success: true,
    user: publicUser(req.user!),
  });
});

router.put('/profile', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid profile fields.',
      });
      return;
    }

    const updated = await updateUserProfile(req.user!.id, {
      name: sanitizeText(parsed.data.name),
      rollNumber: sanitizeText(parsed.data.rollNumber).toUpperCase(),
      department: sanitizeText(parsed.data.department),
      academicYear: sanitizeText(parsed.data.academicYear),
    });

    if (!updated) {
      res.status(404).json({ success: false, message: 'Account not found.' });
      return;
    }

    res.json({
      success: true,
      user: publicUser(updated),
    });
  } catch (err) {
    if ((err as Error).message === 'ROLL_EXISTS') {
      res.status(409).json({ success: false, message: 'Roll number is already assigned to another student.' });
      return;
    }
    next(err);
  }
});

router.post('/forgot-password', authRateLimiter, async (req, res, next) => {
  try {
    const emailParsed = z.object({ email: z.string().trim().email().toLowerCase() }).safeParse(req.body);
    if (!emailParsed.success) {
      res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
      return;
    }

    const user = await findUserByEmail(emailParsed.data.email);
    if (!user) {
      // Do not leak whether email exists
      res.json({
        success: true,
        message: 'If an account matches that email, password reset instructions have been prepared.',
        emailConfigured: Boolean(env.resend.apiKey),
      });
      return;
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await createPasswordResetToken(user.id, tokenHash, expiresAt);

    const resetBaseUrl = env.frontendUrl ? env.frontendUrl.split(',')[0].trim().replace(/\/$/, '') : env.appUrl;
    const resetUrl = `${resetBaseUrl}/reset-password?token=${rawToken}`;
    const emailResult = await sendPasswordResetEmail({
      to: user.email,
      studentName: user.name,
      resetUrl,
    });

    res.json({
      success: true,
      message: emailResult.configured
        ? 'Password reset instructions have been sent to your email.'
        : 'Resend email service is not configured. Configure RESEND_API_KEY to send reset emails.',
      emailStatus: emailResult,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      token: z.string().min(10, 'Invalid reset token.'),
      password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid password reset request.',
      });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(parsed.data.token).digest('hex');
    const userId = await consumePasswordResetToken(tokenHash);
    if (!userId) {
      res.status(400).json({ success: false, message: 'Reset token is invalid or has expired.' });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    await updateUserPassword(userId, passwordHash);

    res.json({ success: true, message: 'Password updated. You can now sign in.' });
  } catch (err) {
    next(err);
  }
});

router.get('/admin-status', async (_req, res, next) => {
  try {
    const adminExists = await hasAdminUser();
    res.json({
      success: true,
      hasAdmin: adminExists,
      passcodeConfigured: Boolean(env.adminSetupPasscode),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/admin-claim', authRateLimiter, async (req, res, next) => {
  try {
    const adminExists = await hasAdminUser();
    const hasPasscodeEnv = Boolean(env.adminSetupPasscode);

    if (adminExists && !hasPasscodeEnv) {
      res.status(403).json({
        success: false,
        message: 'Administrator account has already been claimed. Sign in with your admin credentials.',
      });
      return;
    }

    const parsed = adminClaimSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid admin setup input.',
      });
      return;
    }

    if (hasPasscodeEnv) {
      const provided = parsed.data.passcode || '';
      const expectedBuf = Buffer.from(env.adminSetupPasscode);
      const providedBuf = Buffer.from(provided);
      if (
        expectedBuf.length !== providedBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, providedBuf)
      ) {
        res.status(403).json({ success: false, message: 'Invalid admin setup passcode.' });
        return;
      }
    }

    const existingEmail = await findUserByEmail(parsed.data.email);
    if (existingEmail) {
      res.status(409).json({ success: false, message: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const adminUser = await createUser({
      name: sanitizeText(parsed.data.name),
      email: parsed.data.email,
      passwordHash,
      rollNumber: `ADMIN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      department: sanitizeText(parsed.data.department),
      academicYear: 'Administration',
      role: 'admin',
    });

    const token = signAuthToken(adminUser);
    setAuthCookie(req, res, token);

    res.status(201).json({
      success: true,
      token,
      user: publicUser(adminUser),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
