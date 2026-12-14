import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Button3D from '../components/Button3D';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import type { UserProfile } from '../utils/campusMath';

const ACADEMIC_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'];

export function LoginPage() {
  const { setUser, notify } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; token?: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      setUser(res.user, res.token ?? null);
      notify(`Welcome back, ${res.user.name}.`, 'success');
      if (redirect && redirect.startsWith('/')) {
        navigate(redirect);
      } else {
        navigate(res.user.role === 'admin' ? '/admin' : '/dashboard');
      }
    } catch (err) {
      const msg = (err as Error).message || 'Invalid credentials.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-8">
        <h1 className="font-display text-2xl font-bold text-white">Sign In to CampusConnect</h1>
        <p className="mt-1.5 text-sm text-[#A5ADC0]">
          Access your student passes, registrations, or administrator console.
        </p>

        {error && (
          <div role="alert" className="mt-5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
              College Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@university.edu"
              className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white placeholder-[#A5ADC0]/50 focus:border-[#42C8F5] focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="login-password" className="text-xs font-medium text-[#A5ADC0]">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs font-medium text-[#42C8F5] hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white placeholder-[#A5ADC0]/50 focus:border-[#42C8F5] focus:outline-none"
            />
          </div>

          <Button3D type="submit" disabled={submitting} haptic="medium" className="w-full">
            {submitting ? 'Signing In...' : 'Sign In'}
          </Button3D>
        </form>

        <div className="mt-6 space-y-2 border-t border-white/[0.08] pt-5 text-center text-xs text-[#A5ADC0]">
          <p>
            New to CampusConnect?{' '}
            <Link to="/register" className="font-semibold text-white hover:text-[#42C8F5]">
              Create a student account
            </Link>
          </p>
          <p>
            Event administrator?{' '}
            <Link to="/admin" className="font-semibold text-[#42C8F5] hover:underline">
              Open Admin Console
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}

export function RegisterPage() {
  const { setUser, notify } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    rollNumber: '',
    department: '',
    academicYear: '2nd Year',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (form.name.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Please enter a valid college email address.');
      return;
    }
    if (form.rollNumber.trim().length < 3) {
      setError('Roll number must be at least 3 characters.');
      return;
    }
    if (form.department.trim().length < 2) {
      setError('Please enter your academic department.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; token?: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          rollNumber: form.rollNumber.trim(),
          department: form.department.trim(),
          academicYear: form.academicYear,
          password: form.password,
        }),
      });
      setUser(res.user, res.token ?? null);
      notify('Student account created.', 'success');
      navigate('/dashboard');
    } catch (err) {
      const msg = (err as Error).message || 'Could not create account.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-lg flex-col justify-center px-4 py-12">
      <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-8">
        <h1 className="font-display text-2xl font-bold text-white">Create Student Account</h1>
        <p className="mt-1.5 text-sm text-[#A5ADC0]">
          Register with your university details to RSVP for events and track passes.
        </p>

        {error && (
          <div role="alert" className="mt-5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="reg-name" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
              Full Name
            </label>
            <input
              id="reg-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Aarav Sharma"
              className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white placeholder-[#A5ADC0]/50 focus:border-[#42C8F5] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
              College Email
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="aarav.sharma@university.edu"
              className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white placeholder-[#A5ADC0]/50 focus:border-[#42C8F5] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-roll" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
                Roll Number
              </label>
              <input
                id="reg-roll"
                type="text"
                required
                value={form.rollNumber}
                onChange={(e) => setForm((f) => ({ ...f, rollNumber: e.target.value }))}
                placeholder="CS2024042"
                className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white placeholder-[#A5ADC0]/50 focus:border-[#42C8F5] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-year" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
                Academic Year
              </label>
              <select
                id="reg-year"
                value={form.academicYear}
                onChange={(e) => setForm((f) => ({ ...f, academicYear: e.target.value }))}
                className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
              >
                {ACADEMIC_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="reg-dept" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
              Department
            </label>
            <input
              id="reg-dept"
              type="text"
              required
              value={form.department}
              onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
              placeholder="Computer Science & Engineering"
              className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white placeholder-[#A5ADC0]/50 focus:border-[#42C8F5] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-password" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="Min 8 characters"
                className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white placeholder-[#A5ADC0]/50 focus:border-[#42C8F5] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-confirm" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
                Confirm Password
              </label>
              <input
                id="reg-confirm"
                type="password"
                required
                value={form.confirmPassword}
                onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                placeholder="Re-enter password"
                className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white placeholder-[#A5ADC0]/50 focus:border-[#42C8F5] focus:outline-none"
              />
            </div>
          </div>

          <Button3D type="submit" disabled={submitting} haptic="medium" className="w-full">
            {submitting ? 'Creating Account...' : 'Create Student Account'}
          </Button3D>
        </form>

        <p className="mt-6 border-t border-white/[0.08] pt-5 text-center text-xs text-[#A5ADC0]">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-white hover:text-[#42C8F5]">
            Sign in instead
          </Link>
        </p>
      </div>
    </main>
  );
}

export function ForgotPasswordPage() {
  const { notify } = useAuth();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResultMessage(null);
    if (!email.trim()) {
      setError('Enter your registered email address.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        }
      );
      setResultMessage(res.message);
      notify('Password reset request processed.', 'info');
    } catch (err) {
      setError((err as Error).message || 'Could not process request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-8">
        <h1 className="font-display text-2xl font-bold text-white">Forgot Password</h1>
        <p className="mt-1.5 text-sm text-[#A5ADC0]">
          Enter your college email to receive a password reset link via Resend.
        </p>

        {error && (
          <div role="alert" className="mt-5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}
        {resultMessage && (
          <div role="status" className="mt-5 rounded-lg border border-[#42C8F5]/40 bg-[#42C8F5]/10 px-4 py-3 text-xs text-white">
            {resultMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="forgot-email" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
              College Email
            </label>
            <input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@university.edu"
              className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
            />
          </div>
          <Button3D type="submit" disabled={submitting} className="w-full">
            {submitting ? 'Sending...' : 'Send Reset Link'}
          </Button3D>
        </form>

        <p className="mt-6 text-center text-xs text-[#A5ADC0]">
          <Link to="/login" className="font-semibold text-[#42C8F5] hover:underline">
            Return to Sign In
          </Link>
        </p>
      </div>
    </main>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useAuth();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim(), password }),
      });
      notify('Password updated. Please sign in.', 'success');
      navigate('/login');
    } catch (err) {
      setError((err as Error).message || 'Reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-8">
        <h1 className="font-display text-2xl font-bold text-white">Reset Password</h1>
        <p className="mt-1.5 text-sm text-[#A5ADC0]">Choose a new password for your account.</p>

        {error && (
          <div role="alert" className="mt-5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reset-token" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
              Reset Token
            </label>
            <input
              id="reset-token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="reset-password" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
              New Password
            </label>
            <input
              id="reset-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 characters"
              className="h-11 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3.5 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
            />
          </div>
          <Button3D type="submit" disabled={submitting} className="w-full">
            {submitting ? 'Updating...' : 'Update Password'}
          </Button3D>
        </form>
      </div>
    </main>
  );
}
