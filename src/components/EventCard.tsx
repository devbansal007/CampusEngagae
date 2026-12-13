import { Link } from 'react-router-dom';
import { ArrowRight, MapPin, User } from 'lucide-react';
import {
  formatEventDate,
  getAvailabilitySummary,
  type CampusEvent,
} from '../utils/campusMath';
import { triggerHaptic } from '../utils/haptics';
import SafeImage from './SafeImage';
import TiltCard from './TiltCard';

interface EventCardProps {
  event: CampusEvent;
}

export default function EventCard({ event }: EventCardProps) {
  const availability = getAvailabilitySummary(event);
  const availabilityTextColor =
    availability.tone === 'nominal'
      ? 'text-[#42C8F5]'
      : availability.tone === 'warning'
        ? 'text-amber-400'
        : 'text-rose-400';

  return (
    <TiltCard className="h-full">
      <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/[0.09] bg-[#151A2B] transition-colors duration-150 hover:border-white/20">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#101626]">
          <SafeImage
            src={event.posterUrl}
            alt={event.title}
            fallbackTitle={event.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#151A2B]/80 via-transparent to-transparent" />
        </div>

        <div className="flex flex-1 flex-col p-5">
          {/* Zero-pill unboxed metadata kicker */}
          <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#A5ADC0]">
            <span className="text-[#815BFF]">{event.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{formatEventDate(event.date)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{event.fee === 0 ? 'Free' : `$${event.fee}`}</span>
          </div>

          <h3 className="font-display mb-2 line-clamp-2 text-lg font-semibold leading-snug text-white">
            {event.title}
          </h3>

          <p className="mb-4 line-clamp-2 text-sm leading-relaxed text-[#A5ADC0]">
            {event.description}
          </p>

          <div className="mt-auto space-y-2 border-t border-white/[0.07] pt-3.5 text-xs text-[#A5ADC0]">
            <div className="flex items-center gap-2 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#A5ADC0]" aria-hidden="true" />
              <span className="truncate">{event.venue}</span>
            </div>
            <div className="flex items-center gap-2 truncate">
              <User className="h-3.5 w-3.5 shrink-0 text-[#A5ADC0]" aria-hidden="true" />
              <span className="truncate">{event.organizer}</span>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className={`font-mono-tabular text-xs font-semibold ${availabilityTextColor}`}>
                {availability.label}
              </span>
              <Link
                to={`/events/${event.id}`}
                onClick={() => triggerHaptic('light')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-white transition-colors hover:text-[#42C8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#42C8F5]"
              >
                <span>View Details</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </article>
    </TiltCard>
  );
}
