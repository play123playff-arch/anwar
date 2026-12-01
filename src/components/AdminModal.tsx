import React, { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Cloud,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  ListChecks,
  Lock,
  LogOut,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  auth,
  connectGoogleDrive,
  getDriveAccessToken,
  googleProvider,
} from '../firebase';
import {
  listAppDriveFiles,
  parseGoogleDriveLink,
  uploadFileToDrive,
  type DriveUploadedFile,
} from '../services/driveService';
import {
  createAchievementItem,
  createReadingItem,
  deleteAchievementItem,
  deleteAdminTaskQuestion,
  deleteReadingItem,
  getAdminTasksForDate,
  saveAdminTaskQuestion,
  uploadMediaFile,
} from '../services/firestoreService';
import type {
  AchievementItem,
  AdminTaskQuestion,
  DateTab,
  ReadingItem,
} from '../types';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  firebaseUser: FirebaseUser | null;
  isAdmin: boolean;
  adminChecking: boolean;
  dates: DateTab[];
  readings: ReadingItem[];
  achievements: AchievementItem[];
}

const GoogleBadgeIcon: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

export const AdminModal: React.FC<AdminModalProps> = ({
  isOpen,
  onClose,
  firebaseUser,
  isAdmin,
  adminChecking,
  dates,
  readings,
  achievements,
}) => {
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [adminTab, setAdminTab] = useState<'reading' | 'achievements' | 'tasks'>('reading');

  // Google Drive state (in-memory token only)
  const [driveToken, setDriveToken] = useState<string | null>(() => getDriveAccessToken());
  const [driveConnecting, setDriveConnecting] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveUploadedFile[]>([]);
  const [showDrivePicker, setShowDrivePicker] = useState(false);
  const [loadingDriveFiles, setLoadingDriveFiles] = useState(false);

  // Reading form
  const [readingCategory, setReadingCategory] = useState<'magazine' | 'stories'>('magazine');
  const [readingTitle, setReadingTitle] = useState('');
  const [readingAuthor, setReadingAuthor] = useState('');
  const [readingDesc, setReadingDesc] = useState('');
  const [readingText, setReadingText] = useState('');
  const [readingPdf, setReadingPdf] = useState<File | null>(null);
  const [readingDriveLink, setReadingDriveLink] = useState('');
  const [readingDriveName, setReadingDriveName] = useState('');
  const [readingCover, setReadingCover] = useState<File | null>(null);
  const [readingCoverPreview, setReadingCoverPreview] = useState<string | null>(null);
  const [readingCoverLink, setReadingCoverLink] = useState('');

  // Achievement form
  const [achTitle, setAchTitle] = useState('');
  const [achCaption, setAchCaption] = useState('');
  const [achMedia, setAchMedia] = useState<File | null>(null);

  // Task form
  const [taskDate, setTaskDate] = useState(dates[0]?.date || '');
  const [taskSlot, setTaskSlot] = useState(1);
  const [taskQuestion, setTaskQuestion] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIndex, setCorrectIndex] = useState(0);
  const [adminTasks, setAdminTasks] = useState<AdminTaskQuestion[]>([]);

  const [actionBusy, setActionBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDriveToken(getDriveAccessToken());
  }, [isOpen, firebaseUser]);

  useEffect(() => {
    if (!isOpen) return;
    if (!taskDate && dates[0]?.date) {
      setTaskDate(dates[0].date);
    }
  }, [isOpen, dates, taskDate]);

  useEffect(() => {
    if (!isOpen || !isAdmin || !taskDate) return;
    let cancelled = false;
    const loadTasks = async () => {
      try {
        const list = await getAdminTasksForDate(taskDate);
        if (!cancelled) setAdminTasks(list);
      } catch {
        // handled by ErrorBoundary/UI
      }
    };
    void loadTasks();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isAdmin, taskDate]);

  if (!isOpen) return null;

  const handleGoogleAdminSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleConnectDrive = async () => {
    setActionMsg(null);
    setDriveConnecting(true);
    try {
      const { accessToken } = await connectGoogleDrive();
      setDriveToken(accessToken);
      setActionMsg({
        type: 'ok',
        text: 'Google Drive connected! Magazine files & thumbnails will upload straight to Drive without using app storage.',
      });
    } catch (err) {
      setActionMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not connect Google Drive.',
      });
    } finally {
      setDriveConnecting(false);
    }
  };

  const handleOpenDrivePicker = async () => {
    const token = driveToken || getDriveAccessToken();
    if (!token) {
      await handleConnectDrive();
      return;
    }
    setLoadingDriveFiles(true);
    setShowDrivePicker((v) => !v);
    try {
      const files = await listAppDriveFiles(token);
      setDriveFiles(files);
    } catch (err) {
      setActionMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not load Google Drive files.',
      });
      setShowDrivePicker(false);
    } finally {
      setLoadingDriveFiles(false);
    }
  };

  const handleSelectDriveFile = (file: DriveUploadedFile) => {
    setReadingDriveLink(file.downloadUrl);
    setReadingDriveName(file.name);
    setReadingPdf(null);
    if (!readingTitle) {
      setReadingTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
    if (!readingCover && !readingCoverLink) {
      setReadingCoverLink(file.thumbnailUrl);
    }
    setShowDrivePicker(false);
    setActionMsg({ type: 'ok', text: `Linked Drive file: ${file.name}` });
  };

  const handleSelectCoverFile = (file: File | null) => {
    setReadingCover(file);
    if (!file) {
      setReadingCoverPreview(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setReadingCoverPreview(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.readAsDataURL(file);
  };

  const handleDriveLinkChange = (val: string) => {
    setReadingDriveLink(val);
    if (val.trim()) {
      const parsed = parseGoogleDriveLink(val);
      if (parsed.fileId && !readingCover && !readingCoverLink.trim()) {
        setReadingCoverLink(parsed.thumbnailUrl);
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setDriveToken(null);
    setActionMsg(null);
  };

  const handleUploadReading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isAdmin) return;
    setActionBusy(true);
    setActionMsg(null);

    try {
      let pdfUrl = '';
      let pdfName = '';
      let coverUrl = '';

      const activeDriveToken = driveToken || getDriveAccessToken();

      // Upload PDF or Cover file straight to Google Drive (zero server/app storage impact)
      if ((readingPdf || readingCover) && !activeDriveToken) {
        setActionMsg({
          type: 'err',
          text: 'Please click "Connect Google Drive" above first so your files upload straight to Google Drive without using app storage.',
        });
        setActionBusy(false);
        return;
      }

      if (readingPdf && activeDriveToken) {
        const uploadedPdf = await uploadFileToDrive(readingPdf, activeDriveToken);
        pdfUrl = uploadedPdf.downloadUrl;
        pdfName = uploadedPdf.name;
        if (!readingCover && !readingCoverLink.trim()) {
          coverUrl = uploadedPdf.thumbnailUrl;
        }
      } else if (readingDriveLink.trim()) {
        const parsed = parseGoogleDriveLink(readingDriveLink);
        pdfUrl = parsed.downloadUrl;
        pdfName = readingDriveName.trim() || `${readingTitle.trim() || 'Magazine'}.pdf`;
        if (!readingCover && !readingCoverLink.trim() && parsed.thumbnailUrl) {
          coverUrl = parsed.thumbnailUrl;
        }
      }

      if (readingCover && activeDriveToken) {
        const uploadedCover = await uploadFileToDrive(readingCover, activeDriveToken);
        coverUrl = uploadedCover.thumbnailUrl;
      } else if (readingCoverLink.trim()) {
        const parsedCover = parseGoogleDriveLink(readingCoverLink);
        coverUrl = parsedCover.fileId ? parsedCover.thumbnailUrl : readingCoverLink.trim();
      }

      await createReadingItem({
        authorUid: firebaseUser.uid,
        category: readingCategory,
        title: readingTitle.trim(),
        author: readingAuthor.trim(),
        description: readingDesc.trim(),
        contentText: readingText.trim(),
        pdfUrl,
        pdfName,
        coverUrl,
      });

      setReadingTitle('');
      setReadingAuthor('');
      setReadingDesc('');
      setReadingText('');
      setReadingPdf(null);
      setReadingDriveLink('');
      setReadingDriveName('');
      setReadingCover(null);
      setReadingCoverPreview(null);
      setReadingCoverLink('');
      setActionMsg({
        type: 'ok',
        text: 'Published live! Magazine & thumbnail are linked via Google Drive with zero app storage used.',
      });
    } catch (err) {
      setActionMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteReading = async (item: ReadingItem) => {
    if (!isAdmin) return;
    if (!window.confirm(`Remove "${item.title}" from the Reading Library?`)) return;
    try {
      await deleteReadingItem(item.id);
    } catch (err) {
      setActionMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not delete item.',
      });
    }
  };

  const handleUploadAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isAdmin || !achMedia) {
      setActionMsg({ type: 'err', text: 'Please select a photo or video file.' });
      return;
    }
    setActionBusy(true);
    setActionMsg(null);
    try {
      const uploaded = await uploadMediaFile(achMedia);
      await createAchievementItem({
        authorUid: firebaseUser.uid,
        mediaType: uploaded.mediaType === 'video' ? 'video' : 'photo',
        mediaUrl: uploaded.url,
        fileName: uploaded.fileName,
        title: achTitle.trim() || 'Student Achievement',
        caption: achCaption.trim(),
      });

      setAchTitle('');
      setAchCaption('');
      setAchMedia(null);
      setActionMsg({ type: 'ok', text: 'Published live to Student Achievements!' });
    } catch (err) {
      setActionMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteAchievement = async (item: AchievementItem) => {
    if (!isAdmin) return;
    if (!window.confirm(`Delete achievement "${item.title}"?`)) return;
    try {
      await deleteAchievementItem(item.id);
    } catch (err) {
      setActionMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not delete achievement.',
      });
    }
  };

  const handleSaveTaskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isAdmin) return;
    setActionBusy(true);
    setActionMsg(null);
    try {
      const savedSlot = taskSlot;
      await saveAdminTaskQuestion({
        authorUid: firebaseUser.uid,
        date: taskDate,
        slot: savedSlot,
        question: taskQuestion.trim(),
        options: [optA.trim(), optB.trim(), optC.trim(), optD.trim()],
        correctIndex,
      });

      setTaskQuestion('');
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      setCorrectIndex(0);
      if (savedSlot < 10) setTaskSlot((s) => s + 1);
      setActionMsg({ type: 'ok', text: `Question ${savedSlot} saved live for ${taskDate}!` });

      const updatedList = await getAdminTasksForDate(taskDate);
      setAdminTasks(updatedList);
    } catch (err) {
      setActionMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save question.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleEditExistingTask = (q: AdminTaskQuestion) => {
    setTaskSlot(q.slot);
    setTaskQuestion(q.question);
    setOptA(q.options[0]);
    setOptB(q.options[1]);
    setOptC(q.options[2]);
    setOptD(q.options[3]);
    setCorrectIndex(q.correctIndex);
  };

  const handleDeleteTask = async (q: AdminTaskQuestion) => {
    if (!isAdmin) return;
    if (!window.confirm(`Delete Question ${q.slot} for ${q.date}?`)) return;
    try {
      await deleteAdminTaskQuestion(q.id);
      const updatedList = await getAdminTasksForDate(taskDate);
      setAdminTasks(updatedList);
    } catch (err) {
      setActionMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not delete task.',
      });
    }
  };

  const liveThumbPreview = readingCoverPreview || readingCoverLink.trim() || null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] rounded-3xl bg-white dark:bg-[#0A221A] border border-slate-200 dark:border-[#14392B] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-[#14392B]">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-emerald-500/10 dark:bg-[#0E3829] text-emerald-700 dark:text-[#10D982] flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </span>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {isAdmin ? 'Admin Studio' : 'Admin Access'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {firebaseUser && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#1A4736] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#102920] min-h-[38px]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#102920]"
              aria-label="Close admin panel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {adminChecking ? (
            <div className="py-10 text-center text-sm text-slate-500">Verifying admin status...</div>
          ) : !isAdmin ? (
            <div className="max-w-sm mx-auto space-y-4 py-6 text-center">
              <div className="h-14 w-14 mx-auto rounded-2xl bg-emerald-500/15 text-[#10D982] flex items-center justify-center">
                <Lock className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Sign in as Admin
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {firebaseUser
                    ? `Signed in as ${firebaseUser.email || 'user'}. Admin tools require the authorized administrator Google account.`
                    : 'Authenticate with your authorized administrator Google account to publish Magazines, Stories, Achievements, and Daily Tasks live.'}
                </p>
              </div>

              {authError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{authError}</p>
              )}

              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleAdminSignIn}
                className="w-full rounded-xl bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 py-3 text-sm font-semibold disabled:opacity-60 min-h-[48px] inline-flex items-center justify-center gap-2.5 shadow-xs"
              >
                <GoogleBadgeIcon />
                {authBusy ? 'Signing In...' : firebaseUser ? 'Switch Google Account' : 'Sign in with Google'}
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Admin Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#061510] border border-slate-200 dark:border-[#14392B]">
                <button
                  type="button"
                  onClick={() => {
                    setAdminTab('reading');
                    setActionMsg(null);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[40px] ${
                    adminTab === 'reading'
                      ? 'bg-white dark:bg-[#0EB872] text-emerald-700 dark:text-[#041A11] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Reading
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdminTab('achievements');
                    setActionMsg(null);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[40px] ${
                    adminTab === 'achievements'
                      ? 'bg-white dark:bg-[#0EB872] text-emerald-700 dark:text-[#041A11] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  Achievements
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdminTab('tasks');
                    setActionMsg(null);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[40px] ${
                    adminTab === 'tasks'
                      ? 'bg-white dark:bg-[#0EB872] text-emerald-700 dark:text-[#041A11] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  Tasks
                </button>
              </div>

              {actionMsg && (
                <div
                  className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                    actionMsg.type === 'ok'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#10D982]'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {actionMsg.text}
                </div>
              )}

              {/* READING UPLOADER WITH GOOGLE DRIVE */}
              {adminTab === 'reading' && (
                <div className="space-y-5">
                  {/* Google Drive Connection Bar */}
                  <div className="rounded-2xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="h-9 w-9 rounded-xl bg-emerald-500/15 text-[#10D982] flex items-center justify-center shrink-0">
                        <Cloud className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {driveToken ? 'Google Drive Connected' : 'Connect Google Drive'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {driveToken
                            ? 'Files & thumbnails upload directly to Drive (0 app storage used).'
                            : 'Store magazine PDFs & thumbnails in Drive without using app storage.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {driveToken ? (
                        <button
                          type="button"
                          onClick={handleOpenDrivePicker}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#194534] bg-[#0A221A] px-3 py-2 text-xs font-semibold text-[#10D982] hover:bg-[#0E3125] min-h-[38px]"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          My Drive Files
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={driveConnecting}
                          onClick={handleConnectDrive}
                          className="inline-flex items-center gap-2 rounded-xl bg-white text-slate-800 border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 min-h-[38px] shadow-xs"
                        >
                          <GoogleBadgeIcon />
                          {driveConnecting ? 'Connecting...' : 'Connect Google Drive'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Drive File Picker List */}
                  {showDrivePicker && (
                    <div className="rounded-2xl border border-[#194534] bg-[#061510] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-slate-200">
                          Select Magazine File from Google Drive
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowDrivePicker(false)}
                          className="text-xs text-slate-400 hover:text-white"
                        >
                          Close
                        </button>
                      </div>
                      {loadingDriveFiles ? (
                        <p className="text-xs text-slate-400 py-3">Loading Drive files...</p>
                      ) : driveFiles.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3">
                          No files uploaded by this app yet. Choose a PDF below to upload to Drive.
                        </p>
                      ) : (
                        <div className="max-h-40 overflow-y-auto divide-y divide-[#14392B]">
                          {driveFiles.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => handleSelectDriveFile(f)}
                              className="w-full py-2 px-2 text-left text-xs text-slate-200 hover:bg-[#0E3125] rounded-lg flex items-center justify-between gap-2"
                            >
                              <span className="truncate">{f.name}</span>
                              <span className="text-[10px] text-[#10D982] shrink-0">Use Link</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleUploadReading} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setReadingCategory('magazine')}
                        className={`py-2.5 rounded-xl border text-xs font-bold ${
                          readingCategory === 'magazine'
                            ? 'bg-[#0EB872] border-[#0EB872] text-[#041A11]'
                            : 'border-slate-200 dark:border-[#194534] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        Magazine
                      </button>
                      <button
                        type="button"
                        onClick={() => setReadingCategory('stories')}
                        className={`py-2.5 rounded-xl border text-xs font-bold ${
                          readingCategory === 'stories'
                            ? 'bg-[#0EB872] border-[#0EB872] text-[#041A11]'
                            : 'border-slate-200 dark:border-[#194534] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        Stories
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        maxLength={160}
                        value={readingTitle}
                        onChange={(e) => setReadingTitle(e.target.value)}
                        placeholder="Title (e.g. Al Anwar Monthly Issue 4)"
                        className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        maxLength={120}
                        value={readingAuthor}
                        onChange={(e) => setReadingAuthor(e.target.value)}
                        placeholder="Author / Editorial Team"
                        className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                      />
                    </div>

                    <input
                      type="text"
                      maxLength={500}
                      value={readingDesc}
                      onChange={(e) => setReadingDesc(e.target.value)}
                      placeholder="Short summary (optional)"
                      className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />

                    {/* Magazine File: Upload to Drive OR Paste Drive Link */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block rounded-xl border border-dashed border-slate-300 dark:border-[#194534] p-3 text-xs cursor-pointer hover:border-emerald-500">
                        <span className="font-semibold text-slate-700 dark:text-slate-200 block">
                          Upload Magazine PDF to Drive
                        </span>
                        <span className="text-slate-500 truncate block mt-0.5">
                          {readingPdf ? readingPdf.name : 'Choose .pdf (stored in Google Drive)'}
                        </span>
                        <input
                          type="file"
                          accept="application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            setReadingPdf(f);
                            if (f) setReadingDriveLink('');
                          }}
                        />
                      </label>

                      <label className="block rounded-xl border border-dashed border-slate-300 dark:border-[#194534] p-3 text-xs cursor-pointer hover:border-emerald-500">
                        <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                          <ImageIcon className="w-3.5 h-3.5 text-[#10D982]" />
                          Magazine Thumbnail Photo
                        </span>
                        <span className="text-slate-500 truncate block mt-0.5">
                          {readingCover ? readingCover.name : 'Choose cover photo (stored in Drive)'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleSelectCoverFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>

                    {/* Paste Google Drive Link directly (Zero Storage) */}
                    <div className="space-y-2">
                      <div className="relative">
                        <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="url"
                          value={readingDriveLink}
                          onChange={(e) => handleDriveLinkChange(e.target.value)}
                          placeholder="Or paste Google Drive Magazine link (auto-generates download & thumbnail)"
                          className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white"
                        />
                      </div>

                      <input
                        type="url"
                        value={readingCoverLink}
                        onChange={(e) => setReadingCoverLink(e.target.value)}
                        placeholder="Optional custom Thumbnail photo URL (or leave auto-filled from Drive)"
                        className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] px-3.5 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>

                    {liveThumbPreview && (
                      <div className="rounded-xl border border-[#194534] bg-[#061510] p-2.5 flex items-center gap-3">
                        <img
                          src={liveThumbPreview}
                          alt="Magazine thumbnail preview"
                          referrerPolicy="no-referrer"
                          className="h-14 w-12 rounded-lg object-cover bg-black shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white">Thumbnail Ready</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            Readers will see this magazine photo and click to download directly.
                          </p>
                        </div>
                      </div>
                    )}

                    <textarea
                      rows={2}
                      maxLength={50000}
                      value={readingText}
                      onChange={(e) => setReadingText(e.target.value)}
                      placeholder="Optional story / article text"
                      className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />

                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="w-full rounded-xl bg-[#0EB872] py-2.5 text-sm font-bold text-[#041A11] hover:bg-[#10CE80] disabled:opacity-60 inline-flex items-center justify-center gap-2 min-h-[44px]"
                    >
                      <Upload className="w-4 h-4" />
                      {actionBusy ? 'Publishing to Google Drive & Live Feed...' : 'Publish Live to All Devices'}
                    </button>
                  </form>

                  {readings.length > 0 && (
                    <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
                      <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        Published Items ({readings.length})
                      </p>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {readings.map((r) => (
                          <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {r.coverUrl && (
                                <img
                                  src={r.coverUrl}
                                  alt={r.title}
                                  referrerPolicy="no-referrer"
                                  className="h-9 w-8 rounded-md object-cover shrink-0 bg-slate-800"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {r.title}
                                </p>
                                <p className="text-xs text-slate-500 capitalize">{r.category}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteReading(r)}
                              className="p-2 rounded-lg text-rose-600 hover:bg-rose-500/10"
                              aria-label={`Delete ${r.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ACHIEVEMENTS UPLOADER */}
              {adminTab === 'achievements' && (
                <div className="space-y-6">
                  <form onSubmit={handleUploadAchievement} className="space-y-3.5">
                    <label className="block rounded-2xl border-2 border-dashed border-slate-300 dark:border-[#194534] p-5 text-center cursor-pointer hover:border-emerald-500">
                      <Upload className="w-6 h-6 mx-auto text-[#10D982] mb-1.5" />
                      <span className="text-sm font-bold text-slate-800 dark:text-white block">
                        {achMedia ? achMedia.name : 'Select Photo or Video to Upload'}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Supports JPG, PNG, WebP, MP4, WebM, MOV (up to 100MB)
                      </span>
                      <input
                        type="file"
                        accept="image/*,video/*"
                        className="hidden"
                        onChange={(e) => setAchMedia(e.target.files?.[0] || null)}
                      />
                    </label>

                    <input
                      type="text"
                      maxLength={160}
                      value={achTitle}
                      onChange={(e) => setAchTitle(e.target.value)}
                      placeholder="Title (e.g. Arabic Calligraphy First Prize)"
                      className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />

                    <input
                      type="text"
                      maxLength={500}
                      value={achCaption}
                      onChange={(e) => setAchCaption(e.target.value)}
                      placeholder="Caption / Student details (optional)"
                      className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />

                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="w-full rounded-xl bg-[#0EB872] py-2.5 text-sm font-bold text-[#041A11] hover:bg-[#10CE80] disabled:opacity-60 inline-flex items-center justify-center gap-2 min-h-[44px]"
                    >
                      <Upload className="w-4 h-4" />
                      {actionBusy ? 'Uploading Live...' : 'Upload Live to Achievements'}
                    </button>
                  </form>

                  {achievements.length > 0 && (
                    <div className="space-y-2 border-t border-slate-100 dark:border-[#14392B] pt-4">
                      <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        Uploaded Order ({achievements.length})
                      </p>
                      <div className="divide-y divide-slate-100 dark:divide-[#14392B]">
                        {achievements.map((a, i) => (
                          <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                #{i + 1} · {a.title}
                              </p>
                              <p className="text-xs text-slate-500 capitalize">{a.mediaType}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteAchievement(a)}
                              className="p-2 rounded-lg text-rose-600 hover:bg-rose-500/10"
                              aria-label={`Delete ${a.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* DAILY TASKS MANAGER */}
              {adminTab === 'tasks' && (
                <div className="space-y-5">
                  <form onSubmit={handleSaveTaskQuestion} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Date
                        </label>
                        <input
                          type="date"
                          value={taskDate}
                          onChange={(e) => setTaskDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] px-3 py-2 text-sm text-slate-900 dark:text-white font-num"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Question Slot (1–10 · 10 Coins)
                        </label>
                        <select
                          value={taskSlot}
                          onChange={(e) => setTaskSlot(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] px-3 py-2 text-sm text-slate-900 dark:text-white"
                        >
                          {Array.from({ length: 10 }, (_, idx) => idx + 1).map((n) => (
                            <option key={n} value={n}>
                              Question {n} (10 Coins)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Question Text
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={500}
                        value={taskQuestion}
                        onChange={(e) => setTaskQuestion(e.target.value)}
                        placeholder={`Enter Question ${taskSlot}`}
                        className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        { label: 'Option A', val: optA, set: setOptA, idx: 0 },
                        { label: 'Option B', val: optB, set: setOptB, idx: 1 },
                        { label: 'Option C', val: optC, set: setOptC, idx: 2 },
                        { label: 'Option D', val: optD, set: setOptD, idx: 3 },
                      ].map((opt) => (
                        <div key={opt.idx} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="correctOption"
                            checked={correctIndex === opt.idx}
                            onChange={() => setCorrectIndex(opt.idx)}
                            title="Mark as correct answer"
                            className="h-4 w-4 accent-[#0EB872] shrink-0"
                          />
                          <input
                            type="text"
                            required
                            maxLength={200}
                            value={opt.val}
                            onChange={(e) => opt.set(e.target.value)}
                            placeholder={`${opt.label} ${correctIndex === opt.idx ? '(Correct)' : ''}`}
                            className={`w-full rounded-xl border px-3 py-2 text-sm text-slate-900 dark:text-white ${
                              correctIndex === opt.idx
                                ? 'border-emerald-500 bg-emerald-500/15'
                                : 'border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510]'
                            }`}
                          />
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Select the circle next to the correct answer option.
                    </p>

                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="w-full rounded-xl bg-[#0EB872] py-2.5 text-sm font-bold text-[#041A11] hover:bg-[#10CE80] disabled:opacity-60 min-h-[44px]"
                    >
                      {actionBusy ? 'Saving...' : `Save Question ${taskSlot} Live`}
                    </button>
                  </form>

                  {/* Questions saved for this date */}
                  <div className="border-t border-slate-100 dark:border-[#14392B] pt-4 space-y-2">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      Questions for {taskDate} ({adminTasks.length}/10)
                    </p>
                    {adminTasks.length === 0 ? (
                      <p className="text-xs text-slate-500">No questions added for this date yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {adminTasks.map((q) => (
                          <div key={q.id} className="py-2.5 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleEditExistingTask(q)}
                              className="text-left min-w-0 flex-1 hover:opacity-80"
                            >
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                Q{q.slot}. {q.question}
                              </p>
                              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                                Answer: {q.options[q.correctIndex]} · 10 Coins
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(q)}
                              className="p-2 rounded-lg text-rose-600 hover:bg-rose-500/10 shrink-0"
                              aria-label={`Delete Question ${q.slot}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
