import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  compact?: boolean;
  sectionName?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public props: Props;
  public state: State;
  declare public setState: (state: Partial<State>) => void;

  constructor(props: Props) {
    super(props);
    this.props = props;
    this.state = {
      hasError: false,
      error: null,
    };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ALPHA COLLECTIVE] Uncaught application error caught by boundary:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      if (this.props.compact) {
        return (
          <div className="bg-[#0B0B0C] text-[#F5F5F3] py-12 px-4 border-b border-[#29292B] select-none font-sans">
            <div className="max-w-md mx-auto bg-[#141416] border border-[#222226] rounded-2xl p-6 text-center space-y-3 shadow-[0_10px_35px_rgba(0,0,0,0.5)]">
              <div className="w-10 h-10 rounded-xl bg-[#D71920]/15 border border-[#D71920]/30 text-[#EF4444] flex items-center justify-center mx-auto text-base font-mono font-bold">
                !
              </div>
              <h3 className="text-base font-bold uppercase tracking-wide text-white">
                {this.props.sectionName || 'LIVE FEED SYNC'}
              </h3>
              <p className="text-xs text-[#888885] leading-relaxed">
                A temporary render glitch occurred while syncing this section.
              </p>
              <button
                type="button"
                onClick={this.handleReset}
                className="w-full py-2.5 px-5 rounded-xl bg-[#D71920] hover:bg-[#B9151B] text-white font-sans font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                RETRY SECTION
              </button>
            </div>
          </div>
        );
      }

      return (
        <div className="min-h-screen bg-[#0B0B0C] text-[#F5F5F3] flex items-center justify-center p-6 select-none font-sans">
          <div className="max-w-md w-full bg-[#141416] border border-[#222226] rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-[0_10px_35px_rgba(0,0,0,0.5)]">
            <div className="w-12 h-12 rounded-xl bg-[#D71920]/15 border border-[#D71920]/30 text-[#EF4444] flex items-center justify-center mx-auto text-xl font-mono font-bold">
              !
            </div>
            <h2 className="text-xl font-bold uppercase tracking-wide text-white">
              ALPHA COLLECTIVE
            </h2>
            <p className="text-xs sm:text-sm text-[#888885] leading-relaxed">
              A temporary render glitch occurred while syncing live feeds. Your session is safe.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReset}
                className="flex-1 py-3 px-4 rounded-xl bg-[#1E1F24] hover:bg-[#27272E] border border-[#2E2E36] text-white font-sans font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                TRY AGAIN
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 py-3 px-4 rounded-xl bg-[#D71920] hover:bg-[#B9151B] text-white font-sans font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                RELOAD WEBSITE
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
