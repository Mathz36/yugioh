import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangleIcon, RotateCwIcon } from '../../shared/icons';

export interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center w-full h-[100dvh] bg-[#0c0a09] text-red-400 p-[4%] text-center font-mono overflow-y-auto">
          <div className="w-14 h-14 mb-3 rounded-2xl bg-red-950/80 border border-red-700/70 flex items-center justify-center text-red-400">
            <AlertTriangleIcon className="w-8 h-8" />
          </div>
          <h1 className="text-lg sm:text-xl font-bold mb-2 text-red-500">
            Erro na Interface de Duelo
          </h1>
          <p className="text-xs text-stone-300 mb-4 max-w-xl w-[90%] bg-black/60 p-4 rounded border border-red-900/60 break-words">
            {this.state.error?.message || 'Erro inesperado'}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-red-700 hover:bg-red-600 text-white rounded-xl font-bold text-xs uppercase flex items-center gap-2 cursor-pointer"
          >
            <RotateCwIcon className="w-3.5 h-3.5" />
            <span>Reiniciar Duelo</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
