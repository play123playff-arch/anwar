/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Award,
  BookOpen,
  Coins,
  Home,
  ListChecks,
  Lock,
  Moon,
  Sun,
  Unlock,
  User,
  WifiOff,
} from 'lucide-react';
import { AchievementsView } from './components/AchievementsView';
import { AdminModal } from './components/AdminModal';
import { HomeView } from './components/HomeView';
import { LeaderboardModal } from './components/LeaderboardModal';
import { ProfileModal } from './components/ProfileModal';
import { ReadingView } from './components/ReadingView';
import { TaskView } from './components/TaskView';
import { auth } from './firebase';
import {
  buildLeaderboardResponse,
  checkIsAdmin,
  getISTDateString,
  getLast4Dates,
  subscribeAchievements,
  subscribeLeaderboard,
  subscribeReadings,
  subscribeTasksForDate,
  subscribeUserProfileAndAttempts,
} from './services/firestoreService';
import type {
  AchievementItem,
  ActiveOverlay,
  AdminTaskQuestion,
  LeaderboardDocRecord,
  MainTab,
  ReadingItem,
  UserAttemptRecord,
  UserProfile,
} from './types';

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [overlay, setOverlay] = useState<ActiveOverlay>('none');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Firebase Auth readiness
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(false);

  // Live Firestore content state
  const dates = useMemo(() => getLast4Dates(), []);
  const todayStr = useMemo(() => getISTDateString(0), []);
  const [selectedDate, setSelectedDate] = useState(() => getISTDateString(0));
  const [readings, setReadings] = useState<ReadingItem[]>([]);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [questions, setQuestions] = useState<AdminTaskQuestion[]>([]);
  const [todayTaskCount, setTodayTaskCount] = useState(0);
  const [leaderboardDocs, setLeaderboardDocs] = useState<LeaderboardDocRecord[]>([]);

  // Leaderboard modal state
  const [lbPeriod, setLbPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  // Authenticated user profile & attempts synced from Firestore
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [attemptsByQuestionId, setAttemptsByQuestionId] = useState<
    Record<string, UserAttemptRecord>
  >({});

  // Apply Tailwind v4 dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Network connectivity listener
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setIsAdmin(false);
        setCurrentUser(null);
        setAttemptsByQuestionId({});
        setAdminChecking(false);
        return;
      }
      setAdminChecking(true);
      try {
        const adminOk = await checkIsAdmin(
          user.uid,
          user.email,
          user.emailVerified
        );
        setIsAdmin(adminOk);
      } catch {
        setIsAdmin(false);
      } finally {
        setAdminChecking(false);
      }
    });
    return () => unsub();
  }, []);

  // Real-time Firestore public streams (readings, achievements, leaderboard)
  useEffect(() => {
    if (!authReady) return;
    const unsubReadings = subscribeReadings(setReadings);
    const unsubAchievements = subscribeAchievements(setAchievements);
    const unsubLeaderboard = subscribeLeaderboard(setLeaderboardDocs);
    return () => {
      unsubReadings();
      unsubAchievements();
      unsubLeaderboard();
    };
  }, [authReady]);

  // Real-time Firestore tasks for selected date & today's count
  useEffect(() => {
    if (!authReady || !selectedDate) return;
    const unsubSelected = subscribeTasksForDate(selectedDate, (list) => {
      setQuestions(list);
      if (selectedDate === todayStr) {
        setTodayTaskCount(list.length);
      }
    });
    return () => unsubSelected();
  }, [authReady, selectedDate, todayStr]);

  useEffect(() => {
    if (!authReady || selectedDate === todayStr) return;
    const unsubToday = subscribeTasksForDate(todayStr, (list) => {
      setTodayTaskCount(list.length);
    });
    return () => unsubToday();
  }, [authReady, selectedDate, todayStr]);

  // Real-time Firestore user profile & attempts (only when authenticated)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const unsub = subscribeUserProfileAndAttempts(
      firebaseUser.uid,
      setCurrentUser,
      setAttemptsByQuestionId
    );
    return () => unsub();
  }, [authReady, firebaseUser]);

  const dailyLeaderboard = useMemo(
    () => buildLeaderboardResponse(leaderboardDocs, 'daily'),
    [leaderboardDocs]
  );
  const topWinner = dailyLeaderboard.topWinner;

  const lbData = useMemo(
    () =>
      lbPeriod === 'daily'
        ? dailyLeaderboard
        : buildLeaderboardResponse(leaderboardDocs, lbPeriod),
    [leaderboardDocs, lbPeriod, dailyLeaderboard]
  );

  const navItems: { id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'reading', label: 'Reading', icon: BookOpen },
    { id: 'achievements', label: 'Achievements', icon: Award },
    { id: 'task', label: 'Task', icon: ListChecks },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#050E0B] dark:text-slate-100 transition-colors">
      {/* Sticky Top App Bar (56px height) */}
      <header className="sticky top-0 z-30 h-14 bg-[#0A291F] dark:bg-[#071510] border-b border-emerald-900/20 dark:border-[#123326] shadow-sm">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-3">
          {/* Left: Uploaded Al Anwar Logo + Bold White "AL ANWAR" */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <span className="h-9 w-9 rounded-xl bg-white p-0.5 shadow-xs overflow-hidden shrink-0 flex items-center justify-center">
              <img
                src="/assets/aistudio/Untitled_Design_a07dd145.png"
                alt="AL ANWAR Logo"
                className="h-full w-full object-contain"
              />
            </span>
            <span className="text-lg sm:text-xl font-bold text-white tracking-tight">
              AL ANWAR
            </span>
          </button>

          {/* Desktop Inline Tabs (md+) */}
          <nav className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`text-sm font-semibold transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                    active
                      ? 'text-[#10D982] border-[#10D982]'
                      : 'text-slate-200 border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: 4 Compact Action Controls (Coin/Leaderboard, Profile, Dark/Light Switch, Admin Lock Icon) */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* 1. Coin / Leaderboard Icon */}
            <button
              type="button"
              onClick={() => setOverlay('leaderboard')}
              className="min-h-[40px] px-3 rounded-xl bg-[#102920] hover:bg-[#16382B] border border-[#193F31] text-white flex items-center gap-1.5 transition-colors"
              aria-label="Open Coin Leaderboard"
              title="Coin Leaderboard"
            >
              <Coins className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-xs font-bold font-num">
                {currentUser ? currentUser.totalCoins : topWinner ? topWinner.coins : 0}
              </span>
            </button>

            {/* 2. Profile Icon */}
            <button
              type="button"
              onClick={() => setOverlay('profile')}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#102920] hover:bg-[#16382B] border border-[#193F31] text-white flex items-center justify-center overflow-hidden transition-colors"
              aria-label="Open Profile"
              title="Profile"
            >
              {currentUser?.photoUrl || firebaseUser?.photoURL ? (
                <img
                  src={currentUser?.photoUrl || firebaseUser?.photoURL || ''}
                  alt={currentUser?.name || firebaseUser?.displayName || 'Profile'}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-full object-cover border border-emerald-400/50"
                />
              ) : (
                <User className="w-4 h-4" />
              )}
            </button>

            {/* 3. Dark / Light Mode Toggle Switch (Sun / Moon Pill Switch) */}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="h-10 px-1 rounded-full bg-[#0C221A] border border-[#193F31] flex items-center gap-1 transition-colors"
              aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              <span
                className={`h-7 w-7 rounded-full flex items-center justify-center transition-colors ${
                  !darkMode ? 'bg-[#10E088] text-[#051B12]' : 'text-slate-400'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
              </span>
              <span
                className={`h-7 w-7 rounded-full flex items-center justify-center transition-colors ${
                  darkMode ? 'bg-[#10E088] text-[#051B12]' : 'text-slate-400'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
              </span>
            </button>

            {/* 4. Admin Lock Icon Only (No "Admin" Text) */}
            <button
              type="button"
              onClick={() => setOverlay('admin')}
              className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition-colors ${
                isAdmin
                  ? 'bg-[#0EB872]/25 border-[#10D982]/50 text-[#10D982]'
                  : 'bg-[#102920] border-[#193F31] text-white hover:bg-[#16382B]'
              }`}
              aria-label="Admin Access"
              title="Admin Access"
            >
              {isAdmin ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-10">
        {activeTab === 'home' && (
          <HomeView
            readings={readings}
            achievements={achievements}
            topWinner={topWinner}
            todayTaskCount={todayTaskCount}
            currentUser={currentUser}
            onNavigateTab={setActiveTab}
            onOpenLeaderboard={() => setOverlay('leaderboard')}
            onOpenProfile={() => setOverlay('profile')}
          />
        )}

        {activeTab === 'reading' && <ReadingView readings={readings} />}

        {activeTab === 'achievements' && <AchievementsView achievements={achievements} />}

        {activeTab === 'task' && (
          <TaskView
            dates={dates}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            questions={questions}
            currentUser={currentUser}
            firebaseUid={firebaseUser?.uid ?? null}
            attemptsByQuestionId={attemptsByQuestionId}
            onRequireSignIn={() => setOverlay('profile')}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Home, Reading, Achievements, Task) */}
      <nav
        aria-label="Main navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#071510]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#123326] pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-emerald-700 dark:text-[#10D982]'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Offline Status Toast */}
      {!isOnline && (
        <div className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Offline Mode — Saved items remain readable</span>
        </div>
      )}

      {/* Modals */}
      <LeaderboardModal
        isOpen={overlay === 'leaderboard'}
        onClose={() => setOverlay('none')}
        period={lbPeriod}
        onChangePeriod={setLbPeriod}
        data={lbData}
        loading={!authReady}
        currentUserId={currentUser?.id}
      />

      <ProfileModal
        isOpen={overlay === 'profile'}
        onClose={() => setOverlay('none')}
        firebaseUser={firebaseUser}
        currentUser={currentUser}
        topWinner={topWinner}
      />

      <AdminModal
        isOpen={overlay === 'admin'}
        onClose={() => setOverlay('none')}
        firebaseUser={firebaseUser}
        isAdmin={isAdmin}
        adminChecking={adminChecking}
        dates={dates}
        readings={readings}
        achievements={achievements}
      />
    </div>
  );
}
