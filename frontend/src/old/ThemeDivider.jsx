import React from 'react';
import './ThemeDivider.css';

// A thin animated infinity band between home-page sections: blue on the left, green and gold on the right,
// with a spark travelling across.
const ThemeDivider = () => (
  <div className="theme-divider" aria-hidden="true">
    <svg viewBox="0 0 1200 60" preserveAspectRatio="none">
      <defs>
        <linearGradient id="tdGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1a5cff" stopOpacity="0" />
          <stop offset="18%" stopColor="#19c3ff" />
          <stop offset="50%" stopColor="#ffffff" />
          <stop offset="82%" stopColor="#7dff6b" />
          <stop offset="100%" stopColor="#ffc94a" stopOpacity="0" />
        </linearGradient>
        <path id="tdPath" d="M0 30 C 200 30, 300 6, 450 6 S 560 54, 600 30 S 720 6, 750 6 S 1000 30, 1200 30" />
        <path id="tdPath2" d="M0 30 C 200 30, 300 54, 450 54 S 560 6, 600 30 S 720 54, 750 54 S 1000 30, 1200 30" />
      </defs>
      <use href="#tdPath" className="td-line" />
      <use href="#tdPath2" className="td-line td-line-2" />
      <circle r="4" className="td-spark">
        <animateMotion dur="5s" repeatCount="indefinite"><mpath href="#tdPath" /></animateMotion>
      </circle>
      <circle r="3" className="td-spark td-spark-2">
        <animateMotion dur="5s" begin="-2.5s" repeatCount="indefinite" keyPoints="1;0" keyTimes="0;1" calcMode="linear"><mpath href="#tdPath2" /></animateMotion>
      </circle>
      <circle cx="600" cy="30" r="5" className="td-core" />
    </svg>
  </div>
);

export default ThemeDivider;
