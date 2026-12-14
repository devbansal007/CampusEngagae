import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import Button3D from '../components/Button3D';
import SafeImage from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadAuthorizedFile } from '../services/api';
import {
  buildGoogleCalendarLink,
  formatEventDate,
  formatTimeRange,
  getAvailabilitySummary,
  getSeatFillPercentage,
  type CampusEvent,
  type RegistrationItem,
} from '../utils/campusMath';
import { triggerHaptic } from '../utils/haptics';

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, notify } = useAuth();

  const [event, setEvent] = useState<CampusEvent | null>(null);
  const [myRegistration, setMyRegistration] = useState<RegistrationItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [justConfirmed, setJustConfirmed] = useState(false);
  const [emailNote, setEmailNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDetails = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const evRes = await apiRequest<{ success: boolean; event: CampusEvent }>(`/api/events/${id}`);
      setEvent(evRes.event);

      if (user) {
        const regRes = await apiRequest<{ success: boolean; registrations: RegistrationItem[] }>(
          '/api/registrations/my'
        );
        const active = regRes.registrations.find(
          (r) => r.eventId === id && r.status === 'confirmed'
        );
        setMyRegistration(active || null);
      } else {
        setMyRegistration(null);
      }
    } catch (err) {
      setError((err as Error).message || 'Event not found.');
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handleRegister = async () => {
    if (!event) return;
    if (!user) {
      triggerHaptic('medium');
      navigate(`/login?redirect=${encodeURIComponent(`/events/${event.id}`)}`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        registration: RegistrationItem;
        event: CampusEvent;
        emailStatus?: { sent: boolean; configured: boolean; message: string };
      }>('/api/registrations', {
        method: 'POST',
        body: JSON.stringify({ eventId: event.id }),
      });

      setEvent(res.event);
      setMyRegistration(res.registration);
      setJustConfirmed(true);
      if (res.emailStatus?.message) {
        setEmailNote(res.emailStatus.message);
      }
      notify(`Registered for ${res.event.title}.`, 'success');
    } catch (err) {
      notify((err as Error).message || 'Could not complete registration.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!myRegistration) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: boolean; event: CampusEvent | null }>(
        `/api/registrations/${myRegistration.id}`,
        { method: 'DELETE' }
      );
      if (res.event) setEvent(res.event);
      setMyRegistration(null);
      setJustConfirmed(false);
      notify('Registration cancelled.', 'info');
    } catch (err) {
      notify((err as Error).message || 'Unable to cancel registration.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadIcs = async () => {
    if (!myRegistration || !event) return;
    triggerHaptic('light');
    try {
      await downloadAuthorizedFile(
        `/api/registrations/${myRegistration.id}/ics`,
        `campusconnect-${event.id}.ics`
      );
    } catch (err) {
      notify((err as Error).message || 'Could not download calendar pass.', 'error');
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-xl border border-white/[0.09] bg-[#151A2B]" />
      </main>
    );
  }

  if (error || !event) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-white">Event Not Found</h1>
        <p className="mt-2 text-sm text-[#A5ADC0]">{error || 'The requested event may have been removed.'}</p>
        <Link
          to="/events"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#815BFF] px-5 py-2.5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Explore Events</span>
        </Link>
      </main>
    );
  }

  const availability = getAvailabilitySummary(event);
  const fillPercent = getSeatFillPercentage(event.registeredCount, event.maxParticipants);
  const googleCalUrl = buildGoogleCalendarLink(event);
  const deadlinePassed = new Date() > new Date(`${event.registrationDeadline}T23:59:59`);
  const canRegister =
    !myRegistration &&
    event.availableSeats > 0 &&
    event.status === 'upcoming' &&
    !deadlinePassed;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/events"
        onClick={() => triggerHaptic('light')}
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[#A5ADC0] hover:text-white transition-colors"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Explore Events</span>
      </Link>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left column: Poster + Details */}
        <div className="lg:col-span-8 space-y-8">
          <div className="overflow-hidden rounded-xl border border-white/[0.09] bg-[#101626]">
            <div className="aspect-[16/10] w-full">
              <SafeImage
                src={event.posterUrl}
                alt={event.title}
                fallbackTitle={event.title}
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-[#A5ADC0]">
              <span className="text-[#815BFF]">{event.category}</span>
              <span aria-hidden="true">·</span>
              <span>Organized by {event.organizer}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{event.status}</span>
            </div>

            <h1 className="font-display text-balance text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {event.title}
            </h1>

            <p className="mt-5 whitespace-pre-line text-base leading-relaxed text-[#A5ADC0]">
              {event.description}
            </p>
          </div>

          {event.rules.length > 0 && (
            <section className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6">
              <div className="mb-4 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#42C8F5]" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-white">
                  Rules &amp; Participation Requirements
                </h2>
              </div>
              <ul className="space-y-2.5 text-sm text-[#A5ADC0]">
                {event.rules.map((rule, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono-tabular mt-0.5 text-xs font-semibold text-[#815BFF]">
                      0{idx + 1}.
                    </span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Right column: Registration Panel */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-5 rounded-xl border border-white/[0.09] bg-[#151A2B] p-6">
            <div className="flex items-baseline justify-between border-b border-white/[0.08] pb-4">
              <div>
                <p className="text-xs text-[#A5ADC0]">Registration Fee</p>
                <p className="font-mono-tabular mt-0.5 text-2xl font-bold text-white">
                  {event.fee === 0 ? 'Free' : `$${event.fee}`}
                </p>
              </div>
              <span
                className={`font-mono-tabular text-xs font-semibold ${
                  availability.tone === 'nominal'
                    ? 'text-[#42C8F5]'
                    : availability.tone === 'warning'
                      ? 'text-amber-400'
                      : 'text-rose-400'
                }`}
              >
                {availability.label}
              </span>
            </div>

            <dl className="space-y-3.5 text-sm">
              <div className="flex items-start gap-3">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#42C8F5]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#A5ADC0]">Date</dt>
                  <dd className="font-mono-tabular font-medium text-white">
                    {formatEventDate(event.date)}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#42C8F5]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#A5ADC0]">Schedule</dt>
                  <dd className="font-mono-tabular font-medium text-white">
                    {formatTimeRange(event.startTime, event.endTime)}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#42C8F5]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#A5ADC0]">Venue</dt>
                  <dd className="font-medium text-white">{event.venue}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#42C8F5]" aria-hidden="true" />
                <div className="w-full">
                  <dt className="flex items-center justify-between text-xs text-[#A5ADC0]">
                    <span>Capacity</span>
                    <span className="font-mono-tabular text-white">
                      {event.registeredCount} / {event.maxParticipants}
                    </span>
                  </dt>
                  <dd className="mt-2">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#080B16]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#815BFF] to-[#42C8F5] transition-all duration-300"
                        style={{ width: `${fillPercent}%` }}
                      />
                    </div>
                  </dd>
                </div>
              </div>
            </dl>

            <p className="font-mono-tabular text-xs text-[#A5ADC0]">
              Registration closes {formatEventDate(event.registrationDeadline)}
            </p>

            {/* Registration State & Animated Confirmation */}
            {myRegistration ? (
              <motion.div
                initial={justConfirmed ? { opacity: 0, scale: 0.96 } : false}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.25 }}
                className="space-y-4 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-4"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                  <div>
                    <p className="text-sm font-semibold text-white">Seat Confirmed</p>
                    <p className="mt-0.5 text-xs text-[#A5ADC0]">
                      Registered on {new Date(myRegistration.registrationDate).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                {emailNote && (
                  <p className="text-xs text-[#A5ADC0]">{emailNote}</p>
                )}

                <div className="flex flex-col gap-2">
                  <a
                    href={googleCalUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => triggerHaptic('light')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#815BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8E6BFF]"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    <span>Add to Google Calendar</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleDownloadIcs}
                    className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-[#101626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#192036]"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download .ics Pass</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCancel}
                    className="mt-1 text-xs font-medium text-rose-300 hover:text-rose-200 disabled:opacity-50"
                  >
                    {submitting ? 'Cancelling...' : 'Cancel Registration'}
                  </button>
                </div>
              </motion.div>
            ) : (
              <div className="space-y-3 pt-1">
                <Button3D
                  type="button"
                  disabled={!canRegister || submitting}
                  onClick={handleRegister}
                  haptic="medium"
                  className="w-full"
                >
                  {submitting
                    ? 'Reserving Seat...'
                    : !user
                      ? 'Sign In to Register'
                      : event.availableSeats <= 0
                        ? 'Capacity Full'
                        : deadlinePassed
                          ? 'Registration Closed'
                          : 'Register for Event'}
                </Button3D>
                <a
                  href={googleCalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-white/[0.09] bg-[#101626] px-4 py-2 text-xs font-medium text-[#A5ADC0] hover:text-white"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Preview in Google Calendar</span>
                </a>
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
