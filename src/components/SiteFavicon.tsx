import { useState } from 'react';

interface SiteFaviconProps {
  domain: string;
  name: string;
  nsfw?: boolean;
  size?: 'sm' | 'md';
  eager?: boolean;
}

export function SiteFavicon({
  domain,
  name,
  nsfw = false,
  size = 'md',
  eager = false,
}: SiteFaviconProps) {
  const [failed, setFailed] = useState(false);
  const letter = name.replace(/[^A-Za-z0-9]/g, '').slice(0, 1).toUpperCase() || 'A';
  const dim = size === 'sm' ? 'w-6 h-6 rounded-[7px]' : 'w-8 h-8 rounded-[9px]';
  const imgDim = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 border overflow-hidden select-none ${dim} ${
        nsfw
          ? 'bg-[#2B1B1D]/85 border-[#E58080]/30 text-[#F3A6A6]'
          : 'bg-[#18211D]/85 border-[#F2EFE6]/15 text-[#E6C677]'
      }`}
    >
      {!failed ? (
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
          className={`${imgDim} object-contain`}
        />
      ) : (
        <span className="font-sans text-[11.5px] font-semibold">{letter}</span>
      )}
    </span>
  );
}
