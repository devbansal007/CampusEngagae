import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Bell, CalendarPlus, Download, Smartphone, Trash2 } from 'lucide-react';
import Button3D from '../components/Button3D';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadAuthorizedFile } from '../services/api';
import {
  formatEventDate,
  formatTimeRange,
  type AnnouncementItem,
  type RegistrationItem,
  type UserProfile,
} from '../utils/campusMath';
import { isHapticSupported, triggerHaptic } from '../utils/haptics';

const ACADEMIC_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'];

export default function StudentDashboardPage() {
  const { user, loading: authLoading, setUser, notify, hapticsEnabled, toggleHaptics } = useAuth();
  const [activeTab, setActiveTab] = useState<'registrations' | 'announcements' | 'profile'>('registrations');
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const [profileForm, setProfileForm] = useState({
    name: '',
    rollNumber: '',
    department: '',
    academicYear: '2nd Year',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [regRes, annRes] = await Promise.all([
        apiRequest<{ success: boolean; registrations: RegistrationItem[] }>('/api/registrations/my'),
        apiRequest<{ success: boolean; announcements: AnnouncementItem[] }>('/api/announcements'),
      ]);
      setRegistrations(regRes.registrations);
      setAnnouncements(annRes.announcements);
    } catch (err) {
      notify((err as Error).message || 'Could not load dashboard data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name,
        rollNumber: user.rollNumber,
        department: user.department,
        academicYear: user.academicYear,
      });
      loadDashboard();
    }
  }, [user, loadDashboard]);

  if (authLoading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-xl border border-white/[0.09] bg-[#151A2B]" />
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=/dashboard" replace />;
  }

  const confirmedRegs = registrations.filter((r) => r.status === 'confirmed');
  const upcomingRegs = confirmedRegs.filter((r) => r.event && r.event.status === 'upcoming');
  const historyRegs = registrations.filter((r) => r.status === 'cancelled' || r.event?.status === 'completed');

  const handleCancelRegistration = async (regId: string, title: string) => {
    setCancellingId(regId);
    try {
      await apiRequest(`/api/registrations/${regId}`, { method: 'DELETE' });
      notify(`Cancelled registration for ${title}.`, 'info');
      await loadDashboard();
    } catch (err) {
      notify((err as Error).message || 'Unable to cancel registration.', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const handleDownloadIcs = async (regId: string, eventId: string) => {
    triggerHaptic('light');
    try {
      await downloadAuthorizedFile(
        `/api/registrations/${regId}/ics`,
        `campusconnect-${eventId}.ics`
      );
    } catch (err) {
      notify((err as Error).message || 'Could not download calendar pass.', 'error');
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ success: boolean; user: UserProfile }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(profileForm),
      });
      setUser(res.user);
      notify('Profile updated.', 'success');
    } catch (err) {
      notify((err as Error).message || 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#42C8F5]">
            {user.department} · {user.academicYear} · {user.rollNumber}
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-white">
            Welcome back, {user.name}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {user.role === 'admin' && (
            <Link
              to="/admin"
              className="rounded-lg border border-[#815BFF]/50 bg-[#815BFF]/15 px-4 py-2 text-xs font-semibold text-white hover:bg-[#815BFF]/25"
            >
              Switch to Admin Console
            </Link>
          )}
          <Link to="/events">
            <Button3D variant="primary">Browse Events</Button3D>
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mb-8 grid grid-cols-2 divide-y divide-white/[0.08] rounded-xl border border-white/[0.09] bg-[#101626] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs text-[#A5ADC0]">Active Registrations</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-white">{confirmedRegs.length}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#A5ADC0]">Upcoming Events</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-[#42C8F5]">{upcomingRegs.length}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#A5ADC0]">Past / Cancelled</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-white">{historyRegs.length}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#A5ADC0]">Campus Bulletins</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-white">{announcements.length}</p>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="mb-6">
        <div role="tablist" aria-label="Dashboard Sections" className="inline-flex rounded-lg border border-white/[0.09] bg-[#101626] p-1">
          {[
            { id: 'registrations', label: 'My Registrations' },
            { id: 'announcements', label: `Notifications (${announcements.length})` },
            { id: 'profile', label: 'Profile & Settings' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => {
                triggerHaptic('light');
                setActiveTab(tab.id as typeof activeTab);
              }}
              className={`rounded-md px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#815BFF] text-white'
                  : 'text-[#A5ADC0] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'registrations' && (
        <section className="space-y-6">
          {loading ? (
            <div className="h-48 animate-pulse rounded-xl border border-white/[0.09] bg-[#151A2B]" />
          ) : registrations.length === 0 ? (
            <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-12 text-center">
              <h2 className="font-display text-lg font-semibold text-white">No event registrations yet</h2>
              <p className="mt-1.5 text-sm text-[#A5ADC0]">
                Discover hackathons, workshops, and cultural programs happening across campus.
              </p>
              <Link to="/events" className="mt-5 inline-block">
                <Button3D variant="primary">Explore Campus Events</Button3D>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08] overflow-hidden rounded-xl border border-white/[0.09] bg-[#151A2B]">
              {registrations.map((reg) => (
                <div
                  key={reg.id}
                  className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#A5ADC0]">
                      <span
                        className={`font-semibold capitalize ${
                          reg.status === 'confirmed' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {reg.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {reg.event ? formatEventDate(reg.event.date) : 'Date unavailable'}
                      </span>
                      {reg.event && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {formatTimeRange(reg.event.startTime, reg.event.endTime)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{reg.event.venue}</span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display truncate text-lg font-semibold text-white">
                      {reg.event ? (
                        <Link to={`/events/${reg.event.id}`} className="hover:text-[#42C8F5]">
                          {reg.event.title}
                        </Link>
                      ) : (
                        'Archived Event'
                      )}
                    </h2>
                  </div>

                  {reg.status === 'confirmed' && reg.event && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {reg.googleCalendarUrl && (
                        <a
                          href={reg.googleCalendarUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#101626] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#42C8F5]/40"
                        >
                          <CalendarPlus className="h-3.5 w-3.5 text-[#42C8F5]" />
                          <span>Google Calendar</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDownloadIcs(reg.id, reg.event!.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#101626] px-3 py-1.5 text-xs font-semibold text-white hover:border-white/25"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>.ics</span>
                      </button>
                      <button
                        type="button"
                        disabled={cancellingId === reg.id}
                        onClick={() => handleCancelRegistration(reg.id, reg.event?.title || 'event')}
                        aria-label={`Cancel registration for ${reg.event.title}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{cancellingId === reg.id ? 'Cancelling...' : 'Cancel'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'announcements' && (
        <section className="space-y-4">
          {announcements.length === 0 ? (
            <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-10 text-center text-sm text-[#A5ADC0]">
              No announcements have been posted yet.
            </div>
          ) : (
            announcements.map((ann) => (
              <article key={ann.id} className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6">
                <div className="flex items-center gap-2 text-xs text-[#42C8F5]">
                  <Bell className="h-3.5 w-3.5" />
                  <span className="font-mono-tabular">
                    {new Date(ann.publishedAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                  {ann.eventTitle && (
                    <>
                      <span aria-hidden="true">·</span>
                      <Link to={`/events/${ann.eventId}`} className="hover:underline">
                        {ann.eventTitle}
                      </Link>
                    </>
                  )}
                </div>
                <h2 className="font-display mt-2 text-lg font-semibold text-white">{ann.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#A5ADC0]">{ann.message}</p>
              </article>
            ))
          )}
        </section>
      )}

      {activeTab === 'profile' && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6 lg:col-span-7">
            <h2 className="font-display text-lg font-semibold text-white">Student Profile</h2>
            <p className="mt-1 text-xs text-[#A5ADC0]">
              Keep your academic details accurate for event check-ins and certificates.
            </p>

            <form onSubmit={handleProfileSave} className="mt-5 space-y-4">
              <div>
                <label htmlFor="prof-name" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prof-roll" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
                    Roll Number
                  </label>
                  <input
                    id="prof-roll"
                    type="text"
                    required
                    value={profileForm.rollNumber}
                    onChange={(e) => setProfileForm((p) => ({ ...p, rollNumber: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="prof-year" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
                    Academic Year
                  </label>
                  <select
                    id="prof-year"
                    value={profileForm.academicYear}
                    onChange={(e) => setProfileForm((p) => ({ ...p, academicYear: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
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
                <label htmlFor="prof-dept" className="mb-1.5 block text-xs font-medium text-[#A5ADC0]">
                  Department
                </label>
                <input
                  id="prof-dept"
                  type="text"
                  required
                  value={profileForm.department}
                  onChange={(e) => setProfileForm((p) => ({ ...p, department: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-white/[0.12] bg-[#101626] px-3 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
                />
              </div>

              <Button3D type="submit" disabled={savingProfile} haptic="success">
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </Button3D>
            </form>
          </div>

          <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6 lg:col-span-5">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-[#42C8F5]" />
              <h2 className="font-display text-lg font-semibold text-white">Haptic Feedback</h2>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#A5ADC0]">
              Enable subtle tactile vibration feedback on supported Android and mobile browsers when registering, saving forms, or navigating.
            </p>

            <div className="mt-5 flex items-center justify-between border-t border-white/[0.08] pt-5">
              <div>
                <p className="text-sm font-semibold text-white">Tactile Haptics</p>
                <p className="text-xs text-[#A5ADC0]">
                  {isHapticSupported()
                    ? 'Vibration API detected on this device'
                    : 'Device browser does not expose Vibration API (safe visual fallback active)'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hapticsEnabled}
                aria-label="Toggle haptic feedback"
                onClick={() => toggleHaptics(!hapticsEnabled)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-white/10 transition-colors ${
                  hapticsEnabled ? 'bg-[#815BFF]' : 'bg-[#080B16]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                    hapticsEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
