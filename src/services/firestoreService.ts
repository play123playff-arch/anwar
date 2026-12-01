import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  OperationType,
  auth,
  clampString,
  db,
  handleFirestoreError,
  sanitizeDocId,
} from '../firebase';
import type {
  AchievementItem,
  AdminTaskQuestion,
  DateTab,
  LeaderboardDocRecord,
  LeaderboardResponse,
  ReadingItem,
  UserAttemptRecord,
  UserProfile,
} from '../types';

// --- IST Date Helpers ---
export function getISTDateString(offsetDays = 0): string {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000;
  const d = new Date(istMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getISTWeekKey(dateStr = getISTDateString(0)): string {
  const [y, m, day] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, day));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getISTMonthKey(dateStr = getISTDateString(0)): string {
  return dateStr.slice(0, 7);
}

export function getLast4Dates(): DateTab[] {
  const result: DateTab[] = [];
  for (let i = 0; i < 4; i++) {
    const dateStr = getISTDateString(-i);
    const [y, m, d] = dateStr.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    const dayShort = utcDate.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    const monthShort = utcDate.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    result.push({
      date: dateStr,
      label: i === 0 ? 'Today' : `${dayShort}, ${monthShort} ${d}`,
      dayNum: String(d),
      dayShort: i === 0 ? 'Today' : dayShort,
      isToday: i === 0,
    });
  }
  return result;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function extractLocality(address: string): string {
  const clean = clampString(address, 200);
  if (!clean) return 'Community';
  const parts = clean
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const candidate = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return clampString(candidate || clean, 100) || 'Community';
}

// --- Media Upload Helper (uploads binary to Express /api/media/upload with Firebase ID Token) ---
export async function uploadMediaFile(file: File): Promise<{
  url: string;
  fileName: string;
  mediaType: 'photo' | 'video' | 'pdf';
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google first to upload files.');
  }
  const token = await user.getIdToken();
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch('/api/media/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: fd,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'File upload failed.');
  }
  return data;
}

// --- Admin Role Check ---
export async function checkIsAdmin(uid: string, email: string | null, emailVerified: boolean): Promise<boolean> {
  if (!emailVerified) return false;
  if (email === ADMIN_EMAIL) return true;
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// --- Real-time Listeners ---
export function subscribeReadings(
  onData: (items: ReadingItem[]) => void
): Unsubscribe {
  const path = 'readings';
  const q = query(collection(db, 'readings'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ReadingItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          category: data.category === 'stories' ? 'stories' : 'magazine',
          title: String(data.title || ''),
          author: String(data.author || ''),
          description: String(data.description || ''),
          contentText: String(data.contentText || ''),
          pdfUrl: data.pdfUrl ? String(data.pdfUrl) : null,
          pdfName: data.pdfName ? String(data.pdfName) : null,
          coverUrl: data.coverUrl ? String(data.coverUrl) : null,
          createdAt: toIsoString(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAchievements(
  onData: (items: AchievementItem[]) => void
): Unsubscribe {
  const path = 'achievements';
  const q = query(collection(db, 'achievements'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AchievementItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          mediaType: data.mediaType === 'video' ? 'video' : 'photo',
          mediaUrl: String(data.mediaUrl || ''),
          fileName: String(data.fileName || ''),
          title: String(data.title || ''),
          caption: String(data.caption || ''),
          createdAt: toIsoString(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeTasksForDate(
  dateStr: string,
  onData: (items: AdminTaskQuestion[]) => void
): Unsubscribe {
  const path = 'tasks';
  const q = query(collection(db, 'tasks'), where('date', '==', dateStr));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AdminTaskQuestion[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          const opts = Array.isArray(data.options) ? data.options : ['', '', '', ''];
          return {
            id: d.id,
            date: String(data.date || dateStr),
            slot: Number(data.slot || 1),
            question: String(data.question || ''),
            options: [
              String(opts[0] || ''),
              String(opts[1] || ''),
              String(opts[2] || ''),
              String(opts[3] || ''),
            ] as [string, string, string, string],
            correctIndex: Number(data.correctIndex ?? 0),
            coins: Number(data.coins ?? 10),
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => a.slot - b.slot);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeLeaderboard(
  onData: (docs: LeaderboardDocRecord[]) => void
): Unsubscribe {
  const path = 'leaderboard';
  return onSnapshot(
    collection(db, 'leaderboard'),
    (snapshot) => {
      const items: LeaderboardDocRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          userId: String(data.userId || d.id),
          name: String(data.name || ''),
          locality: String(data.locality || ''),
          photoUrl: String(data.photoUrl || ''),
          totalCoins: Number(data.totalCoins || 0),
          dailyCoins: Number(data.dailyCoins || 0),
          dailyDate: String(data.dailyDate || ''),
          weeklyCoins: Number(data.weeklyCoins || 0),
          weeklyKey: String(data.weeklyKey || ''),
          monthlyCoins: Number(data.monthlyCoins || 0),
          monthlyKey: String(data.monthlyKey || ''),
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function buildLeaderboardResponse(
  docs: LeaderboardDocRecord[],
  period: 'daily' | 'weekly' | 'monthly'
): LeaderboardResponse {
  const today = getISTDateString(0);
  const weekKey = getISTWeekKey(today);
  const monthKey = getISTMonthKey(today);

  let totalCoinsDistributed = 0;
  const entries = docs
    .map((docItem) => {
      let coins = 0;
      if (period === 'daily') {
        coins = docItem.dailyDate === today ? docItem.dailyCoins : 0;
      } else if (period === 'weekly') {
        coins = docItem.weeklyKey === weekKey ? docItem.weeklyCoins : 0;
      } else {
        coins = docItem.monthlyKey === monthKey ? docItem.monthlyCoins : 0;
      }
      totalCoinsDistributed += coins;
      return {
        userId: docItem.userId,
        name: docItem.name,
        address: docItem.locality,
        photoUrl: docItem.photoUrl ? docItem.photoUrl : null,
        coins,
        totalCoins: docItem.totalCoins,
      };
    })
    .filter((entry) => entry.coins > 0)
    .sort((a, b) => b.coins - a.coins || b.totalCoins - a.totalCoins || a.name.localeCompare(b.name))
    .map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));

  return {
    period,
    today,
    totalParticipants: entries.length,
    totalCoinsDistributed,
    entries,
    topWinner: entries[0] ?? null,
  };
}

// --- Authenticated User Profile & Attempts ---
export function subscribeUserProfileAndAttempts(
  uid: string,
  onProfile: (profile: UserProfile | null) => void,
  onAttempts: (attempts: Record<string, UserAttemptRecord>) => void
): Unsubscribe {
  const userPath = `users/${uid}`;
  const attemptsPath = `users/${uid}/attempts`;

  const unsubUser = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onProfile(null);
        return;
      }
      const data = snap.data();
      const today = getISTDateString(0);
      onProfile({
        id: snap.id,
        name: String(data.name || ''),
        address: String(data.address || ''),
        photoUrl: data.photoUrl ? String(data.photoUrl) : null,
        totalCoins: Number(data.totalCoins || 0),
        todayCoins: data.todayDate === today ? Number(data.todayCoins || 0) : 0,
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, userPath);
    }
  );

  const unsubAttempts = onSnapshot(
    collection(db, 'users', uid, 'attempts'),
    (snapshot) => {
      const map: Record<string, UserAttemptRecord> = {};
      for (const d of snapshot.docs) {
        const data = d.data();
        map[d.id] = {
          questionId: String(data.questionId || d.id),
          isCorrect: Boolean(data.isCorrect),
          coinsAwarded: Number(data.coinsAwarded || 0),
          selectedIndex: Number(data.selectedIndex ?? 0),
        };
      }
      onAttempts(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, attemptsPath);
    }
  );

  return () => {
    unsubUser();
    unsubAttempts();
  };
}

export async function saveUserProfile(params: {
  uid: string;
  email: string;
  name: string;
  address: string;
  photoUrl: string;
}): Promise<void> {
  const cleanUid = sanitizeDocId(params.uid);
  const cleanName = clampString(params.name, 100);
  const cleanAddress = clampString(params.address, 200);
  const cleanLocality = extractLocality(cleanAddress);
  const cleanEmail = clampString(params.email, 200);
  const cleanPhoto = clampString(params.photoUrl, 500);

  if (!cleanName || !cleanAddress) {
    throw new Error('Please enter both your Name and Address.');
  }

  const today = getISTDateString(0);
  const weekKey = getISTWeekKey(today);
  const monthKey = getISTMonthKey(today);

  const userRef = doc(db, 'users', cleanUid);
  const lbRef = doc(db, 'leaderboard', cleanUid);

  try {
    const existingSnap = await getDoc(userRef);
    const lbSnap = await getDoc(lbRef);
    const batch = writeBatch(db);

    if (existingSnap.exists()) {
      batch.update(userRef, {
        name: cleanName,
        address: cleanAddress,
        photoUrl: cleanPhoto,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userRef, {
        uid: cleanUid,
        name: cleanName,
        address: cleanAddress,
        email: cleanEmail,
        photoUrl: cleanPhoto,
        totalCoins: 0,
        todayCoins: 0,
        todayDate: today,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (lbSnap.exists()) {
      batch.update(lbRef, {
        name: cleanName,
        locality: cleanLocality,
        photoUrl: cleanPhoto,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(lbRef, {
        userId: cleanUid,
        name: cleanName,
        locality: cleanLocality,
        photoUrl: cleanPhoto,
        totalCoins: 0,
        dailyCoins: 0,
        dailyDate: today,
        weeklyCoins: 0,
        weeklyKey: weekKey,
        monthlyCoins: 0,
        monthlyKey: monthKey,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${cleanUid}`);
  }
}

export async function updateUserProfilePhoto(uid: string, photoUrl: string): Promise<void> {
  const cleanUid = sanitizeDocId(uid);
  const cleanPhoto = clampString(photoUrl, 500);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', cleanUid), {
      photoUrl: cleanPhoto,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', cleanUid), {
      photoUrl: cleanPhoto,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${cleanUid}`);
  }
}

// --- Submit Daily Quiz Attempt (Atomic Batch) ---
export async function submitQuizAttempt(params: {
  uid: string;
  question: AdminTaskQuestion;
  selectedIndex: number;
  existingAttempt?: UserAttemptRecord;
}): Promise<{
  isCorrect: boolean;
  correctIndex: number;
  coinsAwarded: number;
  alreadyCompleted: boolean;
  totalCoins: number;
  todayCoins: number;
}> {
  const { uid, question, selectedIndex, existingAttempt } = params;
  const isCorrect = selectedIndex === question.correctIndex;

  if (existingAttempt) {
    return {
      isCorrect,
      correctIndex: question.correctIndex,
      coinsAwarded: 0,
      alreadyCompleted: true,
      totalCoins: 0,
      todayCoins: 0,
    };
  }

  const coinsAwarded = isCorrect ? 10 : 0;
  const cleanUid = sanitizeDocId(uid);
  const cleanTaskId = sanitizeDocId(question.id);
  const today = getISTDateString(0);
  const weekKey = getISTWeekKey(today);
  const monthKey = getISTMonthKey(today);

  const attemptRef = doc(db, 'users', cleanUid, 'attempts', cleanTaskId);
  const userRef = doc(db, 'users', cleanUid);
  const lbRef = doc(db, 'leaderboard', cleanUid);

  try {
    const [existingAttemptSnap, userSnap, lbSnap] = await Promise.all([
      getDoc(attemptRef),
      getDoc(userRef),
      getDoc(lbRef),
    ]);

    if (existingAttemptSnap.exists()) {
      const userCoins = userSnap.exists() ? Number(userSnap.data().totalCoins || 0) : 0;
      const userToday =
        userSnap.exists() && userSnap.data().todayDate === today
          ? Number(userSnap.data().todayCoins || 0)
          : 0;
      return {
        isCorrect,
        correctIndex: question.correctIndex,
        coinsAwarded: 0,
        alreadyCompleted: true,
        totalCoins: userCoins,
        todayCoins: userToday,
      };
    }

    if (!userSnap.exists()) {
      throw new Error('Please save your Profile (Name & Address) first.');
    }

    const userData = userSnap.data();
    const prevTotal = Number(userData.totalCoins || 0);
    const prevToday = userData.todayDate === today ? Number(userData.todayCoins || 0) : 0;
    const nextTotal = prevTotal + coinsAwarded;
    const nextToday = prevToday + coinsAwarded;

    const lbData = lbSnap.exists() ? lbSnap.data() : null;
    const nextDaily =
      (lbData?.dailyDate === today ? Number(lbData.dailyCoins || 0) : 0) + coinsAwarded;
    const nextWeekly =
      (lbData?.weeklyKey === weekKey ? Number(lbData.weeklyCoins || 0) : 0) + coinsAwarded;
    const nextMonthly =
      (lbData?.monthlyKey === monthKey ? Number(lbData.monthlyCoins || 0) : 0) + coinsAwarded;

    const batch = writeBatch(db);
    batch.set(attemptRef, {
      userId: cleanUid,
      questionId: cleanTaskId,
      date: question.date,
      slot: question.slot,
      selectedIndex,
      isCorrect,
      coinsAwarded,
      createdAt: serverTimestamp(),
    });

    if (coinsAwarded > 0) {
      batch.update(userRef, {
        totalCoins: nextTotal,
        todayCoins: nextToday,
        todayDate: today,
        updatedAt: serverTimestamp(),
      });
      if (lbSnap.exists()) {
        batch.update(lbRef, {
          totalCoins: nextTotal,
          dailyCoins: nextDaily,
          dailyDate: today,
          weeklyCoins: nextWeekly,
          weeklyKey: weekKey,
          monthlyCoins: nextMonthly,
          monthlyKey: monthKey,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();

    return {
      isCorrect,
      correctIndex: question.correctIndex,
      coinsAwarded,
      alreadyCompleted: false,
      totalCoins: nextTotal,
      todayCoins: nextToday,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${cleanUid}/attempts/${cleanTaskId}`);
  }
}

// --- Admin CRUD Operations ---
export async function createReadingItem(params: {
  authorUid: string;
  category: 'magazine' | 'stories';
  title: string;
  author: string;
  description: string;
  contentText: string;
  pdfUrl: string;
  pdfName: string;
  coverUrl: string;
}): Promise<void> {
  const id = sanitizeDocId(`rd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `readings/${id}`;
  try {
    await setDoc(doc(db, 'readings', id), {
      category: params.category,
      title: clampString(params.title, 160),
      author: clampString(params.author || 'Al Anwar Editorial', 120),
      description: clampString(params.description, 500),
      contentText: clampString(params.contentText, 50000),
      pdfUrl: clampString(params.pdfUrl, 500),
      pdfName: clampString(params.pdfName, 200),
      coverUrl: clampString(params.coverUrl, 500),
      authorUid: sanitizeDocId(params.authorUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteReadingItem(id: string): Promise<void> {
  const cleanId = sanitizeDocId(id);
  const path = `readings/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'readings', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createAchievementItem(params: {
  authorUid: string;
  mediaType: 'photo' | 'video';
  mediaUrl: string;
  fileName: string;
  title: string;
  caption: string;
}): Promise<void> {
  const id = sanitizeDocId(`ach_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `achievements/${id}`;
  try {
    await setDoc(doc(db, 'achievements', id), {
      mediaType: params.mediaType,
      mediaUrl: clampString(params.mediaUrl, 500),
      fileName: clampString(params.fileName || 'achievement', 200),
      title: clampString(params.title || 'Student Achievement', 160),
      caption: clampString(params.caption, 500),
      authorUid: sanitizeDocId(params.authorUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAchievementItem(id: string): Promise<void> {
  const cleanId = sanitizeDocId(id);
  const path = `achievements/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'achievements', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveAdminTaskQuestion(params: {
  authorUid: string;
  date: string;
  slot: number;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
}): Promise<void> {
  const id = sanitizeDocId(`${params.date}_q${params.slot}`);
  const path = `tasks/${id}`;
  const ref = doc(db, 'tasks', id);
  const sanitizedOptions = params.options.map((opt) => clampString(opt, 200)) as [
    string,
    string,
    string,
    string,
  ];

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        date: params.date,
        slot: params.slot,
        question: clampString(params.question, 500),
        options: sanitizedOptions,
        correctIndex: params.correctIndex,
        coins: 10,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        date: params.date,
        slot: params.slot,
        question: clampString(params.question, 500),
        options: sanitizedOptions,
        correctIndex: params.correctIndex,
        coins: 10,
        authorUid: sanitizeDocId(params.authorUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getAdminTasksForDate(dateStr: string): Promise<AdminTaskQuestion[]> {
  const path = 'tasks';
  try {
    const q = query(collection(db, 'tasks'), where('date', '==', dateStr));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const opts = Array.isArray(data.options) ? data.options : ['', '', '', ''];
        return {
          id: d.id,
          date: String(data.date || dateStr),
          slot: Number(data.slot || 1),
          question: String(data.question || ''),
          options: [
            String(opts[0] || ''),
            String(opts[1] || ''),
            String(opts[2] || ''),
            String(opts[3] || ''),
          ] as [string, string, string, string],
          correctIndex: Number(data.correctIndex ?? 0),
          coins: Number(data.coins ?? 10),
          createdAt: toIsoString(data.createdAt),
        };
      })
      .sort((a, b) => a.slot - b.slot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteAdminTaskQuestion(id: string): Promise<void> {
  const cleanId = sanitizeDocId(id);
  const path = `tasks/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'tasks', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
