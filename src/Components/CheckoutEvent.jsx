import React, { useEffect, useState } from 'react'
import { posterForName } from './eventPosters.js';
import { useLocation } from "react-router-dom";
import axios from 'axios';
import Navbar from './Navbar';
import './CheckoutEvent.css';


// CENTRAL IMPORTS


// CIVIL IMPORTS

// MECH IMPORTS



//ECE IMPORTS


// EEE IMPORTS  


// CSE IMPORTS



const CheckoutEvent = () => {




  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [FormDataValue, setFormDataValue] = useState({});
  const formDataValue = location.state?.formDataValue ?? {};
  const [total, setTotal] = useState(null);
  const [gst, setGst] = useState(null);

  useEffect(() => {
    if (formDataValue) {
      setFormDataValue(formDataValue);

      console.log("Form Data Value:", formDataValue);
    }
  }, [formDataValue]);

  const calculateTotal = () => {
    if (!FormDataValue.amount || isNaN(FormDataValue.amount) || FormDataValue.amount <= 0) return;
    const x = parseFloat(FormDataValue.amount);
    // const totalAmount = x / 0.9764;
    const totalAmount = x;
    const totalCeiled = Math.ceil(totalAmount * 100) / 100;
    const gstAmount = totalCeiled - x;
    setTotal(totalCeiled);
    setGst(Math.ceil(gstAmount * 100) / 100);
  };

  useEffect(() => { calculateTotal(); }, [FormDataValue, FormDataValue.amount, formDataValue]);

  const handleCheckout = async () => {
    try {
      setLoading(true);
      const encodeData = encodeURIComponent(JSON.stringify(FormDataValue));
      const url = `/stepcone/stepcone_backend/paymentgateway.php?formdata=${encodeData}`;
      window.location.href = url;
      setLoading(false);
    } catch (error) {
      console.log("Error initiating payment:", error);
      setLoading(false);
    }
  }

  return (
    <>
      <div className='position-absolute checkout-nav top-0'><Navbar /></div>
      <div className='checkout-main'>
        <div className="container-fluid">
          <div className="checkout-details row">
            <div className="checkout-left col-12 col-md-6 col-lg-4 my-2 text-center">
              <div className='p-2 rounded fs-5 event-checkout-hdng'>Event</div>
              <div className='p-2 fs-5 border-bottom'>{FormDataValue.eventName}</div>
              <div className='p-2'>
                <img className='checkout-event-img col-10 col-md-8 rounded'
                  src={FormDataValue.eventName ? posterForName(FormDataValue.eventName) : ''} alt="" />
              </div>
            </div>
            <div className="checkout-mid col-12 col-md-6 col-lg-4 my-2 text-center">
              <div className='p-2 rounded fs-5 event-checkout-hdng'>Team Mails</div>
              <div className="team-members">
                <p className="checkout-teamlead p-2 text-wrap">1. {FormDataValue.teamLead}</p>
                {FormDataValue.members && FormDataValue.members.map((teamMember, index) => (
                  <div className='p-2' key={index}><p className='checkout-team-member text-wrap'>{index + 2}. {teamMember}</p></div>
                ))}
              </div>
            </div>
            <div className="checkout-right col-12 col-md-6 col-lg-4 my-2 text-center">
              <div className="checkout-amount">
                <div className='p-2 rounded fs-5 event-checkout-hdng'>Payment Details</div>
                {/* <div className='p-2 my-2'>Amount - ₹{FormDataValue.amount}</div> */}
                {/* <div className='p-2 my-2'>GST - ₹{gst ? gst : 'Unknown'}</div> */}
                <div className='p-2 my-2'>TotalAmount - ₹{total ?? ''}</div>
                <button className='my-3 check-proceed-pay' onClick={handleCheckout} disabled={loading}>
                  {loading ? 'Opening payment...' : 'Proceed to Payment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
export default CheckoutEvent;