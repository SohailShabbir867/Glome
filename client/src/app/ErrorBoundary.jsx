import { Component } from 'react';

// If a screen crashes, show a way forward instead of a blank page.
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error('Screen crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="grid min-h-screen place-items-center bg-cream px-6 text-center">
        <div>
          <p className="font-serif text-3xl font-bold text-forest">Something broke on our side</p>
          <p className="mx-auto mt-2 max-w-sm text-ink-muted">
            Reload the page to try again. If it keeps happening, contact support and tell us what you were doing.
          </p>
          <button
            onClick={() => window.location.assign('/')}
            className="mt-6 h-11 rounded-full bg-forest px-6 text-sm font-semibold text-white hover:bg-forest-light"
          >
            Go to the homepage
          </button>
        </div>
      </div>
    );
  }
}
