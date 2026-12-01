export type MainTab = 'home' | 'reading' | 'achievements' | 'task';

export type ActiveOverlay = 'none' | 'leaderboard' | 'profile' | 'admin';

export interface DateTab {
  date: string;
  label: string;
  dayNum: string;
  dayShort: string;
  isToday: boolean;
}

export interface ReadingItem {
  id: string;
  category: 'magazine' | 'stories';
  title: string;
  author: string;
  description: string;
  contentText: string;
  pdfUrl: string | null;
  pdfName: string | null;
  coverUrl: string | null;
  createdAt: string;
}

export interface AchievementItem {
  id: string;
  mediaType: 'photo' | 'video';
  mediaUrl: string;
  fileName: string;
  title: string;
  caption: string;
  createdAt: string;
}

export interface PublicTaskQuestion {
  id: string;
  date: string;
  slot: number;
  question: string;
  options: [string, string, string, string];
  coins: number;
}

export interface AdminTaskQuestion extends PublicTaskQuestion {
  correctIndex: number;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  address: string;
  photoUrl: string | null;
  totalCoins: number;
  todayCoins: number;
}

export interface UserAttemptRecord {
  questionId: string;
  isCorrect: boolean;
  coinsAwarded: number;
  selectedIndex: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  address: string;
  photoUrl: string | null;
  coins: number;
  totalCoins: number;
}

export interface LeaderboardResponse {
  period: 'daily' | 'weekly' | 'monthly';
  today: string;
  totalParticipants: number;
  totalCoinsDistributed: number;
  entries: LeaderboardEntry[];
  topWinner: LeaderboardEntry | null;
}

export interface LeaderboardDocRecord {
  userId: string;
  name: string;
  locality: string;
  photoUrl: string;
  totalCoins: number;
  dailyCoins: number;
  dailyDate: string;
  weeklyCoins: number;
  weeklyKey: string;
  monthlyCoins: number;
  monthlyKey: string;
}
