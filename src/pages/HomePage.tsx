import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, Calendar, Compass, Layers } from 'lucide-react';
import { motion } from 'motion/react';
import Button3D from '../components/Button3D';
import EventCard from '../components/EventCard';
import { apiRequest } from '../services/api';
import {
  EVENT_CATEGORIES,
  formatEventDate,
  type AnnouncementItem,
  type CampusEvent,
} from '../utils/campusMath';
import { triggerHaptic } from '../utils/haptics';

const HeroScene3D = lazy(() => import('../components/HeroScene3D'));

export default function HomePage() {
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        const [evRes, annRes] = await Promise.all([
          apiRequest<{ success: boolean; events: CampusEvent[] }>('/api/events?limit=24&sort=date-asc'),
          apiRequest<{ success: boolean; announcements: AnnouncementItem[] }>('/api/announcements'),
        ]);
        if (!active) return;
        setEvents(evRes.events);
        setAnnouncements(annRes.announcements);
      } catch {
        // Handled cleanly via empty states
      } finally {
        if (active) setLoading(false);
      }
    }
    loadData();
    return () => {
      active = false;
    };
  }, []);

  const featuredEvents = events.filter((e) => e.featured).slice(0, 3);
  const upcomingEvents = events.slice(0, 6);
  const totalOpenSeats = events.reduce((sum, e) => sum + e.availableSeats, 0);
  const totalRegistrations = events.reduce((sum, e) => sum + e.registeredCount, 0);

  const categoryCounts = EVENT_CATEGORIES.map((cat) => ({
    name: cat,
    count: events.filter((e) => e.category === cat).length,
  }));

  return (
    <main className="bg-[#080B16]">
      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 pt-10 pb-14 sm:px-6 lg:px-8 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="mb-3 text-xs font-semibold tracking-wider text-[#42C8F5]">
              Discover · Connect · Participate · Experience
            </p>
            <h1 className="font-display text-balance text-4xl font-bold leading-[1.12] tracking-tight text-white sm:text-5xl">
              Your Campus. Your Events. Your Experience.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#A5ADC0] sm:text-lg">
              Discover what&apos;s happening on your campus. Find your community, explore new opportunities, and make every college moment count.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/events" onClick={() => triggerHaptic('light')}>
                <Button3D variant="primary" haptic={false}>
                  <span>Explore Events</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button3D>
              </Link>
              <a
                href="#how-it-works"
                onClick={() => triggerHaptic('light')}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-white/[0.12] bg-[#101626] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:border-white/25 hover:bg-[#151A2B]"
              >
                Discover CampusConnect
              </a>
            </div>
          </div>

          <div className="h-[360px] sm:h-[420px] lg:col-span-6 lg:h-[460px]">
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center rounded-xl border border-white/[0.09] bg-[#101626] text-sm text-[#A5ADC0]">
                  Initializing 3D Campus Pavilion...
                </div>
              }
            >
              <HeroScene3D events={featuredEvents.length > 0 ? featuredEvents : upcomingEvents} />
            </Suspense>
          </div>
        </div>

        {/* Full-Width 4-Column Summary Strip */}
        <div className="mt-12 grid grid-cols-2 divide-y divide-white/[0.08] rounded-xl border border-white/[0.09] bg-[#101626] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <p className="text-xs font-medium text-[#A5ADC0]">Active Events</p>
            <p className="font-mono-tabular mt-1 text-2xl font-bold text-white">{events.length}</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-[#A5ADC0]">Event Categories</p>
            <p className="font-mono-tabular mt-1 text-2xl font-bold text-white">{EVENT_CATEGORIES.length}</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-[#A5ADC0]">Open Seats Available</p>
            <p className="font-mono-tabular mt-1 text-2xl font-bold text-[#42C8F5]">{totalOpenSeats}</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-[#A5ADC0]">Confirmed Registrations</p>
            <p className="font-mono-tabular mt-1 text-2xl font-bold text-white">{totalRegistrations}</p>
          </div>
        </div>
      </section>

      {/* Featured Events */}
      <section className="border-t border-white/[0.07] bg-[#0B0F1E] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Featured Campus Events
              </h2>
              <p className="mt-1.5 text-sm text-[#A5ADC0]">
                Flagship hackathons, showcases, and cultural evenings curated across departments.
              </p>
            </div>
            <Link
              to="/events"
              onClick={() => triggerHaptic('light')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#42C8F5] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <span>View all events</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-96 animate-pulse rounded-xl border border-white/[0.09] bg-[#151A2B]" />
              ))}
            </div>
          ) : featuredEvents.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {featuredEvents.map((ev) => (
                <EventCard key={ev.id} event={ev} />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-white/[0.09] bg-[#101626] p-8 text-center text-sm text-[#A5ADC0]">
              No featured events are currently scheduled. Explore the full calendar below.
            </div>
          )}
        </div>
      </section>

      {/* Event Categories */}
      <section id="categories" className="border-t border-white/[0.07] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Explore by Category
            </h2>
            <p className="mt-1.5 text-sm text-[#A5ADC0]">
              Filter campus programming across technical, cultural, athletic, and entrepreneurial tracks.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {categoryCounts.map((cat) => (
              <Link
                key={cat.name}
                to={`/events?category=${encodeURIComponent(cat.name)}`}
                onClick={() => triggerHaptic('light')}
                className="group flex items-center justify-between rounded-xl border border-white/[0.09] bg-[#151A2B] p-5 transition-colors hover:border-[#815BFF]/60 hover:bg-[#192036]"
              >
                <div>
                  <h3 className="font-display text-base font-semibold text-white group-hover:text-[#42C8F5] transition-colors">
                    {cat.name}
                  </h3>
                  <p className="font-mono-tabular mt-1 text-xs text-[#A5ADC0]">
                    {cat.count} {cat.count === 1 ? 'event' : 'events'}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-[#A5ADC0] transition-transform group-hover:translate-x-1 group-hover:text-white" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Upcoming Events + Recently Announced */}
      <section className="border-t border-white/[0.07] bg-[#0B0F1E] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  Upcoming Schedule
                </h2>
                <Link to="/events" className="text-sm font-medium text-[#42C8F5] hover:underline">
                  Full calendar
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                {upcomingEvents.slice(0, 4).map((ev) => (
                  <EventCard key={ev.id} event={ev} />
                ))}
              </div>
            </div>

            <aside className="lg:col-span-4">
              <div className="mb-6 flex items-center gap-2">
                <Bell className="h-5 w-5 text-[#42C8F5]" aria-hidden="true" />
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  Campus Bulletins
                </h2>
              </div>

              <div className="divide-y divide-white/[0.08] rounded-xl border border-white/[0.09] bg-[#151A2B]">
                {announcements.length === 0 ? (
                  <p className="p-6 text-sm text-[#A5ADC0]">No announcements published yet.</p>
                ) : (
                  announcements.slice(0, 4).map((ann) => (
                    <div key={ann.id} className="p-5">
                      <p className="font-mono-tabular text-xs text-[#42C8F5]">
                        {new Date(ann.publishedAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                        {ann.eventTitle ? ` · ${ann.eventTitle}` : ''}
                      </p>
                      <h3 className="font-display mt-1.5 text-sm font-semibold text-white">
                        {ann.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#A5ADC0]">{ann.message}</p>
                    </div>
                  ))
                )}
              </div>

              {/* Popular Activities List */}
              <div className="mt-6 rounded-xl border border-white/[0.09] bg-[#101626] p-5">
                <h3 className="font-display text-base font-semibold text-white">Recently Announced</h3>
                <ul className="mt-3 space-y-3">
                  {events.slice(0, 3).map((ev) => (
                    <li key={ev.id} className="flex items-center justify-between gap-3 text-xs">
                      <Link
                        to={`/events/${ev.id}`}
                        className="truncate font-medium text-white hover:text-[#42C8F5]"
                      >
                        {ev.title}
                      </Link>
                      <span className="font-mono-tabular shrink-0 text-[#A5ADC0]">
                        {formatEventDate(ev.date)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-white/[0.07] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              How CampusConnect Works
            </h2>
            <p className="mt-2 text-sm text-[#A5ADC0]">
              Built for real university workflows—from student discovery and atomic seat reservation to administrative capacity analytics.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                step: '01. Discover Programming',
                desc: 'Search by title, filter across eight campus categories, compare free and ticketed events, and check live seat counts.',
                icon: Compass,
              },
              {
                step: '02. Reserve Your Seat',
                desc: 'Register with your verified student account. Server-side capacity checks prevent overbooking and duplicate entries.',
                icon: Layers,
              },
              {
                step: '03. Sync and Participate',
                desc: 'Export confirmed passes to Google Calendar or .ics, receive club bulletins, and manage your schedule from one dashboard.',
                icon: Calendar,
              },
            ].map((item) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.25 }}
                className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6"
              >
                <item.icon className="mb-4 h-5 w-5 text-[#815BFF]" aria-hidden="true" />
                <h3 className="font-display text-lg font-semibold text-white">{item.step}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A5ADC0]">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
