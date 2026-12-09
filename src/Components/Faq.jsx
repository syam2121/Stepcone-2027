import { useEffect, useState } from 'react';
import './Faq.css';
import FaqBox from './FaqBox.jsx';

const Faq = () => {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open]);

    return (
        <>
            <button
                type="button"
                className={`faqmsgicon${open ? ' is-open' : ''}`}
                onClick={() => setOpen((s) => !s)}
                aria-expanded={open}
                aria-label={open ? 'Close Help Desk' : 'Open Help Desk'}
                title="STEPCONE Help Desk"
            >
                {open ? (
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                        <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                ) : (
                    <>
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                        </svg>
                        <span className="faq-fab-label">Help</span>
                    </>
                )}
            </button>

            {open && (
                <div className="msg-box-screen" role="dialog" aria-label="STEPCONE Help Desk">
                    <FaqBox onClose={() => setOpen(false)} />
                </div>
            )}
        </>
    );
};

export default Faq;
