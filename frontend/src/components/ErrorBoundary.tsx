import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: string | null;
}

/** Last-resort crash screen: chunk-load failures and render errors never blank the app. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(e: unknown): State {
    return { error: e instanceof Error ? e.message : "Something broke" };
  }

  componentDidCatch(): void {
    // No-op: error is rendered below. Hook to a reporter here when one exists.
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="wrap py-16 text-center">
          <p className="font-display text-2xl font-semibold">Something broke</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-on-surface-variant">
            {this.state.error}. Reload — your bookings and session are safe on the server.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-md bg-pine-950 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-pine-800 active:scale-[0.98]"
          >
            Reload the app
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
