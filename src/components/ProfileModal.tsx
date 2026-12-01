import React, { useEffect, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import { Camera, Coins, Crown, LogIn, LogOut, MapPin, User, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  saveUserProfile,
  updateUserProfilePhoto,
  uploadMediaFile,
} from '../services/firestoreService';
import type { LeaderboardEntry, UserProfile } from '../types';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  firebaseUser: FirebaseUser | null;
  currentUser: UserProfile | null;
  topWinner: LeaderboardEntry | null;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  firebaseUser,
  currentUser,
  topWinner,
}) => {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [pendingPhotoPreview, setPendingPhotoPreview] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editPhotoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (firebaseUser && !currentUser && !name) {
      setName(firebaseUser.displayName || '');
    }
  }, [firebaseUser, currentUser, name]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setGoogleBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setErrorMsg(msg);
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSelectInitialPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () =>
      setPendingPhotoPreview(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);
  };

  const handleSaveProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setErrorMsg(null);
    const cleanName = name.trim();
    const cleanAddress = address.trim();
    if (!cleanName || !cleanAddress) {
      setErrorMsg('Please enter both your Name and Address.');
      return;
    }

    setLoading(true);
    try {
      let photoUrl = firebaseUser.photoURL || '';
      if (pendingPhotoFile) {
        const uploaded = await uploadMediaFile(pendingPhotoFile);
        photoUrl = uploaded.url;
      }

      await saveUserProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        name: cleanName,
        address: cleanAddress,
        photoUrl,
      });

      setName('');
      setAddress('');
      setPendingPhotoFile(null);
      setPendingPhotoPreview(null);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !firebaseUser) return;
    setUploadingPhoto(true);
    setErrorMsg(null);
    try {
      const uploaded = await uploadMediaFile(file);
      await updateUserProfilePhoto(firebaseUser.uid, uploaded.url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    await signOut(auth);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0A221A] border border-slate-200 dark:border-[#14392B] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-[#14392B]">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {currentUser ? 'My Profile' : firebaseUser ? 'Complete Profile' : 'Public Profile'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#102920]"
            aria-label="Close profile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {!firebaseUser ? (
            <div className="space-y-4 text-center py-2">
              <div className="h-16 w-16 mx-auto rounded-2xl bg-emerald-500/15 text-[#10D982] flex items-center justify-center">
                <User className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Sign in with Google
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Connect your account to answer Daily Tasks, collect Coins, and sync your rank live across all devices.
                </p>
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
              )}

              <button
                type="button"
                disabled={googleBusy}
                onClick={handleGoogleSignIn}
                className="w-full rounded-xl bg-[#0EB872] py-3 text-sm font-bold text-[#041A11] hover:bg-[#10CE80] disabled:opacity-60 transition-colors min-h-[48px] inline-flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                {googleBusy ? 'Signing In...' : 'Continue with Google'}
              </button>
            </div>
          ) : !currentUser ? (
            <form onSubmit={handleSaveProfileSubmit} className="space-y-4">
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="group relative h-20 w-20 rounded-full bg-slate-100 dark:bg-[#061510] border-2 border-dashed border-slate-300 dark:border-[#194534] flex items-center justify-center overflow-hidden hover:border-emerald-500"
                >
                  {pendingPhotoPreview || firebaseUser.photoURL ? (
                    <img
                      src={pendingPhotoPreview || firebaseUser.photoURL || ''}
                      alt="Profile preview"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Camera className="w-6 h-6 text-slate-400 group-hover:text-[#10D982]" />
                  )}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleSelectInitialPhoto}
                />
                <span className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Add Profile Photo (Optional)
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Address
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Enter your place / address"
                    className="w-full rounded-xl border border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#0EB872] py-3 text-sm font-bold text-[#041A11] hover:bg-[#10CE80] disabled:opacity-60 transition-colors min-h-[48px]"
              >
                {loading ? 'Saving Profile...' : 'Save & Continue'}
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                className="w-full rounded-xl border border-slate-200 dark:border-[#194534] py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#102920]"
              >
                Switch Google Account ({firebaseUser.email})
              </button>
            </form>
          ) : (
            <>
              {/* Profile Details */}
              <div className="flex flex-col items-center text-center">
                <div className="relative">
                  <div className="h-24 w-24 rounded-full bg-slate-100 dark:bg-[#061510] border-2 border-emerald-500/40 overflow-hidden flex items-center justify-center">
                    {currentUser.photoUrl ? (
                      <img
                        src={currentUser.photoUrl}
                        alt={currentUser.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <User className="w-9 h-9 text-slate-400" />
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => editPhotoInputRef.current?.click()}
                    className="absolute bottom-0 right-0 h-8 w-8 rounded-full bg-[#0EB872] text-[#041A11] flex items-center justify-center shadow-md hover:bg-[#10CE80]"
                    title="Change profile photo"
                    aria-label="Change profile photo"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                  <input
                    ref={editPhotoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleUpdatePhoto}
                  />
                </div>

                <h3 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">
                  {currentUser.name}
                </h3>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {currentUser.address}
                </p>

                {errorMsg && (
                  <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                    {errorMsg}
                  </p>
                )}
              </div>

              {/* Coins Earned */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-center">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Total Coins
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-amber-600 dark:text-amber-400 font-num inline-flex items-center gap-1">
                    <Coins className="w-5 h-5" />
                    {currentUser.totalCoins}
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Today&apos;s Coins
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 font-num">
                    {currentUser.todayCoins}
                  </p>
                </div>
              </div>

              {/* #1 Rank Highlight Below Profile */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#14392B] bg-slate-50 dark:bg-[#061510] p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400 mb-2">
                  <Crown className="w-4 h-4" />
                  Current 1st Rank Holder (Today)
                </div>
                {topWinner ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {topWinner.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {topWinner.address}
                      </p>
                    </div>
                    <span className="text-sm font-extrabold text-amber-600 dark:text-amber-400 font-num shrink-0">
                      {topWinner.coins} Coins
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No one has claimed 1st Rank today yet.
                  </p>
                )}
              </div>

              {/* Sign Out Button */}
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full rounded-xl border border-rose-500/30 bg-rose-500/10 py-3 text-sm font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition-colors flex items-center justify-center gap-2 min-h-[48px]"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
