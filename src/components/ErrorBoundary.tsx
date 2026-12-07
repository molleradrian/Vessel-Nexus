import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  firestoreContext: {
    operationType?: string;
    path?: string | null;
    error?: string;
  } | null;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

const BaseComponent = React.Component as unknown as {
  new (props: ErrorBoundaryProps): {
    props: ErrorBoundaryProps;
    state: ErrorBoundaryState;
    setState: (state: Partial<ErrorBoundaryState>) => void;
  };
};

export class ErrorBoundary extends BaseComponent {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      firestoreContext: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let firestoreContext: ErrorBoundaryState['firestoreContext'] = null;
    let displayMessage = error.message || 'An unexpected application error occurred.';

    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed === 'object' && 'operationType' in parsed && 'error' in parsed) {
        firestoreContext = {
          operationType: parsed.operationType,
          path: parsed.path,
          error: parsed.error,
        };
        displayMessage = parsed.error;
      }
    } catch {
      // Standard non-JSON Error
    }

    return {
      hasError: true,
      errorMessage: displayMessage,
      firestoreContext,
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Vessel Nexus ErrorBoundary caught error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      errorMessage: '',
      firestoreContext: null,
    });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-zinc-950 text-zinc-200 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-zinc-900 border border-red-500/30 rounded-2xl p-6 space-y-4 font-mono shadow-2xl">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <div>
                <h2 className="text-base font-bold text-white">SOVEREIGN NODE INTERRUPT</h2>
                <p className="text-xs text-zinc-400">ErrorBoundary captured a runtime or Firestore exception</p>
              </div>
            </div>

            <div className="bg-black/50 border border-zinc-800 rounded-xl p-4 text-xs text-red-300 break-words">
              {this.state.errorMessage}
            </div>

            {this.state.firestoreContext && (
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-[11px] text-zinc-400 space-y-1">
                <div>
                  <span className="text-zinc-500">OPERATION:</span>{' '}
                  <span className="text-amber-400 uppercase">{this.state.firestoreContext.operationType}</span>
                </div>
                {this.state.firestoreContext.path && (
                  <div>
                    <span className="text-zinc-500">PATH:</span>{' '}
                    <span className="text-zinc-200">{this.state.firestoreContext.path}</span>
                  </div>
                )}
              </div>
            )}

            <button
              onClick={this.handleReset}
              className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              RECOVER INTERFACE
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
