import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/**
 * Catches a rendering error anywhere below it and shows a recoverable message, so one broken
 * screen does not blank the whole application.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled rendering error', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl">Something went wrong</h1>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">This page hit an unexpected error. Reloading usually fixes it.</p>
        <Button variant="primary" className="mt-5" onClick={() => window.location.reload()}>Reload</Button>
      </div>
    );
  }
}
