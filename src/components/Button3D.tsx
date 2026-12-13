import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { triggerHaptic, type HapticType } from '../utils/haptics';

interface Button3DProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  haptic?: HapticType | false;
  children: ReactNode;
}

export default function Button3D({
  variant = 'primary',
  haptic = 'light',
  className = '',
  onClick,
  children,
  ...props
}: Button3DProps) {
  const variantClasses: Record<NonNullable<Button3DProps['variant']>, string> = {
    primary:
      'bg-[#815BFF] text-white border border-[#9677FF]/40 shadow-[0_4px_0_0_#5332C7,0_10px_24px_-6px_rgba(129,91,255,0.45)] hover:bg-[#8E6BFF] active:translate-y-[2px] active:shadow-[0_2px_0_0_#5332C7]',
    secondary:
      'bg-[#151A2B] text-white border border-white/[0.12] shadow-[0_3px_0_0_#0A0D18] hover:bg-[#1B2238] hover:border-[#42C8F5]/40 active:translate-y-[2px] active:shadow-[0_1px_0_0_#0A0D18]',
    ghost:
      'bg-transparent text-[#A5ADC0] border border-white/[0.09] hover:text-white hover:border-white/20 hover:bg-white/[0.04]',
    danger:
      'bg-rose-600/90 text-white border border-rose-400/30 shadow-[0_3px_0_0_#881337] hover:bg-rose-600 active:translate-y-[2px] active:shadow-[0_1px_0_0_#881337]',
  };

  return (
    <button
      {...props}
      onClick={(e) => {
        if (haptic !== false) triggerHaptic(haptic);
        onClick?.(e);
      }}
      className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#42C8F5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080B16] disabled:pointer-events-none disabled:opacity-50 ${variantClasses[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
