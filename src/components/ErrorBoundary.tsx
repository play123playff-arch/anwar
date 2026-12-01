import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { FIRESTORE_DATABASE_ID, FIREBASE_PROJECT_ID } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'Unexpected application error.';
    let parsedMsg = raw;
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed?.error) parsedMsg = parsed.error;
    } catch {
      // plain string message
    }
    const isQuotaError =
      parsedMsg.includes('Quota exceeded') ||
      parsedMsg.includes('Free daily read units');
    return {
      hasError: true,
      errorMessage: parsedMsg,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-[#050E0B] text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-[#0A221A] border border-[#14392B] p-6 text-center space-y-4 shadow-2xl">
          <div className="h-12 w-12 mx-auto rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-white">
            {this.state.isQuotaError ? 'Firestore Daily Quota Reached' : 'Something went wrong'}
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed break-words">
            {this.state.isQuotaError
              ? 'Free-tier Firestore daily quota has been reached and resets tomorrow. You can also review or upgrade your Firebase database plan in the Firebase Console.'
              : this.state.errorMessage}
          </p>
          {this.state.isQuotaError && (
            <a
              href={upgradeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-semibold text-[#10D982] underline"
            >
              Open Firebase Firestore Console
            </a>
          )}
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '', isQuotaError: false })}
            className="w-full rounded-xl bg-[#0EB872] py-3 text-sm font-bold text-[#041A11] hover:bg-[#10CE80] inline-flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            Try Again
          </button>
        </div>
      </div>
    );
  }
}
