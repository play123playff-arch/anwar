import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  HardDriveDownload,
  Image as ImageIcon,
  Maximize2,
  PlayCircle,
  Video,
  X,
} from 'lucide-react';
import type { AchievementItem } from '../types';
import { isUrlCachedOffline, toggleOfflineCache } from '../utils/offlineCache';

interface AchievementsViewProps {
  achievements: AchievementItem[];
}

export const AchievementsView: React.FC<AchievementsViewProps> = ({ achievements }) => {
  const [activeMediaTab, setActiveMediaTab] = useState<'photos' | 'videos'>('photos');
  const [fullscreenItem, setFullscreenItem] = useState<AchievementItem | null>(null);
  const [offlineMap, setOfflineMap] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const photos = achievements.filter((a) => a.mediaType === 'photo');
  const videos = achievements.filter((a) => a.mediaType === 'video');
  const displayedItems = activeMediaTab === 'photos' ? photos : videos;

  useEffect(() => {
    let active = true;
    const checkAll = async () => {
      const next: Record<string, boolean> = {};
      for (const item of achievements) {
        next[item.id] = await isUrlCachedOffline(item.mediaUrl);
      }
      if (active) setOfflineMap(next);
    };
    checkAll();
    return () => {
      active = false;
    };
  }, [achievements]);

  const handleToggleOffline = async (item: AchievementItem) => {
    setBusyId(item.id);
    try {
      const saved = await toggleOfflineCache(item.mediaUrl);
      setOfflineMap((prev) => ({ ...prev, [item.id]: saved }));
    } catch {
      // ignore gracefully
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Achievements
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Photos and videos displayed in exact upload sequence.
          </p>
        </div>

        {/* Two Columns Switcher: Photos & Videos */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-200/70 dark:bg-[#071812] border border-slate-200 dark:border-[#14392B] w-full sm:w-auto sm:min-w-[260px]">
          <button
            type="button"
            onClick={() => setActiveMediaTab('photos')}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap min-h-[44px] inline-flex items-center justify-center gap-1.5 ${
              activeMediaTab === 'photos'
                ? 'bg-white dark:bg-[#0EB872] text-emerald-700 dark:text-[#041A11] shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            Photos ({photos.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveMediaTab('videos')}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap min-h-[44px] inline-flex items-center justify-center gap-1.5 ${
              activeMediaTab === 'videos'
                ? 'bg-white dark:bg-[#0EB872] text-emerald-700 dark:text-[#041A11] shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Video className="w-4 h-4" />
            Videos ({videos.length})
          </button>
        </div>
      </div>

      {/* Media Gallery (Only Admin-Uploaded Photos or Videos) */}
      {displayedItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#14392B] bg-white dark:bg-[#0A221A] p-10 text-center">
          {activeMediaTab === 'photos' ? (
            <ImageIcon className="w-8 h-8 mx-auto text-emerald-700/40 dark:text-[#10D982]/40 mb-2" />
          ) : (
            <Video className="w-8 h-8 mx-auto text-emerald-700/40 dark:text-[#10D982]/40 mb-2" />
          )}
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {activeMediaTab === 'photos'
              ? 'No photos uploaded yet. Photos uploaded by Admin will appear here live.'
              : 'No videos uploaded yet. Videos uploaded by Admin will appear here live.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedItems.map((item, idx) => {
            const isSavedOffline = Boolean(offlineMap[item.id]);
            const orderLabel = String(idx + 1).padStart(2, '0');

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-[#14392B] bg-white dark:bg-[#0A221A] overflow-hidden flex flex-col justify-between"
              >
                <div className="relative aspect-[4/3] bg-black overflow-hidden">
                  {item.mediaType === 'photo' ? (
                    <button
                      type="button"
                      onClick={() => setFullscreenItem(item)}
                      className="block h-full w-full group relative"
                      aria-label={`View ${item.title} fullscreen`}
                    >
                      <img
                        src={item.mediaUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <span className="absolute top-2.5 right-2.5 rounded-lg bg-black/60 p-1.5 text-white opacity-90">
                        <Maximize2 className="w-4 h-4" />
                      </span>
                    </button>
                  ) : (
                    <video
                      src={item.mediaUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-contain bg-black"
                    />
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-num">
                      <span>#{orderLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{item.mediaType === 'video' ? 'Video' : 'Photo'}</span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                      {item.title}
                    </h3>
                    {item.caption && (
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {item.caption}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#14392B]">
                    {item.mediaType === 'photo' ? (
                      <button
                        type="button"
                        onClick={() => setFullscreenItem(item)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0EB872] text-[#041A11] px-3 py-2 text-xs font-bold hover:bg-[#10CE80] min-h-[40px] whitespace-nowrap"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        Full Screen
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setFullscreenItem(item)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0EB872] text-[#041A11] px-3 py-2 text-xs font-bold hover:bg-[#10CE80] min-h-[40px] whitespace-nowrap"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        Expand Video
                      </button>
                    )}

                    <a
                      href={item.mediaUrl}
                      download={item.fileName || item.title}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-[#1A4736] bg-white dark:bg-[#102920] px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16382B] min-h-[40px]"
                      aria-label={`Download ${item.title}`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>

                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleToggleOffline(item)}
                      className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold min-h-[40px] ${
                        isSavedOffline
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-[#10D982]'
                          : 'border-slate-200 dark:border-[#1A4736] bg-white dark:bg-[#102920] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16382B]'
                      }`}
                      title={isSavedOffline ? 'Saved Offline' : 'Save Offline'}
                    >
                      {isSavedOffline ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <HardDriveDownload className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Framed White Normal-Bold Typography Plaque Below Media */}
      <div className="rounded-2xl bg-[#0A221A] p-4 sm:p-5 border border-[#14392B] shadow-sm">
        <div className="rounded-xl border border-white/25 px-5 py-5 sm:py-6 text-center">
          <p className="text-base sm:text-xl font-bold text-white tracking-normal leading-snug [text-wrap:balance]">
            The Artistic Achievements and Efforts of Al Anwar Students
          </p>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      {fullscreenItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm p-3 sm:p-6">
          <div className="w-full max-w-4xl flex flex-col gap-3">
            <div className="flex items-center justify-between text-white">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold truncate">{fullscreenItem.title}</h2>
                {fullscreenItem.caption && (
                  <p className="text-xs text-slate-300 truncate">{fullscreenItem.caption}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={fullscreenItem.mediaUrl}
                  download={fullscreenItem.fileName || fullscreenItem.title}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/25 min-h-[40px]"
                >
                  <Download className="w-4 h-4" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setFullscreenItem(null)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25"
                  aria-label="Close fullscreen view"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden bg-black border border-white/15 max-h-[80vh] flex items-center justify-center">
              {fullscreenItem.mediaType === 'photo' ? (
                <img
                  src={fullscreenItem.mediaUrl}
                  alt={fullscreenItem.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[78vh] w-auto object-contain"
                />
              ) : (
                <video
                  src={fullscreenItem.mediaUrl}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[78vh] w-full object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
