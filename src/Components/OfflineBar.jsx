import { useEffect, useState } from 'react';

// A thin bar that appears when the phone loses its connection, so a stuck page is not a mystery.
const OfflineBar = () => {
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const down = () => setOffline(true);
    const up = () => setOffline(false);
    window.addEventListener('offline', down);
    window.addEventListener('online', up);
    return () => { window.removeEventListener('offline', down); window.removeEventListener('online', up); };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="offline-bar" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 3500, padding: '9px 14px', textAlign: 'center', background: '#3a2a05', color: '#ffe9a8', fontSize: '.88rem', fontWeight: 600 }}>
      You are offline. The page will continue when your connection is back.
    </div>
  );
};

export default OfflineBar;
