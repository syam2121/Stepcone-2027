import { useEffect, useState } from 'react';
import './Footer.css';
import FooterDetails from './FooterDetails.jsx'
import FlagshipLoop from './FlagshipLoop.jsx'
import axios from 'axios';
import { getSessionVisits, setSessionVisits } from '../session.js';

const Footer = () => {
    const [hitCount, setHitCount] = useState(0);

    // The server counts one visit per browser session; later page loads reuse the number we already have.
    const getHitCount = async () => {
        const known = getSessionVisits();
        if (known !== null) {
            setHitCount(known);
            return;
        }
        try {
            const response = await axios.get('/stepcone/stepcone_backend/hit_count.php');
            const count = response.data.hitcount;
            if (typeof count === 'number') {
                setHitCount(count);
                setSessionVisits(count);
            }
        }
        catch {
            console.log("hit count error");
        }
    }

    useEffect(() => {
        getHitCount();
    }, [])

    return (
        <div className='footer-wrapper'>
            <FlagshipLoop />
            <FooterDetails visits={hitCount} />
        </div>
    );
};

export default Footer;