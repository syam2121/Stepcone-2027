import React from 'react';
import './PrivacyPolicy.css';

// Text from the organisers' policy document (STEPCONE - Privacy Policy).
const Privacy_policy = () => {
    return (
        <div className="privacy-policy-container container-fluid">
            <h1>Privacy Policy</h1>
            <p className="last-updated">Last updated: December 09, 2026</p>
            <p>At STEPCONE, we respect your privacy and are committed to protecting your personal information. This Privacy Policy explains what information we collect, how we use it and how we protect it when you use our website or register for events.</p>

            <h2>1. Information We Collect</h2>
            <p>We may collect the following information during registration:</p>
            <ul className="privacy-list">
                <li>Name and contact details.</li>
                <li>Email address and mobile number.</li>
                <li>College name and student details.</li>
                <li>Event registration and payment information.</li>
                <li>Other details required for event participation.</li>
            </ul>

            <h2>2. How We Use Your Information</h2>
            <p>We use your information to:</p>
            <ul className="privacy-list">
                <li>Complete and manage event registrations.</li>
                <li>Share event updates and important announcements.</li>
                <li>Verify participant details and eligibility.</li>
                <li>Process registration payments.</li>
                <li>Contact participants regarding events.</li>
                <li>Improve our website and services.</li>
            </ul>

            <h2>3. Sharing of Information</h2>
            <p>We do not sell your personal information. Information may be shared with authorized event organizers, service providers or payment partners when required to manage registrations and conduct events.</p>
            <p>We may also share information when required by law.</p>

            <h2>4. Payment Information</h2>
            <p>Payments are handled through the available payment service providers. Payment details are subject to their respective privacy and security policies.</p>

            <h2>5. Data Security</h2>
            <p>We take reasonable steps to protect your personal information from unauthorized access, misuse, loss or disclosure. However, no online system can guarantee complete security.</p>

            <h2>6. Data Retention</h2>
            <p>We retain personal information only for as long as necessary to manage registrations, conduct events, maintain records and meet legal requirements.</p>

            <h2>7. Cookies</h2>
            <p>Our website may use cookies to improve your browsing experience and website performance. You can manage cookies through your browser settings.</p>

            <h2>8. Third-Party Services</h2>
            <p>Our website may contain links to external websites or services. We are not responsible for their privacy practices. Please review their privacy policies before sharing your information.</p>

            <h2>9. Your Privacy Rights</h2>
            <p>You may request access to, correction of or deletion of your personal information, subject to applicable laws and record-retention requirements. For privacy-related requests, please contact us.</p>

            <h2>10. Children's Privacy</h2>
            <p>Our website and registration process are intended for users aged 18 and above. We do not knowingly collect personal information from children.</p>

            <h2>11. Changes to This Privacy Policy</h2>
            <p>We may update this Privacy Policy when necessary. Any changes will be published on our website with the updated date.</p>

            <h2>12. Contact Us</h2>
            <p>For questions or concerns regarding your personal information, contact us:</p>
            <ul className="privacy-list">
                <li>Mobile: <a href="tel:+917780349984">+91 77803 49984</a></li>
            </ul>
            <p>STEPCONE | GMRIT</p>
        </div>
    )
};

export default Privacy_policy;
