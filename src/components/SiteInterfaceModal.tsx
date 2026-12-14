import { useEffect, useState } from 'react';
import {
  ArrowClockwise,
  ArrowUpRight,
  Browser,
  Check,
  Copy,
  Image,
  Minus,
  X,
} from '@phosphor-icons/react';
import { CATEGORY_MAP, type AnimeSite } from '../data/animeIndex';
import { SiteFavicon } from './SiteFavicon';

interface SiteInterfaceModalProps {
  openTabs: AnimeSite[];
  activeTabId: string | null;
  visible: boolean;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onMinimize: () => void;
  onCloseAll: () => void;
}

async function copyUrl(text: string): Promise<void> {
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

export function SiteInterfaceModal({
  openTabs,
  activeTabId,
  visible,
  onSelectTab,
  onCloseTab,
  onMinimize,
  onCloseAll,
}: SiteInterfaceModalProps) {
  const [viewMode, setViewMode] = useState<'live' | 'snapshot'>('live');
  const [copied, setCopied] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const activeSite = openTabs.find((t) => t.id === activeTabId) ?? openTabs[0] ?? null;

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onMinimize();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onMinimize]);

  useEffect(() => {
    setCopied(false);
    setViewMode('live');
  }, [activeSite?.id]);

  if (!visible || !activeSite) return null;

  const liveProxyUrl = `/api/proxy?url=${encodeURIComponent(activeSite.url)}&mode=full&id=modal_${encodeURIComponent(activeSite.id)}&_r=${reloadNonce}`;
  const snapshotUrl = `https://image.thum.io/get/width/1280/crop/800/noanimate/${activeSite.url}`;

  const handleCopy = async () => {
    await copyUrl(activeSite.url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#070B09]/70 backdrop-blur-md"
      onClick={onMinimize}
      role="dialog"
      aria-modal="true"
      aria-label={`${activeSite.name} interface browser`}
    >
      <div
        className="w-full max-w-[1220px] h-[86vh] flex flex-col rounded-[20px] overflow-hidden bg-[#101613]/92 backdrop-blur-2xl border border-[#F2EFE6]/16 shadow-[0_28px_80px_rgba(0,0,0,0.65)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Browser Tab Strip */}
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-2 bg-[#0C110F]/90 border-b border-[#F2EFE6]/10">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0">
            {openTabs.map((tab) => {
              const isActive = tab.id === activeSite.id;
              return (
                <div
                  key={tab.id}
                  onClick={() => onSelectTab(tab.id)}
                  className={`group flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 rounded-[10px] border cursor-pointer shrink-0 max-w-[210px] transition-colors ${
                    isActive
                      ? 'bg-[#1A241F] border-[#E6C677]/45 text-[#F2EFE6]'
                      : 'bg-transparent border-transparent text-[#9BA59D] hover:bg-[#151D19] hover:text-[#F2EFE6]'
                  }`}
                >
                  <SiteFavicon domain={tab.domain} name={tab.name} nsfw={tab.nsfw} size="sm" />
                  <span className="text-[12.5px] font-medium truncate">{tab.name}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                    aria-label={`Close ${tab.name} tab`}
                    className="p-0.5 rounded-[5px] text-[#768078] hover:text-[#F2EFE6] hover:bg-[#F2EFE6]/10 bg-transparent border-0 cursor-pointer shrink-0"
                  >
                    <X size={12} weight="bold" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onMinimize}
              title="Minimize tabs"
              aria-label="Minimize browser tabs"
              className="w-7 h-7 rounded-[8px] flex items-center justify-center bg-[#18211D] hover:bg-[#23302A] text-[#AEB6AE] hover:text-[#F2EFE6] border border-[#F2EFE6]/10 cursor-pointer"
            >
              <Minus size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={onCloseAll}
              title="Close viewer"
              aria-label="Close all tabs"
              className="w-7 h-7 rounded-[8px] flex items-center justify-center bg-[#18211D] hover:bg-[#E58080]/25 text-[#AEB6AE] hover:text-[#F3A6A6] border border-[#F2EFE6]/10 cursor-pointer"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
        </div>

        {/* Browser Address Bar + Live / Snapshot Switch */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 bg-[#121916]/90 border-b border-[#F2EFE6]/10">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              title="Reload live interface"
              aria-label="Reload live interface"
              className="w-8 h-8 rounded-full flex items-center justify-center bg-[#18211D] hover:bg-[#23302A] border border-[#F2EFE6]/12 text-[#AEB6AE] hover:text-[#F2EFE6] cursor-pointer shrink-0"
            >
              <ArrowClockwise size={14} weight="bold" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0 flex-1 bg-[#0B100E]/85 border border-[#F2EFE6]/12 rounded-full px-3.5 py-1.5">
              <span className="w-2 h-2 rounded-full bg-[#7ED493] shrink-0" />
              <SiteFavicon domain={activeSite.domain} name={activeSite.name} nsfw={activeSite.nsfw} size="sm" />
              <span className="font-mono-tech text-[12px] text-[#D8D5CB] truncate flex-1">
                {activeSite.url}
              </span>
              <span className="hidden md:inline-block text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[#E6C677]/14 text-[#E6C677] shrink-0">
                {CATEGORY_MAP[activeSite.category].shortLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center rounded-full bg-[#0B100E] border border-[#F2EFE6]/12 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('live')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium border-0 cursor-pointer transition-colors ${
                  viewMode === 'live'
                    ? 'bg-[#E6C677] text-[#0E1311]'
                    : 'bg-transparent text-[#AEB6AE] hover:text-[#F2EFE6]'
                }`}
              >
                <Browser size={13} weight="bold" />
                <span>Live</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('snapshot')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium border-0 cursor-pointer transition-colors ${
                  viewMode === 'snapshot'
                    ? 'bg-[#E6C677] text-[#0E1311]'
                    : 'bg-transparent text-[#AEB6AE] hover:text-[#F2EFE6]'
                }`}
              >
                <Image size={13} weight="bold" />
                <span>Snapshot</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#18211D] hover:bg-[#23302A] border border-[#F2EFE6]/14 text-[12px] font-medium text-[#F2EFE6] cursor-pointer"
            >
              {copied ? <Check size={13} weight="bold" className="text-[#E6C677]" /> : <Copy size={13} weight="bold" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>

            <a
              href={activeSite.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E6C677] hover:bg-[#F2D893] text-[12px] font-semibold text-[#0E1311] no-underline transition-colors"
            >
              <span>Open Site</span>
              <ArrowUpRight size={13} weight="bold" />
            </a>
          </div>
        </div>

        {/* Website Interface Viewport */}
        <div className="relative flex-1 bg-[#0B100E] overflow-hidden">
          {viewMode === 'live' ? (
            <iframe
              key={`${activeSite.id}-${reloadNonce}`}
              src={liveProxyUrl}
              title={`${activeSite.name} live website interface`}
              className="w-full h-full border-0 bg-[#101613]"
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
            />
          ) : (
            <div className="w-full h-full overflow-y-auto p-4 sm:p-6 flex flex-col items-center gap-4 dark-scroll">
              <div className="w-full max-w-[980px] rounded-[14px] overflow-hidden border border-[#F2EFE6]/14 bg-[#121815] shadow-2xl">
                <img
                  src={snapshotUrl}
                  alt={`${activeSite.name} interface preview`}
                  className="w-full h-auto block object-cover"
                />
              </div>
              <div className="w-full max-w-[980px] rounded-[14px] bg-[#141C18]/90 border border-[#F2EFE6]/12 p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-[15px] font-semibold text-[#F2EFE6]">{activeSite.name}</div>
                  <p className="text-[13px] text-[#AEB6AE] m-0 mt-0.5">{activeSite.summary}</p>
                </div>
                <a
                  href={activeSite.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E6C677] hover:bg-[#F2D893] text-[13px] font-semibold text-[#0E1311] no-underline shrink-0"
                >
                  <span>Launch {activeSite.name}</span>
                  <ArrowUpRight size={14} weight="bold" />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
