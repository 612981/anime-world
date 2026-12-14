import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  BookmarkSimple,
  Browser,
  Check,
  Copy,
  MagnifyingGlass,
  Pause,
  Play,
  Rows,
  SealCheck,
  ShieldWarning,
  Shuffle,
  SpeakerHigh,
  SpeakerSlash,
  SquaresFour,
  X,
} from '@phosphor-icons/react';
import {
  ALL_ANIME_SITES,
  ANIME_STATS,
  CATEGORIES,
  CATEGORY_MAP,
  CREDIT_PROFILES,
  type AnimeCategoryId,
  type AnimeSite,
} from './data/animeIndex';
import { SakugaButton } from './components/SakugaButton';
import { AnimeCard } from './components/AnimeCard';
import { SiteFavicon } from './components/SiteFavicon';
import { CommandPalette } from './components/CommandPalette';
import { SiteInterfaceModal } from './components/SiteInterfaceModal';
import { LOCK_CONFIG, VaultLockGate } from './components/VaultLockGate';

const SAVED_STORAGE_KEY = 'anime_vault_saved_v1';
const PAGE_STEP = 18;

type QuickFilter = 'all' | 'top' | 'subdub' | 'clean' | 'oss' | 'rare';
type ViewMode = 'grid' | 'list';

const SPOTLIGHT_NAMES = ['Miruro', 'KotoPlay', 'Nyaa.si', 'Sakugabooru'];

async function copyPlainText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // fallback
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

export default function App() {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCK_CONFIG.storageKey) === '1';
    } catch {
      return false;
    }
  });
  const [selectedCategory, setSelectedCategory] = useState<'all' | AnimeCategoryId>('all');
  const [nsfwEnabled, setNsfwEnabled] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);
  const [showAll, setShowAll] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [copiedSavedList, setCopiedSavedList] = useState(false);

  // Full-site background video controls
  const [videoPaused, setVideoPaused] = useState(false);
  const [bgMuted, setBgMuted] = useState(true);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);

  // Multi-tab Website Interface viewer state
  const [openTabs, setOpenTabs] = useState<AnimeSite[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [tabsModalVisible, setTabsModalVisible] = useState(false);

  const savedCopyTimerRef = useRef<number | null>(null);

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // ignore storage errors
    }
  }, [savedIds]);

  useEffect(() => {
    return () => {
      if (savedCopyTimerRef.current) window.clearTimeout(savedCopyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (e.key === '/' && !paletteOpen && !tabsModalVisible) {
        const active = document.activeElement as HTMLElement | null;
        const isTyping =
          active &&
          (active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            active.isContentEditable);
        if (!isTyping) {
          e.preventDefault();
          setPaletteOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, tabsModalVisible]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const toggleSave = useCallback((id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleOpenInterface = useCallback((site: AnimeSite) => {
    setOpenTabs((prev) => (prev.some((t) => t.id === site.id) ? prev : [...prev, site]));
    setActiveTabId(site.id);
    setTabsModalVisible(true);
  }, []);

  const handleCloseTab = useCallback((id: string) => {
    setOpenTabs((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) {
        setTabsModalVisible(false);
        setActiveTabId(null);
      } else {
        setActiveTabId((curr) => (curr === id ? next[next.length - 1].id : curr));
      }
      return next;
    });
  }, []);

  const toggleBgVideo = () => {
    const v = bgVideoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setVideoPaused(false);
    } else {
      v.pause();
      setVideoPaused(true);
    }
  };

  const toggleBgAudio = () => {
    const v = bgVideoRef.current;
    if (!v) return;
    const nextMuted = !bgMuted;
    v.muted = nextMuted;
    setBgMuted(nextMuted);
    if (!nextMuted && v.paused) {
      v.play().catch(() => {});
      setVideoPaused(false);
    }
  };

  const spotlightSites = useMemo(
    () =>
      SPOTLIGHT_NAMES.map((name) => ALL_ANIME_SITES.find((s) => s.name === name)).filter(
        (s): s is NonNullable<typeof s> => !!s
      ),
    []
  );

  const categoryStats = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of CATEGORIES) {
      counts[c.id] = ALL_ANIME_SITES.filter((s) => s.category === c.id).length;
    }
    return counts;
  }, []);

  const isHentaiGateLocked = selectedCategory === 'hentai' && !nsfwEnabled;

  const filteredSites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return ALL_ANIME_SITES.filter((site) => {
      if (site.nsfw && !nsfwEnabled) return false;
      if (selectedCategory !== 'all' && site.category !== selectedCategory) return false;
      if (savedOnly && !savedSet.has(site.id)) return false;

      if (quickFilter === 'top' && !site.topPick) return false;
      if (
        quickFilter === 'subdub' &&
        !site.tags.some(
          (t) =>
            t.toLowerCase().includes('sub/dub') || t.toLowerCase().includes('dual audio')
        )
      )
        return false;
      if (
        quickFilter === 'clean' &&
        !site.tags.some(
          (t) =>
            t.toLowerCase().includes('clean ui') ||
            t.toLowerCase().includes('no ads') ||
            t.toLowerCase().includes('zero ads')
        )
      )
        return false;
      if (
        quickFilter === 'oss' &&
        !site.tags.some((t) => t.toLowerCase().includes('open source'))
      )
        return false;
      if (
        quickFilter === 'rare' &&
        !site.tags.some(
          (t) =>
            t.toLowerCase().includes('rare') ||
            t.toLowerCase().includes('archive') ||
            t.toLowerCase().includes('sakuga') ||
            t.toLowerCase().includes('japanese raw') ||
            t.toLowerCase().includes('hidden') ||
            t.toLowerCase().includes('retro')
        )
      )
        return false;

      if (!q) return true;
      const hay = `${site.name} ${site.domain} ${site.summary} ${CATEGORY_MAP[site.category].label} ${site.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [nsfwEnabled, selectedCategory, savedOnly, savedSet, quickFilter, searchQuery]);

  const shouldPaginate =
    selectedCategory === 'all' &&
    !searchQuery.trim() &&
    !savedOnly &&
    quickFilter === 'all' &&
    !showAll &&
    filteredSites.length > visibleLimit;

  const visibleSites = shouldPaginate
    ? filteredSites.slice(0, visibleLimit)
    : filteredSites;

  const jumpToSite = useCallback((pick: AnimeSite, delayMs = 200) => {
    if (pick.nsfw) setNsfwEnabled(true);
    setSelectedCategory(pick.category);
    setQuickFilter('all');
    setSavedOnly(false);
    setSearchQuery('');
    setShowAll(true);
    setHighlightedId(pick.id);
    window.setTimeout(() => {
      document.getElementById(pick.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, delayMs);
    window.setTimeout(() => {
      setHighlightedId((curr) => (curr === pick.id ? null : curr));
    }, 2600);
  }, []);

  const handleRandomSite = () => {
    const pool = ALL_ANIME_SITES.filter((s) => !s.nsfw || nsfwEnabled);
    if (!pool.length) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    handleOpenInterface(pick);
  };

  const handleTagClick = useCallback((tag: string) => {
    setSelectedCategory('all');
    setQuickFilter('all');
    setSearchQuery(tag);
    document.getElementById('vault')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleCopySavedList = async () => {
    const saved = ALL_ANIME_SITES.filter((s) => savedSet.has(s.id));
    if (!saved.length) return;
    const lines = [
      `Anime Vault — Saved Sites (${saved.length})`,
      '',
      ...saved.map((s, idx) => `${idx + 1}. ${s.name} (${s.url}) — ${s.summary}`),
    ];
    await copyPlainText(lines.join('\n'));
    setCopiedSavedList(true);
    if (savedCopyTimerRef.current) window.clearTimeout(savedCopyTimerRef.current);
    savedCopyTimerRef.current = window.setTimeout(() => setCopiedSavedList(false), 1800);
  };

  const activeAvailableTotal = nsfwEnabled ? ANIME_STATS.total : ANIME_STATS.sfw;

  return (
    <div id="top" className="relative min-h-[100dvh] flex flex-col text-[#F2EFE6]">
      {/* FULL-SITE FIXED LOOPING BACKGROUND VIDEO (Dedicated GPU Layer) */}
      <div
        aria-hidden="true"
        className="bg-video-layer fixed inset-0 z-0 w-screen h-screen overflow-hidden pointer-events-none bg-[#0B100E]"
      >
        <video
          ref={bgVideoRef}
          src="/bg-anime.mp4"
          poster="/bg-poster.jpg"
          autoPlay
          loop
          muted={bgMuted}
          playsInline
          className="w-full h-full object-cover object-[center_42%]"
        />
        <div className="absolute inset-0 bg-[#0A0F0D]/55" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0A0F0D]/45 via-transparent to-[#0A0F0D]/82" />
      </div>

      {/* FOREGROUND SITE SHELL */}
      {!unlocked ? (
        <VaultLockGate
          onUnlock={() => setUnlocked(true)}
          bgMuted={bgMuted}
          videoPaused={videoPaused}
          onToggleAudio={toggleBgAudio}
          onToggleVideo={toggleBgVideo}
        />
      ) : (
        <>
        <div className="relative z-10 flex flex-col min-h-[100dvh]">
        {/* Translucent Frosted Glass Navbar */}
        <header className="sticky top-0 z-30 h-[62px] bg-[#0B110E]/75 backdrop-blur-md border-b border-[#F2EFE6]/10">
          <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-7 flex items-center justify-between gap-3">
            <a
              href="#top"
              className="inline-flex items-center gap-2.5 text-[#F2EFE6] no-underline shrink-0"
            >
              <span className="font-editorial text-[25px] leading-none tracking-[-0.01em]">
                Anime Vault
              </span>
              <span className="hidden lg:inline-block font-mono-tech text-[10.5px] text-[#AEB6AE] px-2.5 py-0.5 rounded-full bg-[#F2EFE6]/6 border border-[#F2EFE6]/10">
                {ANIME_STATS.total} live
              </span>
            </a>

            {/* Frosted ⌘K Quick Jump */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open quick command search (Ctrl+K or Command+K)"
              className="hidden sm:inline-flex items-center justify-between gap-4 w-[220px] md:w-[290px] px-3.5 py-1.5 rounded-full bg-[#121916]/80 hover:bg-[#18221D]/95 border border-[#F2EFE6]/14 hover:border-[#E6C677]/45 text-[#AEB6AE] hover:text-[#F2EFE6] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-[12.5px] truncate">
                <MagnifyingGlass size={14} weight="bold" className="text-[#E6C677] shrink-0" />
                <span className="truncate">Search {ANIME_STATS.total} rare sites...</span>
              </span>
              <kbd className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-full bg-[#0B100E]/70 border border-[#F2EFE6]/12 text-[#AEB6AE] shrink-0">
                ⌘K
              </kbd>
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open quick search"
                className="sm:hidden inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#121916]/80 border border-[#F2EFE6]/14 text-[#F2EFE6] cursor-pointer"
              >
                <MagnifyingGlass size={15} weight="bold" />
              </button>

              {openTabs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTabsModalVisible(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E6C677] text-[#0E1311] border border-[#F2D893] text-[11.5px] font-semibold cursor-pointer shrink-0"
                >
                  <Browser size={13} weight="bold" />
                  <span>Tabs ({openTabs.length})</span>
                </button>
              )}

              {savedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSavedOnly((v) => !v);
                    document.getElementById('vault')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11.5px] font-medium cursor-pointer transition-colors shrink-0 ${
                    savedOnly
                      ? 'bg-[#E6C677] text-[#0E1311] border-[#F2D893]'
                      : 'bg-[#121916]/75 text-[#F2EFE6] border-[#F2EFE6]/14 hover:border-[#E6C677]/50'
                  }`}
                >
                  <BookmarkSimple size={13} weight="fill" />
                  <span className="hidden sm:inline">Saved ({savedIds.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleBgAudio}
                aria-label={bgMuted ? 'Unmute background ambient sound' : 'Mute background sound'}
                title={bgMuted ? 'Unmute video sound' : 'Mute video sound'}
                className={`inline-flex items-center justify-center w-8 h-8 rounded-full border cursor-pointer transition-colors shrink-0 ${
                  !bgMuted
                    ? 'bg-[#E6C677]/20 border-[#E6C677]/60 text-[#F2D893]'
                    : 'bg-[#121916]/75 border-[#F2EFE6]/14 text-[#AEB6AE] hover:text-[#F2EFE6]'
                }`}
              >
                {bgMuted ? <SpeakerSlash size={14} weight="bold" /> : <SpeakerHigh size={14} weight="bold" />}
              </button>

              <button
                type="button"
                onClick={toggleBgVideo}
                aria-label={videoPaused ? 'Play background video' : 'Pause background video'}
                title={videoPaused ? 'Play background video' : 'Pause background video'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#121916]/75 border border-[#F2EFE6]/14 text-[#AEB6AE] hover:text-[#F2EFE6] cursor-pointer transition-colors shrink-0"
              >
                {videoPaused ? <Play size={13} weight="fill" /> : <Pause size={13} weight="fill" />}
              </button>

              {CREDIT_PROFILES.map((profile, idx) => (
                <a
                  key={profile.handle}
                  href={profile.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${
                    idx === 1 ? 'hidden xl:inline-flex' : 'hidden sm:inline-flex'
                  } items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#121916]/75 border border-[#F2EFE6]/14 hover:border-[#E6C677]/45 transition-colors no-underline shrink-0`}
                >
                  <img
                    src={profile.avatar}
                    alt={profile.displayName}
                    width={19}
                    height={19}
                    className="w-[19px] h-[19px] rounded-full object-cover"
                  />
                  <span className="text-[11.5px] font-medium text-[#F2EFE6]">{profile.handle}</span>
                  <SealCheck size={13} weight="fill" className="text-[#E6C677]" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </header>

        <main className="flex-1">
          {/* QUIET FULL-BLEED HERO OVERLAY */}
          <section className="max-w-[1280px] mx-auto px-4 sm:px-7 pt-14 sm:pt-20 pb-8 sm:pb-12">
            <div className="max-w-[640px]">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0E1411]/72 border border-[#F2EFE6]/15 mb-5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#7ED493]" />
                <span className="text-[12px] font-medium text-[#E8E4D8]">
                  秘蔵アニメ索引 · {ANIME_STATS.total} rare live-verified sites · zero paywalls
                </span>
              </div>

              <h1 className="font-editorial text-[52px] sm:text-[66px] lg:text-[74px] font-normal tracking-[-0.02em] leading-[0.98] text-[#F6F3EB] m-0 drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
                Rare anime sites,
                <br />
                <span className="italic text-[#E6C677]">all live in one desk</span>
              </h1>

              <p className="text-[15.5px] sm:text-[16.5px] leading-[1.62] text-[#D7DBD2] max-w-[48ch] mt-4 mb-7 drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]">
                No Netflix, YouTube, or paid corporate streams — only underground, cult, and
                community-built gems, health-checked live and ready to open straight inside a tab.
              </p>

              <div className="flex flex-wrap items-center gap-3 mb-7">
                <SakugaButton
                  variant="primary"
                  onClick={() => {
                    document.getElementById('vault')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <span className="inline-flex items-center gap-2">
                    <span>Explore {ANIME_STATS.total} sites</span>
                    <ArrowDown size={15} weight="bold" aria-hidden="true" />
                  </span>
                </SakugaButton>

                <SakugaButton variant="secondary" onClick={handleRandomSite}>
                  <span className="inline-flex items-center gap-2">
                    <Shuffle size={15} weight="bold" aria-hidden="true" />
                    <span>Open random tab</span>
                  </span>
                </SakugaButton>
              </div>

              {/* Quick-Open Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11.5px] text-[#AEB6AE] mr-1">Quick tab:</span>
                {spotlightSites.map((site) => (
                  <button
                    key={site.id}
                    type="button"
                    onClick={() => handleOpenInterface(site)}
                    className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0E1411]/72 hover:bg-[#18221D]/95 border border-[#F2EFE6]/15 hover:border-[#E6C677]/55 text-[12px] font-medium text-[#F2EFE6] cursor-pointer transition-colors"
                  >
                    <SiteFavicon domain={site.domain} name={site.name} size="sm" eager />
                    <span>{site.name}</span>
                    <Browser
                      size={12}
                      weight="bold"
                      className="text-[#AEB6AE] group-hover:text-[#E6C677]"
                    />
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* DIRECTORY WORKSPACE SECTION (#vault) */}
          <section
            id="vault"
            className="max-w-[1280px] mx-auto px-4 sm:px-7 pt-4 pb-16 scroll-mt-[72px]"
          >
            {/* Clean Section Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-4">
              <div className="flex items-baseline gap-3 flex-wrap">
                <h2 className="font-editorial text-[36px] sm:text-[40px] font-normal tracking-[-0.015em] leading-none text-[#F6F3EB] m-0 drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]">
                  {savedOnly
                    ? 'Saved sites'
                    : selectedCategory === 'all'
                      ? 'All rare sites'
                      : CATEGORY_MAP[selectedCategory].label}
                </h2>
                <span className="font-mono-tech text-[11.5px] px-2.5 py-0.5 rounded-full bg-[#0F1512]/85 border border-[#F2EFE6]/14 text-[#E6C677]">
                  {filteredSites.length} shown
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                {savedOnly && savedIds.length > 0 && (
                  <SakugaButton
                    variant="compact"
                    onClick={handleCopySavedList}
                    isActive={copiedSavedList}
                    ariaLabel="Copy all saved anime sites"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {copiedSavedList ? (
                        <Check size={13} weight="bold" aria-hidden="true" />
                      ) : (
                        <Copy size={13} weight="bold" aria-hidden="true" />
                      )}
                      <span>{copiedSavedList ? 'Copied!' : 'Copy Saved'}</span>
                    </span>
                  </SakugaButton>
                )}

                <div className="w-full sm:w-[250px]">
                  <div className="relative flex items-center">
                    <MagnifyingGlass
                      size={15}
                      weight="bold"
                      className="absolute left-3.5 text-[#8E9890] pointer-events-none"
                    />
                    <input
                      id="anime-search"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      aria-label="Filter anime sites"
                      placeholder="Filter Miruro, Sakugabooru..."
                      className="w-full bg-[#0F1512]/88 border border-[#F2EFE6]/14 rounded-[11px] pl-9 pr-8 py-2 text-[13.5px] text-[#F2EFE6] placeholder:text-[#768078] focus:outline-none focus:border-[#E6C677]/60 transition-colors"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 text-[#AEB6AE] hover:text-[#F2EFE6] bg-transparent border-0 p-0.5 cursor-pointer"
                      >
                        <X size={14} weight="bold" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky Frosted Category Bar */}
            <div className="sticky top-[62px] z-20 rounded-[16px] glass-panel px-3.5 sm:px-4 py-3 mb-6 shadow-[0_12px_28px_rgba(0,0,0,0.3)]">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSavedOnly(false);
                    setShowAll(false);
                    setVisibleLimit(PAGE_STEP);
                  }}
                  className={`inline-flex items-center gap-2 shrink-0 px-3.5 py-1.5 rounded-full border text-[12.5px] font-medium cursor-pointer transition-colors ${
                    selectedCategory === 'all' && !savedOnly
                      ? 'bg-[#F2EFE6] text-[#0E1311] border-[#F2EFE6]'
                      : 'bg-[#121916]/75 text-[#C5CCC5] border-[#F2EFE6]/12 hover:border-[#E6C677]/50 hover:text-[#F2EFE6]'
                  }`}
                >
                  <span>All</span>
                  <span className="font-mono-tech text-[11px] opacity-70">
                    {activeAvailableTotal}
                  </span>
                </button>

                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id && !savedOnly;
                  const isNsfwTab = !!cat.nsfw;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSavedOnly(false);
                        setSelectedCategory(cat.id);
                      }}
                      className={`inline-flex items-center gap-2 shrink-0 px-3.5 py-1.5 rounded-full border text-[12.5px] font-medium cursor-pointer transition-colors ${
                        active
                          ? isNsfwTab
                            ? 'bg-[#E58080] text-[#0E1311] border-[#F3A6A6]'
                            : 'bg-[#E6C677] text-[#0E1311] border-[#F2D893]'
                          : isNsfwTab
                            ? 'bg-[#2B1B1D]/75 text-[#F3A6A6] border-[#E58080]/30 hover:border-[#E58080]'
                            : 'bg-[#121916]/75 text-[#C5CCC5] border-[#F2EFE6]/12 hover:border-[#E6C677]/50 hover:text-[#F2EFE6]'
                      }`}
                    >
                      <span>{cat.shortLabel}</span>
                      <span className="font-mono-tech text-[11px] opacity-70">
                        {categoryStats[cat.id] ?? 0}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      ['all', 'Everything'],
                      ['top', 'Top Picks'],
                      ['subdub', 'Sub / Dub'],
                      ['clean', 'Clean / No Ads'],
                      ['oss', 'Open Source'],
                      ['rare', 'Rare & Archives'],
                    ] as Array<[QuickFilter, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setQuickFilter(key)}
                      className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium border cursor-pointer transition-colors ${
                        quickFilter === key
                          ? 'bg-[#E6C677]/18 text-[#F2D893] border-[#E6C677]/50'
                          : 'bg-transparent text-[#AEB6AE] border-[#F2EFE6]/10 hover:text-[#F2EFE6]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div
                  role="group"
                  aria-label="Layout view"
                  className="inline-flex items-center rounded-full bg-[#121916]/80 border border-[#F2EFE6]/12 p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-pressed={viewMode === 'grid'}
                    aria-label="Interface cards grid view"
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-medium border-0 cursor-pointer transition-colors ${
                      viewMode === 'grid'
                        ? 'bg-[#F2EFE6] text-[#0E1311]'
                        : 'bg-transparent text-[#AEB6AE] hover:text-[#F2EFE6]'
                    }`}
                  >
                    <SquaresFour size={13} weight="bold" />
                    <span className="hidden sm:inline">Interfaces</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-pressed={viewMode === 'list'}
                    aria-label="Compact list view"
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-medium border-0 cursor-pointer transition-colors ${
                      viewMode === 'list'
                        ? 'bg-[#F2EFE6] text-[#0E1311]'
                        : 'bg-transparent text-[#AEB6AE] hover:text-[#F2EFE6]'
                    }`}
                  >
                    <Rows size={13} weight="bold" />
                    <span className="hidden sm:inline">List</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 18+ Opt-In Gate Card */}
            {isHentaiGateLocked ? (
              <div className="glass-panel !border-[#E58080]/35 rounded-[18px] p-8 sm:p-10 text-center max-w-[540px] mx-auto my-8">
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#2B1B1D] text-[#F3A6A6] border border-[#E58080]/35 mb-4">
                  <ShieldWarning size={24} weight="bold" />
                </span>
                <h3 className="font-editorial text-[32px] font-normal text-[#F2EFE6] mb-2 mt-0">
                  18+ Hentai &amp; Doujinshi Vault
                </h3>
                <p className="text-[14px] text-[#AEB6AE] mb-6 leading-relaxed">
                  This tab holds {ANIME_STATS.nsfw} verified adult anime streaming, doujinshi, and
                  booru interfaces. Confirm you are 18+ to reveal them.
                </p>
                <SakugaButton
                  variant="compact"
                  isNsfw
                  onClick={() => setNsfwEnabled(true)}
                  className="!px-5 !py-2.5 !text-[13px] !rounded-full"
                >
                  I&apos;m 18+ — Show {ANIME_STATS.nsfw} adult sites
                </SakugaButton>
              </div>
            ) : visibleSites.length > 0 ? (
              <>
                <div
                  className={
                    viewMode === 'list'
                      ? 'flex flex-col gap-2.5'
                      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                  }
                >
                  {visibleSites.map((site) => (
                    <AnimeCard
                      key={site.id}
                      site={site}
                      saved={savedSet.has(site.id)}
                      highlighted={highlightedId === site.id}
                      viewMode={viewMode}
                      onToggleSave={toggleSave}
                      onOpenInterface={handleOpenInterface}
                      onTagClick={handleTagClick}
                    />
                  ))}
                </div>

                {shouldPaginate && (
                  <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                    <SakugaButton
                      variant="secondary"
                      onClick={() => setVisibleLimit((n) => n + PAGE_STEP)}
                    >
                      Load {Math.min(PAGE_STEP, filteredSites.length - visibleSites.length)} more
                    </SakugaButton>
                    <SakugaButton variant="primary" onClick={() => setShowAll(true)}>
                      Show all {filteredSites.length} sites
                    </SakugaButton>
                  </div>
                )}
              </>
            ) : (
              <div className="glass-panel rounded-[16px] p-10 text-center">
                <p className="font-editorial text-[28px] font-normal text-[#F2EFE6] mb-2 mt-0">
                  {savedOnly ? 'No anime sites saved yet' : 'No matching sites found'}
                </p>
                <p className="text-[14px] text-[#AEB6AE] mb-5">
                  {savedOnly
                    ? 'Tap the bookmark icon on any card to build your personal list.'
                    : 'Try clearing your search or resetting category filters.'}
                </p>
                <SakugaButton
                  variant="secondary"
                  onClick={() => {
                    setSelectedCategory('all');
                    setQuickFilter('all');
                    setSavedOnly(false);
                    setSearchQuery('');
                  }}
                >
                  Reset filters
                </SakugaButton>
              </div>
            )}
          </section>
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-[#F2EFE6]/10 bg-[#0B100E]/82">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-7 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[12px] text-[#8E9890]">
            <div>
              © 2026 Anime Vault · {ANIME_STATS.total} rare live-verified anime interfaces
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              {CREDIT_PROFILES.map((p, i) => (
                <span key={p.handle} className="inline-flex items-center gap-3">
                  {i > 0 && <span className="text-[#F2EFE6]/20">/</span>}
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#E8E4D8] hover:text-[#E6C677] font-medium no-underline transition-colors"
                  >
                    {p.displayName} ({p.handle})
                  </a>
                </span>
              ))}
            </div>
          </div>
        </footer>
      </div>

      {/* ⌘K Command Palette */}
      <CommandPalette
        open={paletteOpen}
        nsfwEnabled={nsfwEnabled}
        onClose={() => setPaletteOpen(false)}
        onSelectSite={(site) => jumpToSite(site, 180)}
        onOpenInterface={handleOpenInterface}
      />

      {/* Multi-Tab In-App Website Interface Browser */}
      <SiteInterfaceModal
        openTabs={openTabs}
        activeTabId={activeTabId}
        visible={tabsModalVisible}
        onSelectTab={setActiveTabId}
        onCloseTab={handleCloseTab}
        onMinimize={() => setTabsModalVisible(false)}
        onCloseAll={() => {
          setTabsModalVisible(false);
          setOpenTabs([]);
          setActiveTabId(null);
        }}
      />
        </>
      )}
    </div>
  );
}
