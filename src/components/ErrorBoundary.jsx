import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Utility crashed:', error, info);
  }

  render() {
    // The tool's code could not be downloaded: offline, or the site was updated while this page was open.
    if (this.state.error && /ChunkLoadError|Loading (CSS )?chunk/i.test(`${this.state.error.name} ${this.state.error.message}`)) {
      return (
        <div className="error-boundary">
          <h2>This tool could not be loaded</h2>
          <p>You may be offline, or the site was updated since you opened it. Check your connection, then reload.</p>
          <button type="button" className="tl-btn" onClick={() => window.location.reload()}>
            ↺ Reload
          </button>
        </div>
      );
    }
    if (this.state.error) {
      return (
        <div className="error-boundary">
          <h2>⚠️ Something went wrong</h2>
          <p>This utility hit an unexpected error. Other utilities are unaffected.</p>
          <pre>{this.state.error.message}</pre>
          {this.props.onReset && (
            <button type="button" className="tl-btn" onClick={this.props.onReset}>
              ↺ Reset this tool and try again
            </button>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
