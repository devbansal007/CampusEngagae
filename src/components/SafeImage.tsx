import { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';
import { resolveAssetUrl } from '../services/api';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export default function SafeImage({ src, alt, className = '', fallbackTitle }: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveAssetUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (failed || !resolvedSrc) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#151A2B] via-[#101626] to-[#080B16] p-6 text-center ${className}`}
      >
        <Calendar className="mb-2 h-8 w-8 text-[#42C8F5]/70" />
        <span className="line-clamp-2 text-xs font-medium text-[#A5ADC0]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
