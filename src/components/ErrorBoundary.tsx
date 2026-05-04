import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let message = "Something went wrong. Please try refreshing the page.";
      
      try {
        // Check if it's our JSON error from Firestore
        const parsed = JSON.parse(this.state.error?.message || "");
        if (parsed.error) {
          message = `Database Error: ${parsed.error}. This might be due to security rules or configuration.`;
        }
      } catch (e) {
        // Not a JSON error
      }

      return (
        <div className="min-h-screen bg-[#020408] flex items-center justify-center p-8 text-center">
          <div className="max-w-md">
            <h2 className="text-2xl font-bold text-white mb-4">Oops!</h2>
            <p className="text-slate-400 mb-6">{message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-500 transition-all"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
