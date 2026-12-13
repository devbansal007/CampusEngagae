import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import EventCard from '../components/EventCard';
import { apiRequest } from '../services/api';
import { EVENT_CATEGORIES, type CampusEvent } from '../utils/campusMath';
import { triggerHaptic } from '../utils/haptics';

export default function ExploreEventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [date, setDate] = useState(searchParams.get('date') || '');
  const [availability, setAvailability] = useState<'all' | 'available' | 'full'>(
    (searchParams.get('availability') as 'all' | 'available' | 'full') || 'all'
  );
  const [pricing, setPricing] = useState<'all' | 'free' | 'paid'>(
    (searchParams.get('pricing') as 'all' | 'free' | 'paid') || 'all'
  );
  const [sort, setSort] = useState<'date-asc' | 'date-desc' | 'popular'>('date-asc');
  const [page, setPage] = useState(1);

  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (category !== 'All') qs.set('category', category);
      if (date) qs.set('date', date);
      if (availability !== 'all') qs.set('availability', availability);
      if (pricing !== 'all') qs.set('pricing', pricing);
      qs.set('sort', sort);
      qs.set('page', String(page));
      qs.set('limit', '9');

      const res = await apiRequest<{
        success: boolean;
        events: CampusEvent[];
        total: number;
        totalPages: number;
      }>(`/api/events?${qs.toString()}`);

      setEvents(res.events);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError((err as Error).message || 'Unable to load campus events.');
    } finally {
      setLoading(false);
    }
  }, [search, category, date, availability, pricing, sort, page]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (category !== 'All') next.set('category', category);
    if (search.trim()) next.set('search', search.trim());
    setSearchParams(next, { replace: true });
  }, [category, search, setSearchParams]);

  const resetFilters = () => {
    triggerHaptic('light');
    setSearch('');
    setCategory('All');
    setDate('');
    setAvailability('all');
    setPricing('all');
    setSort('date-asc');
    setPage(1);
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Explore Campus Events
        </h1>
        <p className="mt-2 text-sm text-[#A5ADC0]">
          Browse upcoming workshops, hackathons, athletic meets, and cultural programs across campus.
        </p>
      </div>

      {/* Category Segmented Filter Bar */}
      <div className="mb-6 overflow-x-auto pb-1">
        <div role="tablist" aria-label="Filter events by category" className="inline-flex items-center gap-1 rounded-lg border border-white/[0.09] bg-[#101626] p-1">
          {['All', ...EVENT_CATEGORIES].map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic('light');
                  setCategory(cat);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#815BFF] text-white'
                    : 'text-[#A5ADC0] hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search and Secondary Controls */}
      <div className="mb-8 grid grid-cols-1 gap-3 rounded-xl border border-white/[0.09] bg-[#101626] p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <label htmlFor="event-search" className="sr-only">
            Search events by name, venue, or organizer
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A5ADC0]" />
          <input
            id="event-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search events, venues, or clubs..."
            className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#151A2B] pl-9 pr-3 text-sm text-white placeholder-[#A5ADC0]/60 focus:border-[#42C8F5] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="filter-date" className="sr-only">
            Filter from date
          </label>
          <input
            id="filter-date"
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setPage(1);
            }}
            aria-label="Filter from date"
            className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#151A2B] px-3 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="filter-availability" className="sr-only">
            Availability
          </label>
          <select
            id="filter-availability"
            value={availability}
            onChange={(e) => {
              setAvailability(e.target.value as 'all' | 'available' | 'full');
              setPage(1);
            }}
            aria-label="Filter by availability"
            className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#151A2B] px-3 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
          >
            <option value="all">All Seats</option>
            <option value="available">Available Only</option>
            <option value="full">Capacity Full</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-pricing" className="sr-only">
            Pricing
          </label>
          <select
            id="filter-pricing"
            value={pricing}
            onChange={(e) => {
              setPricing(e.target.value as 'all' | 'free' | 'paid');
              setPage(1);
            }}
            aria-label="Filter by pricing"
            className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#151A2B] px-3 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
          >
            <option value="all">Free &amp; Paid</option>
            <option value="free">Free Entry</option>
            <option value="paid">Paid Pass</option>
          </select>
        </div>

        <div>
          <label htmlFor="sort-events" className="sr-only">
            Sort events
          </label>
          <select
            id="sort-events"
            value={sort}
            onChange={(e) => setSort(e.target.value as 'date-asc' | 'date-desc' | 'popular')}
            aria-label="Sort events"
            className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#151A2B] px-3 text-sm text-white focus:border-[#42C8F5] focus:outline-none"
          >
            <option value="date-asc">Upcoming Date</option>
            <option value="date-desc">Latest Date</option>
            <option value="popular">Most Popular</option>
          </select>
        </div>
      </div>

      {/* Results Header */}
      <div className="mb-6 flex items-center justify-between text-xs text-[#A5ADC0]">
        <span className="font-mono-tabular">
          Showing {events.length} of {total} events
        </span>
        {(search || category !== 'All' || date || availability !== 'all' || pricing !== 'all') && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 font-medium text-[#42C8F5] hover:underline"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Reset filters</span>
          </button>
        )}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-500/30 bg-[#151A2B] p-8 text-center">
          <p className="text-sm text-rose-300">{error}</p>
          <button
            type="button"
            onClick={fetchEvents}
            className="mt-4 rounded-lg bg-[#815BFF] px-4 py-2 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-96 animate-pulse rounded-xl border border-white/[0.09] bg-[#151A2B]" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-12 text-center">
          <h2 className="font-display text-lg font-semibold text-white">No matching events found</h2>
          <p className="mt-1.5 text-sm text-[#A5ADC0]">
            Try clearing your search query or switching to a broader category filter.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 rounded-lg bg-[#815BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8E6BFF]"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  triggerHaptic('light');
                  setPage((p) => Math.max(1, p - 1));
                }}
                className="rounded-lg border border-white/[0.09] bg-[#151A2B] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-mono-tabular text-xs text-[#A5ADC0]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => {
                  triggerHaptic('light');
                  setPage((p) => Math.min(totalPages, p + 1));
                }}
                className="rounded-lg border border-white/[0.09] bg-[#151A2B] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
