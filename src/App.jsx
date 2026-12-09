import './styles/App.css';
import { useEffect } from 'react';
import { Outlet } from "react-router-dom";
import RegistrationPopup from './components/RegistrationPopup.jsx';

function App() {
  // Scroll to the top on page load
  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth', // Smooth scrolling effect
    });
  }, []); // Empty dependency array ensures it runs only on component mount
  return (
    <>
      {/* This will render child components based on the current route */}
      <Outlet />
      <RegistrationPopup />
    </>
  );
}

export default App;
