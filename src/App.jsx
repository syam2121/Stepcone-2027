import './App.css';
import { useEffect } from 'react';
import { Outlet, useLocation } from "react-router-dom";
import { ToastHost } from './Components/PopupUI.jsx';
import Faq from './Components/Faq.jsx';

const HIDE_HELPDESK_PREFIXES = ['/admin', '/treasurer', '/B90sc86-2025-adm-g19M98R', '/90sc86-2025-adm-g19M98R', '/souvenir'];

function App() {
  const { pathname } = useLocation();
  const showHelpDesk = !HIDE_HELPDESK_PREFIXES.some((p) => pathname.startsWith(p));

  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }, []);

  return (
    <>
      <Outlet />
      <ToastHost />
      {showHelpDesk && <Faq />}
    </>
  );
}

export default App;
