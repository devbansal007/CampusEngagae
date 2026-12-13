import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { triggerHaptic } from '../utils/haptics';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { label: 'Home', to: '/' },
    { label: 'Explore Events', to: '/events' },
    { label: 'Categories', to: '/#categories' },
    { label: 'About', to: '/about' },
  ];

  const isActive = (to: string) => {
    if (to === '/') return location.pathname === '/';
    if (to.startsWith('/#')) return false;
    return location.pathname.startsWith(to);
  };

  const handleLinkClick = () => {
    triggerHaptic('light');
    setMobileOpen(false);
  };

  const handleLogout = async () => {
    triggerHaptic('medium');
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.09] bg-[#080B16]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to="/"
          onClick={handleLinkClick}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#42C8F5] rounded"
        >
          CampusConnect
        </Link>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={handleLinkClick}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#42C8F5] rounded px-1 py-1 ${
                isActive(item.to) ? 'text-white underline decoration-[#815BFF] decoration-2 underline-offset-8' : 'text-[#A5ADC0]'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Zone 3: Primary Account Action */}
        <div className="hidden md:flex items-center gap-4 shrink-0">
          {user ? (
            <>
              <Link
                to={user.role === 'admin' ? '/admin' : '/dashboard'}
                onClick={handleLinkClick}
                className="text-sm font-semibold text-white whitespace-nowrap shrink-0 hover:text-[#42C8F5] transition-colors"
              >
                {user.role === 'admin' ? 'Admin Console' : 'Dashboard'}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-white/[0.12] bg-[#151A2B] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:border-white/25 hover:bg-[#1C2238] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#42C8F5]"
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                onClick={handleLinkClick}
                className="text-sm font-medium text-[#A5ADC0] whitespace-nowrap shrink-0 hover:text-white transition-colors"
              >
                Login
              </Link>
              <Link
                to="/register"
                onClick={handleLinkClick}
                className="rounded-lg bg-[#815BFF] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#8E6BFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#42C8F5]"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            setMobileOpen((prev) => !prev);
          }}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/[0.09] bg-[#101626] text-white md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-white/[0.09] bg-[#101626] px-4 py-4 md:hidden">
          <nav aria-label="Mobile Navigation" className="flex flex-col space-y-1">
            {navLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={handleLinkClick}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#A5ADC0] hover:bg-white/[0.04] hover:text-white"
              >
                {item.label}
              </Link>
            ))}
            <div className="my-2 border-t border-white/[0.09] pt-3 flex flex-col gap-2">
              {user ? (
                <>
                  <Link
                    to={user.role === 'admin' ? '/admin' : '/dashboard'}
                    onClick={handleLinkClick}
                    className="flex min-h-[44px] items-center justify-center rounded-lg bg-[#815BFF] px-4 text-sm font-semibold text-white"
                  >
                    {user.role === 'admin' ? 'Admin Console' : 'Student Dashboard'}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex min-h-[44px] items-center justify-center rounded-lg border border-white/[0.12] bg-[#151A2B] px-4 text-sm font-semibold text-white"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={handleLinkClick}
                    className="flex min-h-[44px] items-center justify-center rounded-lg border border-white/[0.12] bg-[#151A2B] px-4 text-sm font-semibold text-white"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={handleLinkClick}
                    className="flex min-h-[44px] items-center justify-center rounded-lg bg-[#815BFF] px-4 text-sm font-semibold text-white"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
