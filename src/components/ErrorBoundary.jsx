// Shows a "something broke" screen when the app throws, instead of a blank page.
// Without it, React removes everything from the page on an unhandled render error.
// Design: Figma FTFC-Web, node 4142:12511.

import { Component } from 'react';
import '@fontsource-variable/plus-jakarta-sans'; // only downloaded once something uses it
import './ErrorBoundary.css';
import offsidePlayer from '../assets/offside-player.svg';

export default class ErrorBoundary extends Component {
  state = { failed: false };

  // React logs the error itself, so there's nothing to report here.
  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="crash-screen" role="alert">
        <img src={offsidePlayer} alt="" width="100.264" height="134" />
        <div className="crash-text">
          <h1>Offsides!</h1>
          <p>Can’t load this page. Refresh, or contact an admin if it continues.</p>
        </div>
        <button type="button" className="crash-reload" onClick={() => window.location.reload()}>
          Reload
        </button>
      </main>
    );
  }
}
