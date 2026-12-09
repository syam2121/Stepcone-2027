import React, { useEffect, useState } from 'react';
import './GeneralRegistration.css'
import axios from 'axios';
import { useLocation, useNavigate, Link } from "react-router-dom";
import PaymentLoadingAnimation from './PaymentLoadingAnimation.jsx';
import Navbar from './Navbar.jsx';

const GeneralRegistration = () => {
  const [loading, setLoading] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleAccomClick = (amount) => {
    try {
      setLoading(true);
      // Initiates Easebuzz flow on backend; backend embeds iframe or redirects
      const url = `/stepcone/stepcone_backend/g_reg_gateway.php?amount=${amount}`;
      window.location.href = url;
    } catch (error) {
      console.error("Error initiating payment:", error);
      setLoading(false);
    }
  }

  return (
    <>
      <Navbar />
      <div className='accom-main py-3'>
        <PaymentLoadingAnimation loading={loading} />
        <div className="title-box">
          <h1 className="title">GMRIT WELCOMES YOU</h1>
          <hr style={{ width: '80%' }} />
        </div>

        <div className="acc container">
          <div className="cards row">
            <div className="c1">
              <center><div className="basic">General Registration</div></center>
              <hr />
              <div className='row d-flex justify-content-evenly'>
                <div className='d-flex col-11 col-lg-5 pay-600 flex-column justify-content-around'>
                  <center><h5 className='border-bottom py-2'>Externals (₹700 Package – Paid Students)</h5></center>
                  <div className="list d-flex flex-column">
                    <div><img className="right" src="https://static.vecteezy.com/system/resources/previews/022/675/975/non_2x/check-correct-3d-icon-free-png.png" alt="" />Two-day on-campus accommodation with food.</div>
                  </div>
                  <div className="list d-flex flex-column">
                    <div><img className="right" src="https://static.vecteezy.com/system/resources/previews/022/675/975/non_2x/check-correct-3d-icon-free-png.png" alt="" />Access to all STEPCONE events under General Registration.</div>
                    <div className='des'><small>(Individual event registration is required to participate in specific event.)</small></div>
                  </div>
                  <div className="list d-flex flex-column">
                    <div><img className="right" src="https://static.vecteezy.com/system/resources/previews/022/675/975/non_2x/check-correct-3d-icon-free-png.png" alt="" />Complimentary STEPCONE Kit containing event materials, goodies, and souvenir.</div>
                  </div>
                  <div className="list d-flex flex-column">
                    <div><img className="right" src="https://static.vecteezy.com/system/resources/previews/022/675/975/non_2x/check-correct-3d-icon-free-png.png" alt="" />Eligibility to attend all cultural programs, general events, and overnight events.</div>
                  </div>
                  <div className="list d-flex flex-column">
                    <div><img className="right" src="https://static.vecteezy.com/system/resources/previews/022/675/975/non_2x/check-correct-3d-icon-free-png.png" alt="" />Free registration for Paper Presentation event and one workshop of choice.</div>
                  </div>
                  <center>
                    <button className='accom-btn m-2' onClick={() => handleAccomClick(700)}>
                      PAY ₹700
                    </button>
                  </center>
                </div>

                <div className='d-flex pay-400 col-11 col-lg-5 flex-column justify-content-around'>
                  <center><h5 className='border-bottom pb-2'>Externals (₹500 Package – Paid Students)</h5></center>
                  <div className="list d-flex flex-column">
                    <div><img className="right" src="https://static.vecteezy.com/system/resources/previews/022/675/975/non_2x/check-correct-3d-icon-free-png.png" alt="" />Food will not be provided as part of this package.</div>
                  </div>
                  <div className="list d-flex flex-column">
                    <div><img className="right" src="https://static.vecteezy.com/system/resources/previews/022/675/975/non_2x/check-correct-3d-icon-free-png.png" alt="" />Participants are allowed to access the college campus on both days until night and have access to all events, including overnight events. However, no accommodation will be provided.</div>
                  </div>
                  <div className="list d-flex flex-column">
                    <div><img className="right" src="https://static.vecteezy.com/system/resources/previews/022/675/975/non_2x/check-correct-3d-icon-free-png.png" alt="" />Free registration for Paper Presentation event or one workshop of choice.</div>
                    <div className='des'><small>(Individual event registration is required to participate in specific competitions.)</small></div>
                  </div>
                  <center>
                    <button className='accom-btn m-2' onClick={() => handleAccomClick(500)}>
                      PAY ₹500
                    </button>
                  </center>
                </div>
              </div>

              <center>
                <Link to='/'><button className='accom-btn m-2'>PAY LATER</button></Link>
              </center>
            </div>

            <div className="conct-us col-4">
              <h3>Contact Us</h3>
              <hr />
              <div className="contact ">
                <div><img src="https://bearable.app/wp-content/uploads/2019/10/Group-386.png" alt="" /></div>
                <div className='contact-names'><h1>R.Jyotish</h1><h1>3rd, AI&DS</h1><h1>PhNo:9963151128</h1></div>
              </div>
              <div className="contact">
                <div><img src="https://bearable.app/wp-content/uploads/2019/10/Group-386.png" alt="" /></div>
                <div><h1>D.Aditya</h1><h1>3rd, IT</h1><h1>PhNo:9390885866</h1></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
export default GeneralRegistration;