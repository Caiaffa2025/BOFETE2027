import { useState } from 'react';
import { Flame } from 'lucide-react';

interface BbqImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function BbqImage({ src, alt, className = '', fallbackLabel }: BbqImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F2418] via-[#09140E] to-[#1A1305] text-[#F2B705]/70 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Flame className="h-8 w-8" />
        {fallbackLabel ? (
          <span className="mt-2 text-xs text-[#C7D2C9]">{fallbackLabel}</span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
