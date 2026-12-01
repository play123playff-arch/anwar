import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Cloud,
  Download,
  ExternalLink,
  FileText,
  HardDriveDownload,
  Sparkles,
  X,
} from 'lucide-react';
import type { ReadingItem } from '../types';
import { extractDriveFileId, getDrivePreviewUrl } from '../services/driveService';
import { isUrlCachedOffline, toggleOfflineCache } from '../utils/offlineCache';

interface ReadingViewProps {
  readings: ReadingItem[];
}

const isExternalHttpUrl = (url?: string | null): boolean =>
  Boolean(url && /^https?:\/\//i.test(url));

export const ReadingView: React.FC<ReadingViewProps> = ({ readings }) => {
  const [activeCategory, setActiveCategory] = useState<'magazine' | 'stories'>('magazine');
  const [selectedItem, setSelectedItem] = useState<ReadingItem | null>(null);
  const [offlineMap, setOfflineMap] = useState<Record<string, boolean>>({});
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const magazines = readings.filter((r) => r.category === 'magazine');
  const stories = readings.filter((r) => r.category === 'stories');

  useEffect(() => {
    let active = true;
    const checkAll = async () => {
      const next: Record<string, boolean> = {};
      for (const r of readings) {
        if (r.pdfUrl && !isExternalHttpUrl(r.pdfUrl)) {
          next[r.id] = await isUrlCachedOffline(r.pdfUrl);
        }
      }
      if (active) setOfflineMap(next);
    };
    checkAll();
    return () => {
      active = false;
    };
  }, [readings]);

  const handleToggleOffline = async (item: ReadingItem) => {
    if (!item.pdfUrl || isExternalHttpUrl(item.pdfUrl)) return;
    setBusyId(item.id);
    try {
      const saved = await toggleOfflineCache(item.pdfUrl);
      setOfflineMap((prev) => ({ ...prev, [item.id]: saved }));
    } catch {
      // ignore cache errors gracefully
    } finally {
      setBusyId(null);
    }
  };

  const renderList = (items: ReadingItem[], emptyText: string) => {
    if (items.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#14392B] bg-white dark:bg-[#0A221A] p-8 text-center">
          <BookOpen className="w-8 h-8 mx-auto text-emerald-700/40 dark:text-[#10D982]/40 mb-2" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{emptyText}</p>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => {
          const isSavedOffline = Boolean(offlineMap[item.id]);
          const isDriveFile = Boolean(item.pdfUrl && extractDriveFileId(item.pdfUrl));
          const isExternalPdf = isExternalHttpUrl(item.pdfUrl);
          const hasCover = Boolean(item.coverUrl && !failedCovers[item.id]);
          const dateLabel = new Date(item.createdAt).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });

          return (
            <article
              key={item.id}
              className="rounded-2xl border border-slate-200 dark:border-[#14392B] bg-white dark:bg-[#0A221A] overflow-hidden flex flex-col justify-between"
            >
              {/* Prominent Clickable Magazine / Story Cover Photo */}
              <button
                type="button"
                onClick={() => setSelectedItem(item)}
                className="group relative w-full aspect-[16/10] bg-slate-100 dark:bg-[#061510] border-b border-slate-200/70 dark:border-[#14392B] overflow-hidden flex items-center justify-center text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0EB872]"
              >
                {hasCover && item.coverUrl ? (
                  <img
                    src={item.coverUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedCovers((prev) => ({ ...prev, [item.id]: true }))
                    }
                    className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-emerald-700 dark:text-[#10D982] px-4 text-center">
                    <FileText className="w-10 h-10" />
                    <span className="text-xs font-semibold mt-1.5">
                      {item.pdfUrl ? 'Magazine PDF' : 'Story'}
                    </span>
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                    {item.pdfUrl ? (
                      <>
                        <Download className="w-3.5 h-3.5 text-[#14D986]" />
                        Tap photo to Download &amp; Read
                      </>
                    ) : (
                      <>
                        <BookOpen className="w-3.5 h-3.5 text-[#14D986]" />
                        Tap photo to Read
                      </>
                    )}
                  </span>
                  {isDriveFile && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-black/60 border border-white/15 px-2 py-0.5 text-[11px] font-medium text-white">
                      <Cloud className="w-3 h-3 text-[#14D986]" />
                      Google Drive
                    </span>
                  )}
                </div>
              </button>

              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span>{item.category === 'magazine' ? 'Magazine' : 'Stories'}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{dateLabel}</span>
                  </div>
                  <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white line-clamp-2">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-emerald-700 dark:text-[#10D982] truncate">
                    {item.author}
                  </p>
                  {item.description && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {item.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="px-4 py-3 bg-slate-50 dark:bg-[#071812] border-t border-slate-100 dark:border-[#14392B] flex flex-wrap items-center gap-2">
                {item.pdfUrl ? (
                  <>
                    <a
                      href={item.pdfUrl}
                      download={!isExternalPdf ? item.pdfName || `${item.title}.pdf` : undefined}
                      target={isExternalPdf ? '_blank' : undefined}
                      rel={isExternalPdf ? 'noreferrer' : undefined}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0EB872] px-3.5 py-2 text-xs font-bold text-[#041A11] hover:bg-[#10CE80] transition-colors min-h-[40px] whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </a>
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#1A4736] bg-white dark:bg-[#102920] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16382B] transition-colors min-h-[40px] whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Preview
                    </button>
                    {!isExternalPdf && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleToggleOffline(item)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap ${
                          isSavedOffline
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-[#10D982]'
                            : 'border-slate-200 dark:border-[#1A4736] bg-white dark:bg-[#102920] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16382B]'
                        }`}
                      >
                        {isSavedOffline ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Saved Offline
                          </>
                        ) : (
                          <>
                            <HardDriveDownload className="w-3.5 h-3.5" />
                            Save Offline
                          </>
                        )}
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0EB872] px-3.5 py-2 text-xs font-bold text-[#041A11] hover:bg-[#10CE80] transition-colors min-h-[40px] whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Read Now
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    );
  };

  const selectedIsExternal = isExternalHttpUrl(selectedItem?.pdfUrl);
  const selectedIsDrive = Boolean(
    selectedItem?.pdfUrl && extractDriveFileId(selectedItem.pdfUrl)
  );
  const selectedPreviewSrc = selectedItem?.pdfUrl
    ? getDrivePreviewUrl(selectedItem.pdfUrl)
    : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Reading Library
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Explore AL ANWAR Magazines and Stories — click any cover photo to download or read.
          </p>
        </div>

        {/* Two Primary Columns Switcher: Magazine & Stories */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-200/70 dark:bg-[#071812] border border-slate-200 dark:border-[#14392B] w-full sm:w-auto sm:min-w-[260px]">
          <button
            type="button"
            onClick={() => setActiveCategory('magazine')}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap min-h-[44px] ${
              activeCategory === 'magazine'
                ? 'bg-white dark:bg-[#0EB872] text-emerald-700 dark:text-[#041A11] shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Magazine ({magazines.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveCategory('stories')}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap min-h-[44px] ${
              activeCategory === 'stories'
                ? 'bg-white dark:bg-[#0EB872] text-emerald-700 dark:text-[#041A11] shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Stories ({stories.length})
          </button>
        </div>
      </div>

      {/* Show Active Column cleanly */}
      {activeCategory === 'magazine'
        ? renderList(magazines, 'No magazines uploaded yet. Admin can upload Magazine PDFs anytime.')
        : renderList(stories, 'No stories uploaded yet. Admin can upload Stories or PDFs anytime.')}

      {/* Reader & Direct Download Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4">
          <div className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-white dark:bg-[#0A221A] border border-slate-200 dark:border-[#14392B] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-[#14392B]">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {selectedItem.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {selectedItem.category === 'magazine' ? 'Magazine' : 'Stories'} · {selectedItem.author}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {selectedItem.pdfUrl && (
                  <a
                    href={selectedItem.pdfUrl}
                    download={!selectedIsExternal ? selectedItem.pdfName || `${selectedItem.title}.pdf` : undefined}
                    target={selectedIsExternal ? '_blank' : undefined}
                    rel={selectedIsExternal ? 'noreferrer' : undefined}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EB872] px-3.5 py-2 text-xs font-bold text-[#041A11] hover:bg-[#10CE80] min-h-[38px]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#102920]"
                  aria-label="Close reader"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {selectedItem.pdfUrl && (
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {selectedItem.coverUrl && !failedCovers[selectedItem.id] && (
                      <img
                        src={selectedItem.coverUrl}
                        alt={selectedItem.title}
                        referrerPolicy="no-referrer"
                        className="h-14 w-11 rounded-lg object-cover border border-emerald-500/25 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {selectedItem.pdfName || `${selectedItem.title}.pdf`}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mt-0.5">
                        {selectedIsDrive ? (
                          <>
                            <Cloud className="w-3.5 h-3.5 text-emerald-700 dark:text-[#10D982]" />
                            Direct Google Drive Download (Zero App Storage)
                          </>
                        ) : (
                          'Ready to download or read below'
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={selectedItem.pdfUrl}
                      download={!selectedIsExternal ? selectedItem.pdfName || `${selectedItem.title}.pdf` : undefined}
                      target={selectedIsExternal ? '_blank' : undefined}
                      rel={selectedIsExternal ? 'noreferrer' : undefined}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0EB872] px-4 py-2.5 text-xs font-bold text-[#041A11] hover:bg-[#10CE80] min-h-[42px]"
                    >
                      <Download className="w-4 h-4" />
                      Download Magazine
                    </a>
                    <a
                      href={selectedPreviewSrc}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-[#1A4736] bg-white dark:bg-[#102920] px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16382B] min-h-[42px]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open
                    </a>
                  </div>
                </div>
              )}

              {selectedItem.description && (
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedItem.description}
                </p>
              )}

              {selectedItem.contentText && (
                <div className="rounded-xl bg-slate-50 dark:bg-[#061510] border border-slate-200 dark:border-[#14392B] p-4 sm:p-6 text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                  {selectedItem.contentText}
                </div>
              )}

              {selectedItem.pdfUrl && (
                <div className="space-y-2">
                  <iframe
                    src={selectedPreviewSrc}
                    title={selectedItem.title}
                    allow="autoplay"
                    className="w-full h-[58vh] rounded-xl border border-slate-200 dark:border-[#14392B] bg-slate-100"
                  />
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      {selectedItem.pdfName || 'PDF Document'}
                    </span>
                    <a
                      href={selectedItem.pdfUrl}
                      download={!selectedIsExternal ? selectedItem.pdfName || `${selectedItem.title}.pdf` : undefined}
                      target={selectedIsExternal ? '_blank' : undefined}
                      rel={selectedIsExternal ? 'noreferrer' : undefined}
                      className="font-semibold text-emerald-700 dark:text-[#10D982] hover:underline"
                    >
                      Download PDF
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
