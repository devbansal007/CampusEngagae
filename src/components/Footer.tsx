import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="border-t border-white/[0.09] bg-[#080B16]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <p className="font-display text-lg font-bold text-white">CampusConnect</p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[#A5ADC0]">
              Your Campus. Your Events. Your Experience. A unified platform for university students, clubs, and administrators to discover, coordinate, and attend campus programming.
            </p>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold text-white">Platform</h4>
            <ul className="mt-3 space-y-2 text-sm text-[#A5ADC0]">
              <li>
                <Link to="/events" className="hover:text-white transition-colors">
                  Explore Events
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-white transition-colors">
                  Student Dashboard
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-white transition-colors">
                  Admin Console
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  About CampusConnect
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold text-white">Account</h4>
            <ul className="mt-3 space-y-2 text-sm text-[#A5ADC0]">
              <li>
                <Link to="/login" className="hover:text-white transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-white transition-colors">
                  Student Registration
                </Link>
              </li>
              <li>
                <Link to="/forgot-password" className="hover:text-white transition-colors">
                  Reset Password
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-white/[0.08] pt-6 text-xs text-[#A5ADC0] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} CampusConnect University Portal. All rights reserved.</p>
          <p>Discover · Connect · Participate · Experience</p>
        </div>
      </div>
    </footer>
  );
}
