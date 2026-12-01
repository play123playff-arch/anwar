import React from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Coins,
  FileText,
  Image as ImageIcon,
  Trophy,
  Video,
} from 'lucide-react';
import type {
  AchievementItem,
  LeaderboardEntry,
  MainTab,
  ReadingItem,
  UserProfile,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  readings: ReadingItem[];
  achievements: AchievementItem[];
  topWinner: LeaderboardEntry | null;
  todayTaskCount: number;
  currentUser: UserProfile | null;
  onNavigateTab: (tab: MainTab) => void;
  onOpenLeaderboard: () => void;
  onOpenProfile: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  readings,
  achievements,
  topWinner,
  todayTaskCount,
  currentUser,
  onNavigateTab,
  onOpenLeaderboard,
  onOpenProfile,
}) => {
  const latestReadings = readings.slice(0, 3);
  const latestAchievements = [...achievements].reverse().slice(0, 3);

  return (
    <div className="space-y-5">
      {/* Hero Banner matching deep forest-emerald card palette */}
      <section className="rounded-3xl border border-emerald-900/15 dark:border-[#14392B] bg-gradient-to-br from-[#0A281E] via-[#0A221A] to-[#071913] text-white shadow-sm p-5 sm:p-8">
        <div className="flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-white p-1.5 shadow-sm shrink-0">
                <img
                  src="/assets/aistudio/Untitled_Design_a07dd145.png"
                  alt="AL ANWAR Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  AL ANWAR
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-snug">
                  Islamic Centre · Reading, Achievements &amp; Daily Tasks
                </p>
                <p className="text-xs font-medium text-[#14D986] font-num">
                  {readings.length} Reading · {achievements.length} Achievements · 100 Coins Daily Task
                </p>
              </div>
            </div>
            <PWAInstallButton />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab('task')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0EB872] px-5 py-2.5 text-sm font-bold text-[#041A11] shadow-sm hover:bg-[#10CE80] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Coins className="w-4 h-4" />
              Start Today&apos;s Task
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenProfile}
              className="inline-flex items-center gap-2 rounded-xl bg-[#18342A] border border-[#23483A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#204336] transition-all whitespace-nowrap shrink-0 min-h-[44px]"
            >
              {currentUser ? `${currentUser.name} · ${currentUser.totalCoins} Coins` : 'Sign In / Profile'}
            </button>
          </div>
        </div>
      </section>

      {/* Quick Navigation & Live Summary Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('reading')}
          className="group text-left rounded-2xl border border-slate-200 dark:border-[#14392B] bg-white dark:bg-[#0A221A] p-4 sm:p-5 hover:border-emerald-500/50 transition-colors min-h-[112px] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#38101E]/10 text-[#9E0B3B] dark:bg-[#38101E] dark:text-rose-400">
              <BookOpen className="w-5 h-5" />
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="mt-3">
            <p className="text-base font-bold text-slate-900 dark:text-white">Reading</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-num">
              {readings.length} Magazines &amp; Stories
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('achievements')}
          className="group text-left rounded-2xl border border-slate-200 dark:border-[#14392B] bg-white dark:bg-[#0A221A] p-4 sm:p-5 hover:border-emerald-500/50 transition-colors min-h-[112px] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:bg-[#0E3829] dark:text-[#10D982]">
              <Award className="w-5 h-5" />
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="mt-3">
            <p className="text-base font-bold text-slate-900 dark:text-white">Achievements</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-num">
              {achievements.length} Photos &amp; Videos
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('task')}
          className="group text-left rounded-2xl border border-slate-200 dark:border-[#14392B] bg-white dark:bg-[#0A221A] p-4 sm:p-5 hover:border-emerald-500/50 transition-colors min-h-[112px] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:bg-[#0E3829] dark:text-[#10D982]">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="mt-3">
            <p className="text-base font-bold text-slate-900 dark:text-white">Daily Task</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-num">
              {todayTaskCount}/10 Questions · 100 Coins
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenLeaderboard}
          className="group text-left rounded-2xl border border-slate-200 dark:border-[#14392B] bg-white dark:bg-[#0A221A] p-4 sm:p-5 hover:border-emerald-500/50 transition-colors min-h-[112px] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Trophy className="w-5 h-5" />
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="mt-3">
            <p className="text-base font-bold text-slate-900 dark:text-white">Today&apos;s #1</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {topWinner ? `${topWinner.name} · ${topWinner.coins} Coins` : 'View Coin Ranks'}
            </p>
          </div>
        </button>
      </section>

      {/* Two-Column Live Feed */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Reading Preview */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#14392B] bg-white dark:bg-[#0A221A] p-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-[#14392B]">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#38101E]/10 text-[#9E0B3B] dark:bg-[#38101E] dark:text-rose-400">
                <BookOpen className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Reading</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Magazine &amp; Stories</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('reading')}
              className="text-xs font-semibold text-emerald-700 dark:text-[#10D982] hover:underline min-h-[36px] px-2 font-num"
            >
              Open ({readings.length}) →
            </button>
          </div>

          {latestReadings.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <BookOpen className="w-8 h-8 mx-auto text-emerald-700/40 dark:text-[#10D982]/40" />
              <p className="text-sm text-slate-500 dark:text-slate-300">
                No magazines or stories yet
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#14392B] pt-2">
              {latestReadings.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigateTab('reading')}
                  className="w-full py-3.5 flex items-center gap-3.5 text-left hover:bg-slate-50 dark:hover:bg-[#0F2D23] rounded-xl px-2 transition-colors"
                >
                  <div className="h-12 w-12 rounded-xl bg-slate-100 dark:bg-[#061510] overflow-hidden shrink-0 flex items-center justify-center">
                    {item.coverUrl ? (
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <FileText className="w-5 h-5 text-emerald-700 dark:text-[#10D982]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {item.category === 'magazine' ? 'Magazine' : 'Stories'} · {item.author}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Achievements Preview */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#14392B] bg-white dark:bg-[#0A221A] p-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-[#14392B]">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:bg-[#0E3829] dark:text-[#10D982]">
                <Award className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Achievements
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Photos &amp; Videos</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('achievements')}
              className="text-xs font-semibold text-emerald-700 dark:text-[#10D982] hover:underline min-h-[36px] px-2 font-num"
            >
              See all ({achievements.length}) →
            </button>
          </div>

          {latestAchievements.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Award className="w-8 h-8 mx-auto text-emerald-700/40 dark:text-[#10D982]/40" />
              <p className="text-sm text-slate-500 dark:text-slate-300">
                Photos and videos uploaded by Admin will appear here live.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 pt-4">
              {latestAchievements.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigateTab('achievements')}
                  className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-[#14392B] bg-slate-100 dark:bg-[#061510]"
                >
                  {item.mediaType === 'photo' ? (
                    <img
                      src={item.mediaUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="h-full w-full flex flex-col items-center justify-center bg-[#061510] text-white p-2">
                      <Video className="w-6 h-6 text-[#10D982]" />
                      <span className="mt-1 text-[11px] truncate max-w-full">{item.title}</span>
                    </div>
                  )}
                  <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/65 p-1 text-white">
                    {item.mediaType === 'video' ? (
                      <Video className="w-3 h-3" />
                    ) : (
                      <ImageIcon className="w-3 h-3" />
                    )}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
