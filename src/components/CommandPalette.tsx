import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Browser, MagnifyingGlass, ShieldWarning, X } from '@phosphor-icons/react';
import { ALL_ANIME_SITES, CATEGORY_MAP, type AnimeSite } from '../data/animeIndex';
import { SiteFavicon } from './SiteFavicon';

interface CommandPaletteProps {
  open: boolean;
  nsfwEnabled: boolean;
  onClose: () => void;
  onSelectSite: (site: AnimeSite) => void;
  onOpenInterface: (site: AnimeSite) => void;
}

export function CommandPalette({
  open,
  nsfwEnabled,
  onClose,
  onSelectSite,
  onOpenInterface,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = ALL_ANIME_SITES.filter((s) => !s.nsfw || nsfwEnabled);
    if (!q) {
      return pool.filter((s) => s.topPick).slice(0, 12);
    }
    return pool
      .filter((s) => {
        const hay = `${s.name} ${s.domain} ${s.summary} ${CATEGORY_MAP[s.category].label} ${s.tags.join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 24);
  }, [query, nsfwEnabled]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(results.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        onSelectSite(results[activeIndex]);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, results, activeIndex, onClose, onSelectSite]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-[#070B09]/72 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick command search"
    >
      <div
        className="w-full max-w-[620px] bg-[#121916]/94 backdrop-blur-2xl border border-[#F2EFE6]/16 rounded-[18px] shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#F2EFE6]/10">
          <MagnifyingGlass size={18} weight="bold" className="text-[#E6C677] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${nsfwEnabled ? ALL_ANIME_SITES.length : ALL_ANIME_SITES.filter((s) => !s.nsfw).length} anime, manga, torrent, or app sites...`}
            className="flex-1 bg-transparent border-0 text-[15px] text-[#F2EFE6] placeholder:text-[#768078] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded-[8px] text-[#AEB6AE] hover:text-[#F2EFE6] hover:bg-[#1B2520] border-0 bg-transparent cursor-pointer"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-2 space-y-1 dark-scroll">
          {results.length > 0 ? (
            results.map((site, idx) => {
              const selected = idx === activeIndex;
              return (
                <div
                  key={site.id}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    onSelectSite(site);
                    onClose();
                  }}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-[11px] cursor-pointer transition-colors ${
                    selected ? 'bg-[#1C2621] text-[#F2EFE6]' : 'hover:bg-[#17201B]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <SiteFavicon
                      domain={site.domain}
                      name={site.name}
                      nsfw={site.nsfw}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-semibold text-[#F2EFE6] truncate">
                          {site.name}
                        </span>
                        <span
                          className={`text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                            site.nsfw
                              ? 'bg-[#E58080]/15 text-[#F3A6A6]'
                              : 'bg-[#E6C677]/15 text-[#E6C677]'
                          }`}
                        >
                          {CATEGORY_MAP[site.category].shortLabel}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#AEB6AE] truncate m-0 mt-0.5">
                        {site.summary}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenInterface(site);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] bg-[#18211D] border border-[#F2EFE6]/14 hover:border-[#E6C677]/60 hover:text-[#F2D893] text-[11px] font-medium text-[#F2EFE6] cursor-pointer"
                    >
                      <Browser size={12} weight="bold" />
                      <span>Tab</span>
                    </button>
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] bg-[#E6C677] text-[11px] font-semibold text-[#0E1311] no-underline"
                    >
                      <ArrowUpRight size={12} weight="bold" />
                    </a>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-10 text-center text-[13.5px] text-[#AEB6AE]">
              No anime sites matched &ldquo;{query}&rdquo;.
              {!nsfwEnabled && (
                <div className="inline-flex items-center gap-1.5 mt-2 text-[12px] text-[#F3A6A6]">
                  <ShieldWarning size={14} weight="bold" />
                  <span>18+ Hentai sites are hidden while 18+ toggle is OFF.</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-[#0D1310] border-t border-[#F2EFE6]/10 flex items-center justify-between text-[11px] font-mono-tech text-[#768078]">
          <span>↑↓ Navigate · Enter Jump · Esc Close</span>
          <span>{results.length} results</span>
        </div>
      </div>
    </div>
  );
}
