import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck2, Lock, Sparkles } from 'lucide-react';
import Button3D from '../components/Button3D';

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold tracking-wider text-[#42C8F5]">
          Discover · Connect · Participate · Experience
        </p>
        <h1 className="font-display mt-3 text-balance text-3xl font-bold tracking-tight text-white sm:text-5xl">
          Built for Modern University Campus Life
        </h1>
        <p className="mt-5 text-base leading-relaxed text-[#A5ADC0]">
          CampusConnect replaces scattered bulletin boards, dead spreadsheet links, and fragmented club chats with one centralized event platform engineered for students, club organizers, and college administrators.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6">
          <CalendarCheck2 className="mb-3 h-5 w-5 text-[#42C8F5]" />
          <h2 className="font-display text-lg font-semibold text-white">Atomic Seat Integrity</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#A5ADC0]">
            Concurrent registrations are validated server-side with duplicate prevention and capacity enforcement so events never overbook.
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6">
          <Lock className="mb-3 h-5 w-5 text-[#815BFF]" />
          <h2 className="font-display text-lg font-semibold text-white">Role-Based Security</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#A5ADC0]">
            Encrypted bcrypt passwords, HttpOnly JWT sessions, and strict server-side administrator verification protect student records.
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.09] bg-[#151A2B] p-6">
          <Sparkles className="mb-3 h-5 w-5 text-[#42C8F5]" />
          <h2 className="font-display text-lg font-semibold text-white">Connected Ecosystem</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#A5ADC0]">
            Supports Cloudinary media hosting, Resend transactional email alerts, Google Calendar links, and downloadable .ics passes.
          </p>
        </div>
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-4 border-t border-white/[0.08] pt-8">
        <Link to="/events">
          <Button3D variant="primary">
            <span>Browse Events</span>
            <ArrowRight className="h-4 w-4" />
          </Button3D>
        </Link>
        <Link
          to="/register"
          className="inline-flex min-h-[42px] items-center rounded-lg border border-white/[0.12] bg-[#101626] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#151A2B]"
        >
          Create Student Account
        </Link>
      </div>
    </main>
  );
}
