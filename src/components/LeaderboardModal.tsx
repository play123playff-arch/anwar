import React from 'react';
import { Coins, Crown, Medal, Trophy, Users, X } from 'lucide-react';
import type { LeaderboardEntry, LeaderboardResponse } from '../types';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  period: 'daily' | 'weekly' | 'monthly';
  onChangePeriod: (period: 'daily' | 'weekly' | 'monthly') => void;
  data: LeaderboardResponse | null;
  loading: boolean;
  currentUserId?: string;
}

const AvatarBadge: React.FC<{ entry: LeaderboardEntry; size?: 'sm' | 'md' | 'lg' }> = ({
  entry,
  size = 'md',
}) => {
  const sizeClass =
    size === 'lg' ? 'h-16 w-16 text-xl' : size === 'sm' ? 'h-10 w-10 text-sm' : 'h-12 w-12 text-base';
  const initials = entry.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 border-2 border-white dark:border-slate-700 shadow-sm flex items-center justify-center font-bold text-slate-700 dark:text-slate-200 shrink-0`}
    >
      {entry.photoUrl ? (
        <img
          src={entry.photoUrl}
          alt={entry.name}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initials || 'A'}</span>
      )}
    </div>
  );
};

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  onClose,
  period,
  onChangePeriod,
  data,
  loading,
  currentUserId,
}) => {
  if (!isOpen) return null;

  const entries = data?.entries ?? [];
  const first = entries[0] ?? null;
  const second = entries[1] ?? null;
  const third = entries[2] ?? null;
  const rest = entries.slice(3);

  const periodLabel =
    period === 'daily' ? "Today's Leaders" : period === 'weekly' ? 'This Week' : 'This Month';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4">
      <div className="w-full max-w-xl max-h-[90vh] rounded-3xl bg-white dark:bg-[#0A221A] border border-slate-200 dark:border-[#14392B] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-[#14392B]">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Trophy className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Coin Leaderboard
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{periodLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#102920]"
            aria-label="Close leaderboard"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Daily / Weekly / Monthly Switcher */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#061510] border border-slate-200 dark:border-[#14392B]">
            {(
              [
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangePeriod(tab.id)}
                className={`py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all min-h-[40px] ${
                  period === tab.id
                    ? 'bg-white dark:bg-[#0EB872] text-emerald-700 dark:text-[#041A11] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Period Summary Stats */}
          <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 px-1">
            <span className="inline-flex items-center gap-1.5 font-num">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              {data?.totalParticipants ?? 0} Participants
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400 font-num">
              <Coins className="w-3.5 h-3.5" />
              {data?.totalCoinsDistributed ?? 0} Total Coins
            </span>
          </div>
        </div>

        {/* Scrollable Ranks */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading leaderboard...
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-12 px-4 text-center">
              <Coins className="w-9 h-9 mx-auto text-amber-500 mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No coins earned in this period yet.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Complete today&apos;s Task questions to take Rank #1!
              </p>
            </div>
          ) : (
            <>
              {/* Podium: 2nd Left | 1st Center | 3rd Right */}
              <div className="grid grid-cols-3 items-end gap-2 sm:gap-3 pt-4">
                {/* 2nd Place (Left) */}
                <div className="flex flex-col items-center text-center">
                  {second ? (
                    <>
                      <div className="relative">
                        <AvatarBadge entry={second} size="md" />
                        <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-slate-400 text-white text-[11px] font-bold flex items-center justify-center font-num">
                          2
                        </span>
                      </div>
                      <p className="mt-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate max-w-full">
                        {second.name}
                      </p>
                      <p className="text-xs font-bold text-amber-600 dark:text-amber-400 font-num">
                        {second.coins} Coins
                      </p>
                      <div className="mt-2 w-full h-16 rounded-t-2xl bg-slate-100 dark:bg-slate-800 border border-b-0 border-slate-200 dark:border-slate-700 flex items-center justify-center">
                        <Medal className="w-5 h-5 text-slate-400" />
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-16 rounded-t-2xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-[11px] text-slate-400">
                      2nd
                    </div>
                  )}
                </div>

                {/* 1st Place (Center) */}
                <div className="flex flex-col items-center text-center">
                  {first && (
                    <>
                      <Crown className="w-6 h-6 text-amber-500 mb-1" />
                      <div className="relative">
                        <AvatarBadge entry={first} size="lg" />
                        <span className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-amber-500 text-white text-xs font-extrabold flex items-center justify-center font-num shadow">
                          1
                        </span>
                      </div>
                      <p className="mt-2 text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate max-w-full">
                        {first.name}
                      </p>
                      <p className="text-xs sm:text-sm font-extrabold text-amber-600 dark:text-amber-400 font-num">
                        {first.coins} Coins
                      </p>
                      <div className="mt-2 w-full h-24 rounded-t-2xl bg-gradient-to-b from-amber-500/20 to-amber-500/5 border border-b-0 border-amber-500/40 flex flex-col items-center justify-center">
                        <Trophy className="w-6 h-6 text-amber-500" />
                        <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 mt-1">
                          1st Rank
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* 3rd Place (Right) */}
                <div className="flex flex-col items-center text-center">
                  {third ? (
                    <>
                      <div className="relative">
                        <AvatarBadge entry={third} size="md" />
                        <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-amber-700 text-white text-[11px] font-bold flex items-center justify-center font-num">
                          3
                        </span>
                      </div>
                      <p className="mt-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate max-w-full">
                        {third.name}
                      </p>
                      <p className="text-xs font-bold text-amber-600 dark:text-amber-400 font-num">
                        {third.coins} Coins
                      </p>
                      <div className="mt-2 w-full h-12 rounded-t-2xl bg-orange-500/10 border border-b-0 border-orange-500/25 flex items-center justify-center">
                        <Medal className="w-5 h-5 text-amber-700 dark:text-amber-500" />
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-12 rounded-t-2xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-[11px] text-slate-400">
                      3rd
                    </div>
                  )}
                </div>
              </div>

              {/* Rank 4, 5, 6... Rows Below */}
              {rest.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#14392B] divide-y divide-slate-100 dark:divide-[#14392B] overflow-hidden">
                  {rest.map((entry) => {
                    const isSelf = entry.userId === currentUserId;
                    return (
                      <div
                        key={entry.userId}
                        className={`px-4 py-3 flex items-center justify-between gap-3 ${
                          isSelf
                            ? 'bg-emerald-500/10 dark:bg-[#103829]'
                            : 'bg-white dark:bg-[#0A221A]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 text-xs font-bold text-slate-500 dark:text-slate-400 font-num shrink-0">
                            #{entry.rank}
                          </span>
                          <AvatarBadge entry={entry} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {entry.name} {isSelf ? '(You)' : ''}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {entry.address}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-bold text-amber-600 dark:text-amber-400 font-num shrink-0">
                          {entry.coins} Coins
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
