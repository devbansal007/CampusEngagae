export type HapticType = 'light' | 'medium' | 'success' | 'error';

const HAPTIC_PREF_KEY = 'cc_haptics_enabled';

export function isHapticSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function getHapticsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const stored = window.localStorage.getItem(HAPTIC_PREF_KEY);
    return stored === null ? true : stored === 'true';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HAPTIC_PREF_KEY, String(enabled));
  } catch {
    // Ignore storage restriction
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function triggerHaptic(type: HapticType = 'light'): boolean {
  if (!getHapticsEnabled() || prefersReducedMotion()) return false;
  if (!isHapticSupported()) return false;

  const patterns: Record<HapticType, number | number[]> = {
    light: 10,
    medium: 20,
    success: [15, 30, 15],
    error: [40, 30, 40],
  };

  try {
    return navigator.vibrate(patterns[type] ?? patterns.light);
  } catch {
    return false;
  }
}
