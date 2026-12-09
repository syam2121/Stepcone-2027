import { Component } from 'react';
import { useLocation } from 'react-router-dom';
import { APP_BASE } from '../utils/paths.js';

// If a page crashes, show a message with a way out instead of a blank screen. Moving to another page clears it.
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { try { console.error('Page error:', error); } catch { /* ignore */ } }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false }); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px', textAlign: 'center', background: '#f8fafc', color: '#0f172a' }}>
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: '1.5rem', margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ color: '#475569', margin: '0 0 18px' }}>This page could not be shown. Reload it, or go back to the home page.</p>
          <button type="button" onClick={() => window.location.reload()} style={{ padding: '11px 20px', borderRadius: 10, border: 0, background: '#636b2f', color: '#ffffff', fontWeight: 700, marginRight: 10, cursor: 'pointer' }}>Reload</button>
          <a href={APP_BASE} style={{ display: 'inline-block', padding: '11px 20px', borderRadius: 10, border: '1px solid rgba(15, 23, 42, .08)', color: 'inherit', textDecoration: 'none', fontWeight: 600 }}>Home</a>
        </div>
      </main>
    );
  }
}

const RouteErrorBoundary = ({ children }) => {
  const { pathname } = useLocation();
  return <Boundary resetKey={pathname}>{children}</Boundary>;
};

export default RouteErrorBoundary;
