import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BarChart3,
  Bell,
  Calendar,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import Button3D from '../components/Button3D';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import {
  EVENT_CATEGORIES,
  formatEventDate,
  type AnnouncementItem,
  type CampusEvent,
  type EventCategory,
  type RegistrationItem,
  type UserProfile,
} from '../utils/campusMath';
import { triggerHaptic } from '../utils/haptics';

interface AdminDashboardResponse {
  success: boolean;
  summary: {
    totalEvents: number;
    upcomingEvents: number;
    totalStudents: number;
    totalConfirmedRegistrations: number;
    totalCapacity: number;
    fillRate: number;
    announcementsCount: number;
  };
  byCategory: { category: string; events: number; registrations: number; capacity: number }[];
  byDepartment: { department: string; count: number }[];
  topEvents: {
    id: string;
    title: string;
    category: string;
    registeredCount: number;
    maxParticipants: number;
    fillPercent: number;
    status: string;
  }[];
  recentRegistrations: {
    id: string;
    registrationDate: string;
    eventTitle: string;
    studentName: string;
    rollNumber: string;
  }[];
  integrations: {
    database: { mode: string; configured: boolean; label: string };
    cloudinary: { configured: boolean; label: string };
    resend: { configured: boolean; label: string };
    googleCalendar: { oauthConfigured: boolean; directLinksEnabled: boolean; label: string };
  };
}

const EMPTY_EVENT_FORM = {
  title: '',
  description: '',
  category: 'Technical' as EventCategory,
  posterUrl: '/src/assets/images/poster_hackathon_ai_1797164382460.jpg',
  date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  startTime: '10:00',
  endTime: '16:00',
  venue: '',
  registrationDeadline: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
  maxParticipants: 100,
  organizer: '',
  fee: 0,
  featured: false,
  rulesText: 'Valid student ID required at venue check-in.',
  status: 'upcoming' as CampusEvent['status'],
};

export default function AdminDashboardPage() {
  const { user, loading: authLoading, setUser, notify, logout } = useAuth();

  const [adminStatus, setAdminStatus] = useState<{ hasAdmin: boolean; passcodeConfigured: boolean } | null>(null);
  const [claimForm, setClaimForm] = useState({
    name: '',
    email: '',
    department: 'Student Affairs & Events',
    password: '',
    passcode: '',
  });
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [tab, setTab] = useState<'overview' | 'events' | 'registrations' | 'announcements'>('overview');
  const [analytics, setAnalytics] = useState<AdminDashboardResponse | null>(null);
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [studentSearch, setStudentSearch] = useState('');

  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [eventRegistrations, setEventRegistrations] = useState<RegistrationItem[]>([]);

  // Event Editor State
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState(EMPTY_EVENT_FORM);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);

  // Announcement Form State
  const [annForm, setAnnForm] = useState({ title: '', message: '', eventId: '' });
  const [savingAnn, setSavingAnn] = useState(false);

  const loadAdminStatus = useCallback(async () => {
    try {
      const res = await apiRequest<{ success: boolean; hasAdmin: boolean; passcodeConfigured: boolean }>(
        '/api/auth/admin-status'
      );
      setAdminStatus({ hasAdmin: res.hasAdmin, passcodeConfigured: res.passcodeConfigured });
    } catch {
      // ignore
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    try {
      const [dashRes, evRes, annRes, usersRes] = await Promise.all([
        apiRequest<AdminDashboardResponse>('/api/admin/dashboard'),
        apiRequest<{ success: boolean; events: CampusEvent[] }>('/api/events?limit=50'),
        apiRequest<{ success: boolean; announcements: AnnouncementItem[] }>('/api/announcements'),
        apiRequest<{ success: boolean; users: UserProfile[] }>('/api/admin/users'),
      ]);
      setAnalytics(dashRes);
      setEvents(evRes.events);
      setAnnouncements(annRes.announcements);
      setStudents(usersRes.users);
      if (evRes.events.length > 0 && !selectedEventId) {
        setSelectedEventId(evRes.events[0].id);
      }
    } catch (err) {
      notify((err as Error).message || 'Failed to load admin console.', 'error');
    }
  }, [notify, selectedEventId]);

  useEffect(() => {
    if (!user || user.role !== 'admin') {
      loadAdminStatus();
    } else {
      loadAdminData();
    }
  }, [user, loadAdminStatus, loadAdminData]);

  useEffect(() => {
    if (user?.role === 'admin' && selectedEventId) {
      apiRequest<{ success: boolean; registrations: RegistrationItem[] }>(
        `/api/registrations/event/${selectedEventId}`
      )
        .then((res) => setEventRegistrations(res.registrations))
        .catch(() => setEventRegistrations([]));
    }
  }, [user, selectedEventId]);

  const handleAdminClaim = async (e: FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; token?: string; user: UserProfile }>('/api/auth/admin-claim', {
        method: 'POST',
        body: JSON.stringify(claimForm),
      });
      setUser(res.user, res.token ?? null);
      notify('Administrator account initialized.', 'success');
    } catch (err) {
      notify((err as Error).message || 'Could not initialize admin account.', 'error');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; token?: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(loginForm),
      });
      if (res.user.role !== 'admin') {
        notify('This account does not have administrator permissions.', 'error');
      }
      setUser(res.user, res.token ?? null);
    } catch (err) {
      notify((err as Error).message || 'Invalid credentials.', 'error');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handlePosterUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPoster(true);
    try {
      const fd = new FormData();
      fd.append('poster', file);
      const res = await apiRequest<{ success: boolean; url: string; provider: string; note?: string }>(
        '/api/events/upload-poster',
        {
          method: 'POST',
          body: fd,
        }
      );
      setEventForm((f) => ({ ...f, posterUrl: res.url }));
      notify(res.note || `Poster uploaded via ${res.provider}.`, 'success');
    } catch (err) {
      notify((err as Error).message || 'Poster upload failed.', 'error');
    } finally {
      setUploadingPoster(false);
    }
  };

  const openCreateEvent = () => {
    setEditingEventId(null);
    setEventForm(EMPTY_EVENT_FORM);
    setShowEventModal(true);
  };

  const openEditEvent = (ev: CampusEvent) => {
    setEditingEventId(ev.id);
    setEventForm({
      title: ev.title,
      description: ev.description,
      category: ev.category,
      posterUrl: ev.posterUrl,
      date: ev.date,
      startTime: ev.startTime,
      endTime: ev.endTime,
      venue: ev.venue,
      registrationDeadline: ev.registrationDeadline,
      maxParticipants: ev.maxParticipants,
      organizer: ev.organizer,
      fee: ev.fee,
      featured: ev.featured,
      rulesText: ev.rules.join('\n'),
      status: ev.status,
    });
    setShowEventModal(true);
  };

  const handleSaveEvent = async (e: FormEvent) => {
    e.preventDefault();
    setSavingEvent(true);
    try {
      const payload = {
        title: eventForm.title,
        description: eventForm.description,
        category: eventForm.category,
        posterUrl: eventForm.posterUrl,
        date: eventForm.date,
        startTime: eventForm.startTime,
        endTime: eventForm.endTime,
        venue: eventForm.venue,
        registrationDeadline: eventForm.registrationDeadline,
        maxParticipants: Number(eventForm.maxParticipants),
        organizer: eventForm.organizer,
        fee: Number(eventForm.fee),
        featured: eventForm.featured,
        rules: eventForm.rulesText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        status: eventForm.status,
      };

      if (editingEventId) {
        await apiRequest(`/api/events/${editingEventId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Event updated.', 'success');
      } else {
        await apiRequest('/api/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('New event published.', 'success');
      }
      setShowEventModal(false);
      await loadAdminData();
    } catch (err) {
      notify((err as Error).message || 'Could not save event.', 'error');
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDeleteEvent = async (ev: CampusEvent) => {
    try {
      await apiRequest(`/api/events/${ev.id}`, { method: 'DELETE' });
      notify(`Deleted "${ev.title}".`, 'info');
      await loadAdminData();
    } catch (err) {
      notify((err as Error).message || 'Failed to delete event.', 'error');
    }
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAnn(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        emailStatus?: { message: string };
      }>('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annForm.title,
          message: annForm.message,
          eventId: annForm.eventId || null,
        }),
      });
      setAnnForm({ title: '', message: '', eventId: '' });
      notify(res.emailStatus?.message || 'Announcement published.', 'success');
      await loadAdminData();
    } catch (err) {
      notify((err as Error).message || 'Could not publish announcement.', 'error');
    } finally {
      setSavingAnn(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await apiRequest(`/api/announcements/${id}`, { method: 'DELETE' });
      notify('Announcement removed.', 'info');
      await loadAdminData();
    } catch (err) {
      notify((err as Error).message || 'Unable to delete announcement.', 'error');
    }
  };

  const handleStudentSearch = async (query: string) => {
    setStudentSearch(query);
    try {
      const res = await apiRequest<{ success: boolean; users: UserProfile[] }>(
        `/api/admin/users?search=${encodeURIComponent(query)}`
      );
      setStudents(res.users);
    } catch {
      // ignore transient typing errors
    }
  };

  if (authLoading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-xl border border-white/[0.09] bg-[#151A2B]" />
      </main>
    );
  }

  // Non-admin logged in student
  if (user && user.role !== 'admin') {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-8">
          <h1 className="font-display text-2xl font-bold text-white">Administrator Access Required</h1>
          <p className="mt-2 text-sm text-[#A5ADC0]">
            You are currently signed in as a student ({user.email}). Sign out to log in with an administrator account.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button3D type="button" variant="secondary" onClick={logout}>
              Sign Out &amp; Switch Account
            </Button3D>
          </div>
        </div>
      </main>
    );
  }

  // Unauthenticated admin gate (one-time bootstrap claim or sign in)
  if (!user) {
    const showBootstrap = adminStatus && !adminStatus.hasAdmin;
    return (
      <main className="mx-auto max-w-lg px-4 py-14">
        <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-8">
          {showBootstrap ? (
            <>
              <h1 className="font-display text-2xl font-bold text-white">
                Initialize Administrator Account
              </h1>
              <p className="mt-1.5 text-sm text-[#A5ADC0]">
                No administrator has been configured yet. Complete this one-time setup to claim the CampusConnect Admin Console.
              </p>
              <form onSubmit={handleAdminClaim} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="claim-name" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Administrator Name
                  </label>
                  <input
                    id="claim-name"
                    type="text"
                    required
                    value={claimForm.name}
                    onChange={(e) => setClaimForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Dr. Elena Vance"
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="claim-email" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Administrator Email
                  </label>
                  <input
                    id="claim-email"
                    type="email"
                    required
                    value={claimForm.email}
                    onChange={(e) => setClaimForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="admin@university.edu"
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="claim-dept" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Office / Department
                  </label>
                  <input
                    id="claim-dept"
                    type="text"
                    required
                    value={claimForm.department}
                    onChange={(e) => setClaimForm((f) => ({ ...f, department: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="claim-pass" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Password (min 8 characters)
                  </label>
                  <input
                    id="claim-pass"
                    type="password"
                    required
                    value={claimForm.password}
                    onChange={(e) => setClaimForm((f) => ({ ...f, password: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                {adminStatus.passcodeConfigured && (
                  <div>
                    <label htmlFor="claim-code" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                      Admin Setup Passcode
                    </label>
                    <input
                      id="claim-code"
                      type="password"
                      required
                      value={claimForm.passcode}
                      onChange={(e) => setClaimForm((f) => ({ ...f, passcode: e.target.value }))}
                      className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                    />
                  </div>
                )}
                <Button3D type="submit" disabled={authSubmitting} className="w-full">
                  {authSubmitting ? 'Creating Admin...' : 'Claim Admin Console'}
                </Button3D>
              </form>
            </>
          ) : (
            <>
              <h1 className="font-display text-2xl font-bold text-white">Administrator Sign In</h1>
              <p className="mt-1.5 text-sm text-[#A5ADC0]">
                Sign in with your CampusConnect administrator credentials.
              </p>
              <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="adm-email" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Email
                  </label>
                  <input
                    id="adm-email"
                    type="email"
                    required
                    value={loginForm.email}
                    onChange={(e) => setLoginForm((f) => ({ ...f, email: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-pass" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Password
                  </label>
                  <input
                    id="adm-pass"
                    type="password"
                    required
                    value={loginForm.password}
                    onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                <Button3D type="submit" disabled={authSubmitting} className="w-full">
                  {authSubmitting ? 'Signing In...' : 'Sign In as Admin'}
                </Button3D>
              </form>
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Top Bar */}
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-[#42C8F5]">
            Administrator Console · {user.name}
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-white">
            Campus Event Operations
          </h1>
        </div>
        <Button3D type="button" onClick={openCreateEvent} haptic="medium">
          <Plus className="h-4 w-4" />
          <span>Create Event</span>
        </Button3D>
      </div>

      {/* Navigation Tabs */}
      <div className="mb-8 overflow-x-auto">
        <div role="tablist" aria-label="Admin Sections" className="inline-flex rounded-lg border border-white/[0.09] bg-[#101626] p-1">
          {[
            { id: 'overview', label: 'Analytics Overview', icon: BarChart3 },
            { id: 'events', label: `Manage Events (${events.length})`, icon: Calendar },
            { id: 'registrations', label: 'Registrations & Students', icon: Users },
            { id: 'announcements', label: `Announcements (${announcements.length})`, icon: Bell },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => {
                triggerHaptic('light');
                setTab(item.id as typeof tab);
              }}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                tab === item.id ? 'bg-[#815BFF] text-white' : 'text-[#A5ADC0] hover:text-white'
              }`}
            >
              <item.icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Overview & Analytics */}
      {tab === 'overview' && analytics && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 divide-y divide-white/[0.08] rounded-xl border border-white/[0.09] bg-[#101626] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-5">
              <p className="text-xs text-[#A5ADC0]">Total Events</p>
              <p className="font-mono-tabular mt-1 text-2xl font-bold text-white">
                {analytics.summary.totalEvents}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#A5ADC0]">Registered Students</p>
              <p className="font-mono-tabular mt-1 text-2xl font-bold text-white">
                {analytics.summary.totalStudents}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#A5ADC0]">Confirmed Seat Bookings</p>
              <p className="font-mono-tabular mt-1 text-2xl font-bold text-[#42C8F5]">
                {analytics.summary.totalConfirmedRegistrations}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#A5ADC0]">Campus Capacity Fill Rate</p>
              <p className="font-mono-tabular mt-1 text-2xl font-bold text-white">
                {analytics.summary.fillRate}%
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6 lg:col-span-7">
              <h2 className="font-display mb-4 text-lg font-semibold text-white">
                Category Demand &amp; Capacity
              </h2>
              <div className="space-y-4">
                {analytics.byCategory.map((cat) => {
                  const pct = cat.capacity > 0 ? Math.round((cat.registrations / cat.capacity) * 100) : 0;
                  return (
                    <div key={cat.category}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-white">{cat.category}</span>
                        <span className="font-mono-tabular text-[#A5ADC0]">
                          {cat.registrations} / {cat.capacity} seats ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#080B16]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#815BFF] to-[#42C8F5]"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6 lg:col-span-5">
              <h2 className="font-display mb-2 text-lg font-semibold text-white">
                Connected Services Status
              </h2>
              <ul className="divide-y divide-white/[0.08] text-xs">
                {[
                  { name: 'Database Engine', info: analytics.integrations.database.label, ok: true },
                  {
                    name: 'Cloudinary Media',
                    info: analytics.integrations.cloudinary.label,
                    ok: analytics.integrations.cloudinary.configured,
                  },
                  {
                    name: 'Resend Email',
                    info: analytics.integrations.resend.label,
                    ok: analytics.integrations.resend.configured,
                  },
                  {
                    name: 'Google Calendar',
                    info: analytics.integrations.googleCalendar.label,
                    ok: analytics.integrations.googleCalendar.directLinksEnabled,
                  },
                ].map((svc) => (
                  <li key={svc.name} className="py-3.5 first:pt-2 last:pb-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{svc.name}</span>
                      <span className={svc.ok ? 'text-emerald-400' : 'text-amber-400'}>
                        {svc.ok ? 'Active' : 'Needs Env Config'}
                      </span>
                    </div>
                    <p className="mt-1 text-[#A5ADC0]">{svc.info}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="overflow-hidden rounded-xl border border-white/[0.09] bg-[#151A2B]">
            <div className="border-b border-white/[0.08] px-6 py-4">
              <h2 className="font-display text-lg font-semibold text-white">Recent Student Registrations</h2>
            </div>
            {analytics.recentRegistrations.length === 0 ? (
              <p className="p-6 text-sm text-[#A5ADC0]">No student registrations recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/[0.08] text-xs text-[#A5ADC0]">
                    <tr>
                      <th className="px-6 py-3">Student</th>
                      <th className="px-6 py-3">Roll Number</th>
                      <th className="px-6 py-3">Event</th>
                      <th className="px-6 py-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {analytics.recentRegistrations.map((r) => (
                      <tr key={r.id} className="hover:bg-white/[0.02]">
                        <td className="px-6 py-3 font-medium text-white">{r.studentName}</td>
                        <td className="font-mono-tabular px-6 py-3 text-xs text-[#A5ADC0]">{r.rollNumber}</td>
                        <td className="px-6 py-3 text-[#A5ADC0]">{r.eventTitle}</td>
                        <td className="font-mono-tabular px-6 py-3 text-right text-xs text-[#A5ADC0]">
                          {new Date(r.registrationDate).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Manage Events */}
      {tab === 'events' && (
        <section className="overflow-hidden rounded-xl border border-white/[0.09] bg-[#151A2B]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/[0.08] text-xs text-[#A5ADC0]">
                <tr>
                  <th className="px-5 py-3.5">Event Title</th>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5 text-right">Seats</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5 font-medium text-white">{ev.title}</td>
                    <td className="px-5 py-3.5 text-xs text-[#A5ADC0]">{ev.category}</td>
                    <td className="font-mono-tabular px-5 py-3.5 text-xs text-[#A5ADC0]">
                      {formatEventDate(ev.date)}
                    </td>
                    <td className="font-mono-tabular px-5 py-3.5 text-right text-xs text-white">
                      {ev.registeredCount} / {ev.maxParticipants}
                    </td>
                    <td className="px-5 py-3.5 text-xs capitalize text-[#42C8F5]">{ev.status}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditEvent(ev)}
                          aria-label={`Edit ${ev.title}`}
                          className="rounded-md border border-white/[0.1] bg-[#101626] p-1.5 text-[#A5ADC0] hover:text-white"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev)}
                          aria-label={`Delete ${ev.title}`}
                          className="rounded-md border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Registrations & Students Directory */}
      {tab === 'registrations' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6 lg:col-span-6">
            <h2 className="font-display text-lg font-semibold text-white">Event Roster</h2>
            <div className="mt-3">
              <label htmlFor="roster-event" className="sr-only">
                Select event to view participants
              </label>
              <select
                id="roster-event"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.registeredCount}/{ev.maxParticipants})
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-5 divide-y divide-white/[0.07]">
              {eventRegistrations.length === 0 ? (
                <p className="py-6 text-sm text-[#A5ADC0]">No students registered for this event yet.</p>
              ) : (
                eventRegistrations.map((reg) => (
                  <div key={reg.id} className="flex items-center justify-between py-3 text-xs">
                    <div>
                      <p className="font-semibold text-white">{reg.student?.name || 'Student'}</p>
                      <p className="text-[#A5ADC0]">
                        {reg.student?.email} · {reg.student?.rollNumber}
                      </p>
                    </div>
                    <span
                      className={`font-semibold capitalize ${
                        reg.status === 'confirmed' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {reg.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6 lg:col-span-6">
            <h2 className="font-display text-lg font-semibold text-white">Student Directory</h2>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A5ADC0]" />
              <input
                type="search"
                value={studentSearch}
                onChange={(e) => handleStudentSearch(e.target.value)}
                placeholder="Search by name, email, roll number, or department..."
                aria-label="Search students"
                className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] pl-9 pr-3 text-sm text-white"
              />
            </div>

            <div className="mt-5 divide-y divide-white/[0.07]">
              {students.length === 0 ? (
                <p className="py-6 text-sm text-[#A5ADC0]">No matching student records found.</p>
              ) : (
                students.map((st) => (
                  <div key={st.id} className="flex items-center justify-between py-3 text-xs">
                    <div>
                      <p className="font-semibold text-white">
                        {st.name}{' '}
                        <span className="font-normal text-[#42C8F5]">({st.role})</span>
                      </p>
                      <p className="text-[#A5ADC0]">
                        {st.email} · {st.department} · {st.academicYear}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-[#A5ADC0]">{st.rollNumber}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Announcements Manager */}
      {tab === 'announcements' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6 lg:col-span-5">
            <h2 className="font-display text-lg font-semibold text-white">Publish Announcement</h2>
            <form onSubmit={handleCreateAnnouncement} className="mt-4 space-y-4">
              <div>
                <label htmlFor="ann-title" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                  Title
                </label>
                <input
                  id="ann-title"
                  type="text"
                  required
                  value={annForm.title}
                  onChange={(e) => setAnnForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Schedule update or check-in notice"
                  className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                />
              </div>

              <div>
                <label htmlFor="ann-event" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                  Linked Event (Optional)
                </label>
                <select
                  id="ann-event"
                  value={annForm.eventId}
                  onChange={(e) => setAnnForm((f) => ({ ...f, eventId: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                >
                  <option value="">General Campus Bulletin</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ann-msg" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                  Message
                </label>
                <textarea
                  id="ann-msg"
                  required
                  rows={4}
                  value={annForm.message}
                  onChange={(e) => setAnnForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="Write details for students..."
                  className="w-full rounded-lg border border-white/[0.12] bg-[#101626] p-3 text-sm text-white"
                />
              </div>

              <Button3D type="submit" disabled={savingAnn} className="w-full">
                {savingAnn ? 'Publishing...' : 'Publish Announcement'}
              </Button3D>
            </form>
          </section>

          <section className="space-y-4 lg:col-span-7">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className="flex items-start justify-between gap-4 rounded-xl border border-white/[0.09] bg-[#151A2B] p-5"
              >
                <div>
                  <p className="font-mono-tabular text-xs text-[#42C8F5]">
                    {new Date(ann.publishedAt).toLocaleDateString()}
                    {ann.eventTitle ? ` · ${ann.eventTitle}` : ''}
                  </p>
                  <h3 className="font-display mt-1 text-base font-semibold text-white">
                    {ann.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#A5ADC0]">{ann.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteAnnouncement(ann.id)}
                  aria-label={`Delete announcement ${ann.title}`}
                  className="rounded-md border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* Event Create / Edit Modal */}
      {showEventModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingEventId ? 'Edit Event' : 'Create Event'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-white/[0.12] bg-[#151A2B] p-6">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">
                {editingEventId ? 'Edit Campus Event' : 'Create Campus Event'}
              </h2>
              <button
                type="button"
                onClick={() => setShowEventModal(false)}
                className="text-sm text-[#A5ADC0] hover:text-white"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-4">
              <div>
                <label htmlFor="ev-title" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                  Event Title
                </label>
                <input
                  id="ev-title"
                  type="text"
                  required
                  value={eventForm.title}
                  onChange={(e) => setEventForm((f) => ({ ...f, title: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ev-cat" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Category
                  </label>
                  <select
                    id="ev-cat"
                    value={eventForm.category}
                    onChange={(e) =>
                      setEventForm((f) => ({ ...f, category: e.target.value as EventCategory }))
                    }
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  >
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ev-org" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Organizer
                  </label>
                  <input
                    id="ev-org"
                    type="text"
                    required
                    value={eventForm.organizer}
                    onChange={(e) => setEventForm((f) => ({ ...f, organizer: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ev-desc" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                  Description
                </label>
                <textarea
                  id="ev-desc"
                  required
                  rows={3}
                  value={eventForm.description}
                  onChange={(e) => setEventForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full rounded-lg border border-white/[0.12] bg-[#101626] p-3 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="ev-date" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Event Date
                  </label>
                  <input
                    id="ev-date"
                    type="date"
                    required
                    value={eventForm.date}
                    onChange={(e) => setEventForm((f) => ({ ...f, date: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="ev-start" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Start Time
                  </label>
                  <input
                    id="ev-start"
                    type="time"
                    required
                    value={eventForm.startTime}
                    onChange={(e) => setEventForm((f) => ({ ...f, startTime: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="ev-end" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    End Time
                  </label>
                  <input
                    id="ev-end"
                    type="time"
                    required
                    value={eventForm.endTime}
                    onChange={(e) => setEventForm((f) => ({ ...f, endTime: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ev-venue" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Venue
                  </label>
                  <input
                    id="ev-venue"
                    type="text"
                    required
                    value={eventForm.venue}
                    onChange={(e) => setEventForm((f) => ({ ...f, venue: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="ev-deadline" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Registration Deadline
                  </label>
                  <input
                    id="ev-deadline"
                    type="date"
                    required
                    value={eventForm.registrationDeadline}
                    onChange={(e) =>
                      setEventForm((f) => ({ ...f, registrationDeadline: e.target.value }))
                    }
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="ev-cap" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Max Capacity
                  </label>
                  <input
                    id="ev-cap"
                    type="number"
                    min={1}
                    required
                    value={eventForm.maxParticipants}
                    onChange={(e) =>
                      setEventForm((f) => ({ ...f, maxParticipants: Number(e.target.value) }))
                    }
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="ev-fee" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Entry Fee ($)
                  </label>
                  <input
                    id="ev-fee"
                    type="number"
                    min={0}
                    value={eventForm.fee}
                    onChange={(e) => setEventForm((f) => ({ ...f, fee: Number(e.target.value) }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="ev-status" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                    Status
                  </label>
                  <select
                    id="ev-status"
                    value={eventForm.status}
                    onChange={(e) =>
                      setEventForm((f) => ({
                        ...f,
                        status: e.target.value as CampusEvent['status'],
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  >
                    <option value="upcoming">Upcoming</option>
                    <option value="ongoing">Ongoing</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ev-poster" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                  Poster Image URL or Upload (Cloudinary / Local)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="ev-poster"
                    type="text"
                    required
                    value={eventForm.posterUrl}
                    onChange={(e) => setEventForm((f) => ({ ...f, posterUrl: e.target.value }))}
                    className="h-10 flex-1 rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white"
                  />
                  <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-[#101626] px-4 text-xs font-semibold text-white hover:bg-[#192036]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingPoster ? 'Uploading...' : 'Upload Poster'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePosterUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label htmlFor="ev-rules" className="mb-1 block text-xs font-medium text-[#A5ADC0]">
                  Rules &amp; Guidelines (one per line)
                </label>
                <textarea
                  id="ev-rules"
                  rows={2}
                  value={eventForm.rulesText}
                  onChange={(e) => setEventForm((f) => ({ ...f, rulesText: e.target.value }))}
                  className="w-full rounded-lg border border-white/[0.12] bg-[#101626] p-3 text-sm text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#A5ADC0]">
                <input
                  type="checkbox"
                  checked={eventForm.featured}
                  onChange={(e) => setEventForm((f) => ({ ...f, featured: e.target.checked }))}
                />
                <span>Feature this event on the CampusConnect homepage</span>
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEventModal(false)}
                  className="rounded-lg border border-white/[0.12] px-4 py-2 text-xs font-semibold text-[#A5ADC0] hover:text-white"
                >
                  Cancel
                </button>
                <Button3D type="submit" disabled={savingEvent}>
                  {savingEvent ? 'Saving...' : editingEventId ? 'Save Changes' : 'Publish Event'}
                </Button3D>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
