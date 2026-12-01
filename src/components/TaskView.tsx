import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Lock,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AdminTaskQuestion,
  DateTab,
  UserAttemptRecord,
  UserProfile,
} from '../types';
import { submitQuizAttempt } from '../services/firestoreService';

interface TaskViewProps {
  dates: DateTab[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  questions: AdminTaskQuestion[];
  currentUser: UserProfile | null;
  firebaseUid: string | null;
  attemptsByQuestionId: Record<string, UserAttemptRecord>;
  onRequireSignIn: () => void;
}

interface AnswerFeedback {
  selectedIndex: number;
  isCorrect: boolean;
  correctIndex: number;
  coinsAwarded: number;
  alreadyCompleted: boolean;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const TaskView: React.FC<TaskViewProps> = ({
  dates,
  selectedDate,
  onSelectDate,
  questions,
  currentUser,
  firebaseUid,
  attemptsByQuestionId,
  onRequireSignIn,
}) => {
  const [activeQuestion, setActiveQuestion] = useState<AdminTaskQuestion | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showCoinBurst, setShowCoinBurst] = useState(false);
  const [coinsClaimedToast, setCoinsClaimedToast] = useState<number | null>(null);

  const openQuestion = (q: AdminTaskQuestion) => {
    if (!currentUser || !firebaseUid) {
      onRequireSignIn();
      return;
    }
    setActiveQuestion(q);
    setFeedback(null);
    setErrorMsg(null);
    setShowCoinBurst(false);
    setCoinsClaimedToast(null);
  };

  const handleSelectOption = async (optionIdx: number) => {
    if (!activeQuestion || !firebaseUid || submitting || feedback) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const result = await submitQuizAttempt({
        uid: firebaseUid,
        question: activeQuestion,
        selectedIndex: optionIdx,
        existingAttempt: attemptsByQuestionId[activeQuestion.id],
      });

      setFeedback({
        selectedIndex: optionIdx,
        isCorrect: result.isCorrect,
        correctIndex: result.correctIndex,
        coinsAwarded: result.coinsAwarded,
        alreadyCompleted: result.alreadyCompleted,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const triggerCollectAnimationAndAdvance = () => {
    if (!activeQuestion || !feedback) return;

    const earned = !feedback.alreadyCompleted && feedback.coinsAwarded > 0 ? feedback.coinsAwarded : 0;
    if (earned > 0 && !showCoinBurst) {
      setShowCoinBurst(true);
      setCoinsClaimedToast(earned);
      setTimeout(() => {
        setShowCoinBurst(false);
        setCoinsClaimedToast(null);
        advanceToNextOrClose();
      }, 1450);
      return;
    }

    advanceToNextOrClose();
  };

  const advanceToNextOrClose = () => {
    if (!activeQuestion) return;
    const currentIndex = questions.findIndex((q) => q.id === activeQuestion.id);
    if (currentIndex !== -1 && currentIndex + 1 < questions.length) {
      const nextQ = questions[currentIndex + 1];
      setActiveQuestion(nextQ);
      setFeedback(null);
      setErrorMsg(null);
      setShowCoinBurst(false);
      setCoinsClaimedToast(null);
    } else {
      setActiveQuestion(null);
      setFeedback(null);
    }
  };

  // Summary of earned coins on the selected date
  const earnedOnDate = questions.reduce((acc, q) => {
    const attempt = attemptsByQuestionId[q.id];
    return acc + (attempt ? attempt.coinsAwarded : 0);
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Daily Task
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            10 Questions per day · 10 Coins per question · Up to 100 Coins daily
          </p>
        </div>

        <div className="flex items-center gap-2 text-sm font-semibold text-amber-600 dark:text-amber-400 font-num">
          <Coins className="w-4 h-4" />
          <span>Earned on date: {earnedOnDate} / {questions.length * 10} Coins</span>
        </div>
      </div>

      {/* Top 4 Date Columns (Today + 3 previous days) */}
      <div className="grid grid-cols-4 gap-2 sm:gap-3 pl-0">
        {dates.map((d) => {
          const isSelected = d.date === selectedDate;
          return (
            <button
              key={d.date}
              type="button"
              onClick={() => onSelectDate(d.date)}
              className={`rounded-2xl border px-2 py-3 text-center transition-all min-h-[68px] flex flex-col items-center justify-center ${
                isSelected
                  ? 'bg-[#0EB872] border-[#0EB872] text-[#041A11] shadow-sm'
                  : 'bg-white dark:bg-[#0A221A] border-slate-200 dark:border-[#14392B] text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
              }`}
            >
              <span
                className={`text-[11px] font-semibold uppercase tracking-wide ${
                  isSelected ? 'text-[#041A11]/80' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {d.dayShort}
              </span>
              <span className="mt-0.5 text-lg font-bold font-num leading-none">
                {d.dayNum}
              </span>
            </button>
          );
        })}
      </div>

      {/* Prompt if not signed in */}
      {!currentUser && (
        <div className="rounded-2xl border border-amber-500/30 bg-[#eeeeee] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
            Sign in with your Name &amp; Address to answer questions, collect Coins, and appear on the live Leaderboard.
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="rounded-xl bg-[#0EB872] px-4 py-2 text-xs font-bold text-[#041A11] hover:bg-[#10CE80] whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Enter Name &amp; Address
          </button>
        </div>
      )}

      {/* 10 Question Columns (Question 1..10 -> 10 Coins each) */}
      {questions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#14392B] bg-white dark:bg-[#0A221A] p-10 text-center">
          <Coins className="w-8 h-8 mx-auto text-amber-500 mb-2" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            No questions uploaded for this date yet.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Admin can add up to 10 questions (10 Coins each) for any date.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {questions.map((q) => {
            const attempt = attemptsByQuestionId[q.id];
            const isCompleted = Boolean(attempt);
            const earned = attempt ? attempt.coinsAwarded : 0;

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => openQuestion(q)}
                className={`w-full text-left rounded-2xl border p-4 flex items-center justify-between gap-3 transition-all min-h-[72px] ${
                  isCompleted
                    ? 'bg-slate-50 dark:bg-[#071A13] border-slate-200 dark:border-[#14392B] hover:border-emerald-500/40'
                    : 'bg-white dark:bg-[#0A221A] border-slate-200 dark:border-[#14392B] hover:border-emerald-500/50 shadow-xs'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`h-10 w-10 rounded-xl flex items-center justify-center font-bold text-sm font-num shrink-0 ${
                      isCompleted
                        ? earned > 0
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#10D982]'
                          : 'bg-slate-200 dark:bg-[#102920] text-slate-600 dark:text-slate-400'
                        : 'bg-emerald-500/10 text-emerald-700 dark:bg-[#0E3829] dark:text-[#10D982]'
                    }`}
                  >
                    {q.slot}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      Question {q.slot}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {isCompleted
                        ? earned > 0
                          ? 'Completed · Retry for practice'
                          : 'Attempted · Retry for practice'
                        : 'Tap to answer'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold font-num text-emerald-700 dark:text-[#10D982]">
                      <Lock className="w-3.5 h-3.5" />
                      {earned} Coins
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold font-num text-amber-600 dark:text-amber-400">
                      <Coins className="w-4 h-4" />
                      {q.coins} Coin
                    </span>
                  )}
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive Question Modal with Compact Coin Burst Animation */}
      {activeQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4">
          <div className="relative w-full max-w-lg rounded-3xl bg-white dark:bg-[#0A221A] border border-slate-200 dark:border-[#14392B] shadow-2xl overflow-hidden">
            {/* Compact Coin Burst Animation Overlay Inside Modal */}
            {showCoinBurst && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-[2px] pointer-events-none">
                <div className="relative flex flex-col items-center justify-center">
                  {/* Flying coins */}
                  {[
                    { tx: '-65px', ty: '-70px', delay: '0ms' },
                    { tx: '65px', ty: '-65px', delay: '60ms' },
                    { tx: '-40px', ty: '-95px', delay: '100ms' },
                    { tx: '42px', ty: '-95px', delay: '140ms' },
                    { tx: '0px', ty: '-110px', delay: '40ms' },
                    { tx: '-80px', ty: '-25px', delay: '90ms' },
                    { tx: '80px', ty: '-25px', delay: '120ms' },
                  ].map((particle, i) => (
                    <span
                      key={i}
                      style={
                        {
                          '--tx': particle.tx,
                          '--ty': particle.ty,
                          animationDelay: particle.delay,
                        } as React.CSSProperties
                      }
                      className="animate-coin-fly absolute flex h-8 w-8 items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-md border-2 border-amber-200"
                    >
                      <Coins className="w-4 h-4" />
                    </span>
                  ))}

                  <div className="animate-coin-pop rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 px-6 py-4 text-center shadow-xl border border-amber-200">
                    <Coins className="w-9 h-9 mx-auto text-white mb-1" />
                    <p className="text-lg font-extrabold text-white font-num">
                      +{coinsClaimedToast} Coins Collected!
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-[#14392B]">
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-[#10D982]">
                  Question {activeQuestion.slot} · {activeQuestion.coins} Coins
                </p>
                {attemptsByQuestionId[activeQuestion.id] && !feedback && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 mt-0.5">
                    <RotateCcw className="w-3 h-3" />
                    Practice retry (coins already claimed on first attempt)
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveQuestion(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#102920]"
                aria-label="Close question"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-5">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                {activeQuestion.question}
              </h2>

              <div className="space-y-2.5">
                {activeQuestion.options.map((optText, idx) => {
                  let optionStyle =
                    'border-slate-200 dark:border-[#194534] bg-slate-50 dark:bg-[#061510] text-slate-800 dark:text-slate-100 hover:border-emerald-500/60';
                  if (feedback) {
                    if (idx === feedback.correctIndex) {
                      optionStyle =
                        'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200';
                    } else if (idx === feedback.selectedIndex && !feedback.isCorrect) {
                      optionStyle =
                        'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200';
                    } else {
                      optionStyle =
                        'border-slate-200 dark:border-[#14392B] bg-slate-50/50 dark:bg-[#061510]/60 text-slate-400 dark:text-slate-500';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={submitting || Boolean(feedback)}
                      onClick={() => handleSelectOption(idx)}
                      className={`w-full text-left rounded-2xl border p-3.5 flex items-center gap-3 transition-all min-h-[52px] ${optionStyle}`}
                    >
                      <span className="h-8 w-8 rounded-lg bg-white dark:bg-[#102920] border border-slate-200 dark:border-[#194534] flex items-center justify-center text-xs font-bold shrink-0">
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="text-sm sm:text-base font-medium flex-1">{optText}</span>
                    </button>
                  );
                })}
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
              )}

              {/* Instant Malayalam + English Feedback ("ശരി" / "തെറ്റ്") */}
              {feedback && (
                <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-[#14392B]">
                  <div
                    className={`rounded-2xl p-3.5 flex items-center justify-between gap-3 ${
                      feedback.isCorrect
                        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-500/15 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {feedback.isCorrect ? (
                        <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                      <div>
                        <p className="text-base font-extrabold">
                          {feedback.isCorrect ? 'ശരി (Correct!)' : 'തെറ്റ് (Wrong)'}
                        </p>
                        <p className="text-xs opacity-90">
                          {feedback.alreadyCompleted
                            ? 'Practice complete · Coins were already recorded on your first attempt.'
                            : feedback.isCorrect
                              ? `Tap below to collect your ${feedback.coinsAwarded} Coins!`
                              : 'Better luck on the next question!'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={triggerCollectAnimationAndAdvance}
                    className="w-full rounded-xl bg-[#0EB872] px-5 py-3 text-sm font-bold text-[#041A11] shadow-sm hover:bg-[#10CE80] active:scale-[0.99] transition-all flex items-center justify-center gap-2 min-h-[48px]"
                  >
                    {!feedback.alreadyCompleted && feedback.coinsAwarded > 0 ? (
                      <>
                        <Coins className="w-4 h-4 text-amber-300" />
                        Collect {feedback.coinsAwarded} Coins &amp; Next
                      </>
                    ) : (
                      <>
                        Next
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
