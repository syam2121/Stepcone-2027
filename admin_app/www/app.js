/* Stepcone Control Centre: same layout as the website admin panel, plus site switch, edit/delete and downloads.
   Talks to stepcone_backend/admin_api/index.php (token auth). Runs in the browser and inside the Android app. */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  var isWeb = !native && /^https?:$/.test(location.protocol) && /\/admin-control\//.test(location.pathname);
  var webSite = isWeb ? location.origin + location.pathname.split('/admin-control/')[0] : '';

  function load(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }

  var PER_PAGE = 25;
  var DEFAULT_SITE = 'https://gmrit.edu.in/stepcone';
  var state = { site: webSite || load('site') || DEFAULT_SITE, token: load('token'), eventsJson: null, evSummary: [], deptGates: null, version: null, refresh: null, siteOn: true, treasurerOn: true, verify: null, pollTimer: null };
  function normEv(s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
  function loadLiveEvents() {
    return api('content_get', { query: 'name=events' }).then(function (j) {
      if (j && j.data && Array.isArray(j.data.events) && j.data.events.length) {
        state.eventsJson = j.data;
        return j.data;
      }
      return fetch(state.site.replace(/\/+$/, '') + '/Assets/events.json?_=' + Date.now()).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (d) {
        if (d && Array.isArray(d.events) && d.events.length) { state.eventsJson = d; return d; }
        throw new Error('empty');
      });
    }).catch(function () {
      return fetch('events.json').then(function (r) { return r.json(); }).then(function (d) {
        state.eventsJson = d; return d;
      });
    });
  }

  // ---------- tiny DOM helper (text via textContent: database values can never inject HTML) ----------
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') el.className = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) el.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    [].concat(kids == null ? [] : kids).forEach(function (c) {
      if (c == null) return;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    });
    return el;
  }
  var toastTimer;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2800);
  }
  function show(v) { return v == null || v === '' ? 'N/A' : String(v); }
  function stamp(v) { // the website adds 5h30 to the stored time; do the same so both match
    if (!v) return 'N/A';
    var d = new Date(v); if (isNaN(d)) return String(v);
    d.setHours(d.getHours() + 5, d.getMinutes() + 30);
    return d.toLocaleString();
  }

  // ---------- API ----------
  function endpoint() { return state.site.replace(/\/+$/, '') + '/stepcone_backend/admin_api/index.php'; }
  function api(action, opts) {
    opts = opts || {};
    var url = endpoint() + '?action=' + encodeURIComponent(action) + (opts.query ? '&' + opts.query : '');
    var init = { method: opts.body ? 'POST' : 'GET', headers: { 'X-Admin-Token': state.token } };
    if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(url, init).then(function (r) {
      if (opts.raw) {
        if (r.status === 401) { logout(); throw new Error('Session expired'); }
        if (!r.ok) throw new Error('Request failed (' + r.status + ')');
        return r.text();
      }
      return r.text().then(function (txt) {
        var j; try { j = JSON.parse(txt); } catch (e) { throw new Error(r.status >= 500 ? 'Server error (' + r.status + ')' : 'Unexpected reply from server'); }
        if (r.status === 401 && action !== 'login') { logout(); throw new Error('Session expired. Please sign in again.'); }
        if (!j.ok) throw new Error(j.error || 'Request failed');
        if (opts.body && action !== 'login') silentVersion();
        return j;
      });
    }, function () { throw new Error('Cannot reach the server. Check the address and your connection.'); });
  }
  function logout() {
    state.token = ''; drop('token'); clearInterval(state.pollTimer); state.refresh = null;
    document.body.classList.remove('nav-open');
    showLogin();
  }

  // ---------- keep every screen in sync with the server ----------
  function silentVersion() { api('version').then(function (j) { state.version = j.version; }).catch(function () { /* ignore */ }); }
  function startPoll() {
    clearInterval(state.pollTimer);
    silentVersion();
    state.pollTimer = setInterval(function () {
      if (document.hidden || document.querySelector('.sheet-bg') || !state.token) return;
      api('version').then(function (j) {
        if (state.version && j.version !== state.version) {
          state.version = j.version;
          refreshSiteState();
          if (state.refresh) { state.refresh(); toast('Data updated from the server'); }
        }
        state.version = j.version;
      }).catch(function () { /* offline: try again next tick */ });
    }, 20000);
  }

  // ---------- downloads ----------
  function saveFile(name, mime, text, base64) {
    var P = window.Capacitor && window.Capacitor.Plugins;
    if (native && P && P.Filesystem && P.Share) {
      var args = { path: name, data: base64 || text, directory: 'CACHE' };
      if (!base64) args.encoding = 'utf8';
      return P.Filesystem.writeFile(args).then(function (f) { return P.Share.share({ title: name, url: f.uri, dialogTitle: 'Save or share ' + name }); });
    }
    var blob = base64 ? new Blob([Uint8Array.from(atob(base64), function (c) { return c.charCodeAt(0); })], { type: mime }) : new Blob([text], { type: mime });
    var a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    toast('Downloaded ' + name);
    return Promise.resolve();
  }
  function stampName(label) { return String(label).replace(/[^A-Za-z0-9_-]+/g, '_') + '_' + new Date().toISOString().slice(0, 10); }
  function failSoft(e) { if (e && e.message && !/cancel/i.test(e.message)) toast(e.message); }
  function downloadCsv(action, query, label) {
    toast('Preparing ' + label + '…');
    return api(action, { query: query, raw: true }).then(function (csv) { return saveFile(stampName(label) + '.csv', 'text/csv', csv); }).catch(failSoft);
  }
  function workbookToFile(wb, label) {
    var name = stampName(label) + '.xlsx';
    var b64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    return saveFile(name, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, b64);
  }
  function downloadExcel(action, query, label) { // server CSV -> real .xlsx
    toast('Preparing ' + label + '…');
    return api(action, { query: query, raw: true }).then(function (csv) {
      var wb = XLSX.read(csv.replace(/^﻿/, ''), { type: 'string', raw: true });
      return workbookToFile(wb, label);
    }).catch(failSoft);
  }
  function downloadPdf(title) { // same approach as the website panel: print the table
    var t = document.getElementById('tbl');
    if (!t) { toast('No data to print'); return; }
    var copy = t.cloneNode(true);
    [].forEach.call(copy.querySelectorAll('.noprint'), function (n) { n.remove(); });
    var w = window.open('', '', 'height=700,width=1000');
    if (!w) { toast('Allow pop-ups to print'); return; }
    w.document.write('<html><head><title>' + title.replace(/[<>&]/g, '') + '</title><style>body{font-family:Arial;padding:16px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #999;padding:4px 6px;text-align:left}</style></head><body><h2>' + title.replace(/[<>&]/g, '') + '</h2></body></html>');
    w.document.body.appendChild(copy);
    w.document.close(); w.focus(); w.print();
  }

  // ---------- login ----------
  function showLogin(msg) {
    var site = h('input', { type: 'url', id: 'site', placeholder: 'https://gmrit.edu.in/stepcone', value: state.site, autocomplete: 'url', required: true });
    var email = h('input', { type: 'text', id: 'email', autocomplete: 'username', autocapitalize: 'none', required: true });
    var pass = h('input', { type: 'password', id: 'pass', autocomplete: 'current-password', required: true });
    var err = h('div', { class: 'err', hidden: !msg }, msg || '');
    var btn = h('button', { class: 'btn blue wide', type: 'submit', style: 'margin-top:18px' }, 'Sign in');
    var form = h('form', { class: 'logincard', onsubmit: function (e) {
      e.preventDefault();
      var s = site.value.trim();
      if (!/^https:\/\//i.test(s) && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(s)) { err.hidden = false; err.textContent = 'The website address must start with https://'; return; }
      state.site = s; btn.disabled = true; err.hidden = true;
      api('login', { body: { email: email.value, password: pass.value } }).then(function (j) {
        state.token = j.token; save('site', s); save('token', j.token); boot();
      }).catch(function (e2) { err.hidden = false; err.textContent = e2.message; btn.disabled = false; });
    } }, [
      h('img', { src: 'logo.png', alt: '' }), h('h2', {}, 'STEPCONE Admin'),
      h('p', { class: 'login-sub' }, 'Website switch, registrations and downloads'),
      h('label', { for: 'site' }, 'Website address'), site,
      h('label', { for: 'email' }, 'Admin username'), email,
      h('label', { for: 'pass' }, 'Password'), pass, err, btn
    ]);
    app.replaceChildren(h('div', { class: 'loginwrap' }, form));
  }

  // ---------- shell: top bar + sidebar + main ----------
  var mainEl, sideEl, chipEl;
  function setMain(node) { mainEl.replaceChildren(node); mainEl.scrollTop = 0; }
  function setActive(btn) {
    [].forEach.call(sideEl.querySelectorAll('.active'), function (b) { b.classList.remove('active'); });
    if (btn) btn.classList.add('active');
    document.body.classList.remove('nav-open');
  }
  function nav(label, cls, fn, key) {
    var b = h('button', { class: cls, 'data-nav': key || null });
    b.textContent = label;
    b.addEventListener('click', function () { setActive(b); fn(); });
    return b;
  }
  function go(key) { var b = sideEl && sideEl.querySelector('[data-nav="' + key + '"]'); if (b) b.click(); }
  function siteHost() { return state.site.replace(/^https?:\/\//i, '').replace(/\/+$/, ''); }

  // ---- website switch (Android app only), treasurer switch and the server-side check ----
  function refreshSiteState() {
    if (!native) return Promise.resolve(); // the website on/off switch exists only in the Android app
    return api('status').then(function (j) { state.siteOn = j.site_on; state.treasurerOn = j.treasurer_on; drawChip(); drawSwitches(); })
      .catch(function () { /* ignore */ });
  }
  function drawChip() {
    if (!chipEl) return;
    chipEl.className = 'chip ' + (state.siteOn ? 'on' : 'off');
    chipEl.replaceChildren(h('i', { class: 'dot' }), h('span', {}, state.siteOn ? 'Website live' : 'Website OFF'));
  }
  function verifyText(v) {
    if (!v) return { cls: 'wait', text: 'Checking what visitors see…' };
    if (v.error) return { cls: 'warn', text: 'Could not run the check: ' + v.error };
    var codes = 'Home page ' + (v.home || '?') + ' · Events page ' + (v.page || '?') + ' · Backend ' + (v.backend || '?');
    if (!v.home) return { cls: 'warn', text: 'The server could not open its own home page to check (' + codes + '). Open the website in a browser to confirm.' };
    if (!v.site_on) {
      if (v.home === 500 && v.page === 500 && v.backend === 500) return { cls: 'good', text: 'Confirmed: every visitor now gets "500 Internal Server Error". ' + codes };
      return { cls: 'warn', text: 'The server still sends the website (' + codes + '). Visitors are still stopped by the check built into the page, but upload the newest .htaccess file to the /stepcone/ folder so the server stops it too.' };
    }
    if (v.home === 200) return { cls: 'good', text: 'Confirmed: the website is open. ' + codes };
    return { cls: 'warn', text: 'The switch is ON but the home page answered ' + v.home + '. ' + codes };
  }
  function runVerify() {
    if (!native) return;
    state.verify = null; drawSwitches();
    api('site_verify').then(function (j) { state.verify = j; state.siteOn = j.site_on; drawChip(); drawSwitches(); })
      .catch(function (e) { state.verify = { error: e.message }; drawSwitches(); });
  }
  function askSwitch(want) {
    var bg = sheet(want ? 'Turn the website ON?' : 'Turn the website OFF?', h('div', {}, [
      h('p', { class: 'muted' }, want
        ? 'Visitors can open every page again and registrations and payments start working.'
        : 'Every page of the website, the home page included, will show "500 Internal Server Error" to every visitor, and sign-ups, registrations and payments stop. Only this app keeps working, so you can turn it back on.'),
      h('div', { class: 'btnrow' }, [
        h('button', { class: 'btn light', onclick: function () { bg.remove(); } }, 'Cancel'),
        h('button', { class: 'btn ' + (want ? 'green' : 'red'), onclick: function (e) {
          e.target.disabled = true;
          api('site', { body: { on: want } }).then(function (j) {
            bg.remove(); state.siteOn = j.site_on; drawChip(); toast(j.site_on ? 'Website is ON' : 'Website is OFF');
            runVerify();
          }).catch(function (err) { e.target.disabled = false; toast(err.message); });
        } }, want ? 'Turn ON' : 'Turn OFF')
      ])
    ]));
  }
  function setTreasurer(want) {
    api('treasurer', { body: { on: want } }).then(function (j) { state.treasurerOn = j.treasurer_on; drawSwitches(); toast('Treasurer dashboard ' + (j.treasurer_on ? 'ON' : 'OFF')); })
      .catch(function (e) { toast(e.message); });
  }
  var switchBox;
  function drawSwitches() {
    if (!switchBox || !switchBox.isConnected) return;
    var on = state.siteOn, v = verifyText(state.verify);
    var siteCard = h('section', { class: 'hero ' + (on ? 'on' : 'off') }, [
      h('div', { class: 'hero-top' }, [
        h('div', {}, [
          h('div', { class: 'eyebrow' }, 'Website · ' + siteHost()),
          h('div', { class: 'hero-state' }, [h('i', { class: 'dot' }), on ? 'Live' : 'Switched OFF']),
          h('p', { class: 'hero-sub' }, on ? 'Visitors can open the site, register and pay.' : 'Every page shows "500 Internal Server Error". Registrations and payments are stopped.')
        ]),
        h('button', { class: 'bigswitch', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': 'Website on or off', onclick: function () { askSwitch(!on); } }, h('span'))
      ]),
      h('div', { class: 'verify ' + v.cls }, [h('span', {}, v.text), h('button', { class: 'linkbtn', onclick: runVerify }, 'Check again')]),
      h('button', { class: 'btn ' + (on ? 'red' : 'green') + ' wide', onclick: function () { askSwitch(!on); } }, on ? 'Turn website OFF' : 'Turn website ON')
    ]);
    var tOn = state.treasurerOn !== false;
    var treas = h('section', { class: 'panel row' }, [
      h('div', {}, [h('div', { class: 'panel-title' }, 'Treasurer dashboard'), h('div', { class: 'muted' }, tOn ? 'ON: the /treasurer page works for admins.' : 'OFF: the /treasurer page shows a blank page.')]),
      h('button', { class: 'minis ' + (tOn ? 'on' : ''), role: 'switch', 'aria-checked': tOn ? 'true' : 'false', 'aria-label': 'Treasurer dashboard on or off', onclick: function () { setTreasurer(!tOn); } }, h('span'))
    ]);
    var full = h('section', { class: 'panel row' }, [
      h('div', {}, [h('div', { class: 'panel-title' }, 'Full admin panel'), h('div', { class: 'muted' }, on ? 'Every tab of the website admin: registrations, certificates, events and fees, settings…' : 'Needs the website ON.')]),
      h('button', { class: 'btn blue', disabled: !on, onclick: function () { location.href = state.site.replace(/\/+$/, '') + '/admin'; } }, 'Open')
    ]);
    switchBox.replaceChildren(siteCard, treas, full);
  }

  function normBranch(raw) {
    var s = String(raw == null ? '' : raw).trim().toUpperCase();
    if (!s || s === '-' || s === 'NULL' || s === 'N/A') return '—';
    var c = s.replace(/[^A-Z]/g, '');
    if (c.indexOf('AIML') !== -1 || c.indexOf('MACHINELEARNING') !== -1) return 'AI&ML';
    if (c.indexOf('BSCDS') !== -1 || c === 'BSDS' || c === 'DATASCIENCE' || (c.indexOf('BSC') !== -1 && c.indexOf('DATA') !== -1)) return 'B.Sc DS';
    if (c.indexOf('AIDS') !== -1) return 'AI&DS';
    if (c.indexOf('CYBER') !== -1) return 'CYBER';
  if (c === 'IT' || c.indexOf('INFORMATIONTECH') !== -1) return 'IT';
    if (c.indexOf('CSE') !== -1 || c.indexOf('COMPUTER') !== -1) return 'CSE';
    if (c.indexOf('ECE') !== -1 || c.indexOf('ELECTRONICS') !== -1) return 'ECE';
    if (c.indexOf('EEE') !== -1 || c.indexOf('ELECTRICAL') !== -1) return 'EEE';
    if (c.indexOf('MECH') !== -1) return 'MECH';
    if (c.indexOf('CIVIL') !== -1 || c === 'CE') return 'CIVIL';
    return s;
  }

  var DEPT_GATE_LIST = [
    { key: 'CENTRAL', label: 'Central Events' },
    { key: 'CSE_ALLIED', label: 'CSE & Allied (CSE / IT / AI&ML / AI&DS)' },
    { key: 'CIVIL', label: 'CIVIL' },
    { key: 'MECH', label: 'MECH' },
    { key: 'ECE', label: 'ECE' },
    { key: 'EEE', label: 'EEE' }
  ];
  function isDeptGateOpen(gates, key) {
    if (!gates) return true;
    if (key === 'CENTRAL') return gates.centralOpen !== false;
    var map = gates.departmentsOpen || {};
    if (key === 'CSE_ALLIED') return ['CSE', 'IT', 'AIML', 'AIDS'].some(function (k) { return map[k] !== false; });
    return map[key] !== false;
  }
  function deptGateMsg(gates, key) {
    var errs = (gates && gates.departmentErrors) || {};
    if (key === 'CSE_ALLIED') return errs.CSE_ALLIED || errs.CSE || '';
    return errs[key] || '';
  }
  function refreshDeptGates() {
    state.deptGatesError = '';
    return api('dept_gates_get').then(function (j) {
      state.deptGates = j;
      state.deptGatesError = '';
      drawDeptGates();
    }).catch(function (e) {
      state.deptGatesError = (e && e.message) ? e.message : 'Could not load department controls.';
      drawDeptGates();
    });
  }
  function askDeptGate(item, wantOpen) {
    if (wantOpen) {
      api('dept_gates_set', { body: { key: item.key, open: true, message: '' } }).then(function (j) {
        state.deptGates = j; drawDeptGates(); toast(item.label + ' events OPEN');
      }).catch(function (e) { toast(e.message); });
      return;
    }
    var curMsg = deptGateMsg(state.deptGates, item.key) || 'Something went wrong while connecting to the server. Please try again in a few minutes. (Error 503)';
    var inp = h('textarea', { rows: 3, style: 'width:100%;margin-top:6px' });
    inp.value = curMsg;
    var bg = sheet('Pause ' + item.label + ' (Glitch Mode)?', h('div', {}, [
      h('p', { class: 'muted' }, 'Separate from the Web Admin Panel closed gates. Events stay visible & OPEN, and students can fill the registration form normally. When they submit the form (or try to pay), it fails like a glitch with this message instead of saying "closed" or "stopped".'),
      h('label', {}, 'Error message shown on submit / payment'),
      inp,
      h('div', { class: 'btnrow' }, [
        h('button', { class: 'btn light', onclick: function () { bg.remove(); } }, 'Cancel'),
        h('button', { class: 'btn red', onclick: function (e) {
          e.target.disabled = true;
          api('dept_gates_set', { body: { key: item.key, open: false, message: inp.value.trim() } }).then(function (j) {
            bg.remove(); state.deptGates = j; drawDeptGates(); toast(item.label + ' set to Glitch OFF');
          }).catch(function (err) { e.target.disabled = false; toast(err.message); });
        } }, 'Turn OFF (Glitch)')
      ])
    ]));
  }
  var deptGateBox;
  function drawDeptGates() {
    if (!deptGateBox || !deptGateBox.isConnected) return;
    var g = state.deptGates;
    if (!g) {
      if (state.deptGatesError) {
        deptGateBox.replaceChildren(h('div', { class: 'panel' }, [
          h('div', { class: 'err' }, 'Department controls unavailable: ' + state.deptGatesError + ' (Make sure latest stepcone_backend/admin_api/index.php is uploaded.)'),
          h('button', { class: 'btn light sm', style: 'margin-top:8px', onclick: function () { state.deptGatesError = ''; drawDeptGates(); refreshDeptGates(); } }, 'Retry')
        ]));
      } else {
        deptGateBox.replaceChildren(h('p', { class: 'muted' }, 'Loading department controls…'));
      }
      return;
    }
    var rows = DEPT_GATE_LIST.map(function (item) {
      var isOpen = isDeptGateOpen(g, item.key);
      var msg = deptGateMsg(g, item.key);
      return h('div', { class: 'panel row', style: 'margin-bottom:8px' }, [
        h('div', { style: 'min-width:0;flex:1;padding-right:10px' }, [
          h('div', { class: 'panel-title' }, item.label),
          h('div', { class: 'muted', style: isOpen ? '' : 'color:#dc2626' }, isOpen ? 'ON — Accepting registrations normally' : ('GLITCH OFF — ' + (msg || 'Error 503 on submit')))
        ]),
        h('button', {
          class: 'minis ' + (isOpen ? 'on' : ''),
          role: 'switch',
          'aria-checked': isOpen ? 'true' : 'false',
          'aria-label': item.label + ' registration switch',
          onclick: function () { askDeptGate(item, !isOpen); }
        }, h('span'))
      ]);
    });
    deptGateBox.replaceChildren.apply(deptGateBox, rows);
  }

  // ---- dashboard: first screen ----
  function viewDashboard() {
    deptGateBox = h('div', { class: 'switches' });
    var liveBox = h('div', { class: 'tiles', style: 'margin-bottom:12px' }, [
      h('div', { class: 'tile' }, [h('b', {}, '…'), h('span', {}, 'Paid Participants')]),
      h('div', { class: 'tile' }, [h('b', {}, '…'), h('span', {}, 'Paid Teams')]),
      h('div', { class: 'tile' }, [h('b', {}, '…'), h('span', {}, 'Internal / External')]),
      h('div', { class: 'tile' }, [h('b', {}, '…'), h('span', {}, 'Active Events')])
    ]);
    function loadDashStats() {
      api('events_summary').then(function (j) {
        var evs = j.events || [];
        state.evSummary = evs;
        var paid = 0, teams = 0, intl = 0, ext = 0, active = 0;
        evs.forEach(function (e) {
          var p = +e.paid || 0;
          paid += p;
          teams += +e.paid_teams || 0;
          intl += +e.paid_internal || 0;
          ext += +e.paid_external || 0;
          if (p > 0) active += 1;
        });
        liveBox.replaceChildren(
          h('button', { class: 'tile', onclick: function () { go('all'); } }, [h('b', {}, String(paid)), h('span', {}, 'Paid Participants')]),
          h('button', { class: 'tile', onclick: function () { go('dept'); } }, [h('b', {}, String(teams)), h('span', {}, 'Paid Teams')]),
          h('button', { class: 'tile', onclick: function () { go('all'); } }, [h('b', {}, intl + ' / ' + ext), h('span', {}, 'Internal / External')]),
          h('button', { class: 'tile', onclick: function () { go('dept'); } }, [h('b', {}, active + ' / ' + evs.length), h('span', {}, 'Events With Paid Regs')])
        );
      }).catch(function () { /* keep placeholders if offline */ });
    }
    state.refresh = function () { loadDashStats(); buildSidebar(); refreshDeptGates(); };
    switchBox = h('div', { class: 'switches' });
    var tiles = [
      ['All events data', 'Every registration, all events', 'all'],
      ['Internal students', 'GMRIT sign-ups', 'internal'],
      ['External students', 'Other colleges', 'external'],
      ['Bulk registrations', 'College packages', 'bulk'],
      ['Department counts', 'Registrations per department', 'dept']
    ].map(function (t) {
      return h('button', { class: 'tile', onclick: function () { go(t[2]); } }, [h('b', {}, t[0]), h('span', {}, t[1])]);
    });
    setMain(h('div', { class: 'dash' }, [
      h('div', { class: 'between', style: 'margin-bottom:8px' }, [
        h('h1', { style: 'margin:0' }, 'Dashboard'),
        h('button', { class: 'btn light sm', onclick: function () { toast('Refreshing live data…'); loadDashStats(); buildSidebar(); refreshDeptGates(); if (native) refreshSiteState(); } }, 'Refresh Live')
      ]),
      h('h2', { class: 'sec' }, 'Live Summary'),
      liveBox,
      native ? switchBox : h('p', { class: 'note' }, 'The website ON/OFF switch is only in the Android app.'),
      h('h2', { class: 'sec' }, 'Department Glitch Controls (ON / OFF)'),
      deptGateBox,
      h('h2', { class: 'sec' }, 'Data'),
      h('div', { class: 'tiles' }, tiles)
    ]));
    loadDashStats();
    drawDeptGates();
    refreshDeptGates();
    if (native) { drawSwitches(); refreshSiteState().then(function () { if (!state.verify) runVerify(); }); }
  }

  function boot() {
    chipEl = native ? h('button', { class: 'chip', onclick: function () { go('dash'); } }) : null;
    var top = h('header', { class: 'topbar' }, [
      h('button', { class: 'burger', 'aria-label': 'Menu', onclick: function () { document.body.classList.toggle('nav-open'); } }, h('span')),
      h('img', { src: 'logo.png', alt: '' }),
      h('div', { class: 'brand' }, [h('b', {}, 'STEPCONE'), h('small', {}, 'Admin')]),
      h('span', { class: 'spacer' }),
      chipEl,
      h('button', { class: 'tbtn', onclick: logout }, 'Sign out')
    ]);
    sideEl = h('nav', { class: 'side', 'aria-label': 'Index' });
    mainEl = h('main', { class: 'main' });
    var scrim = h('div', { class: 'scrim', onclick: function () { document.body.classList.remove('nav-open'); } });
    app.replaceChildren(top, h('div', { class: 'layout' }, [sideEl, scrim, mainEl]));
    if (native) drawChip();
    buildSidebar();
    startPoll();
    var first = sideEl.querySelector('[data-first]');
    if (first) first.click();
  }

  var CAT_LABELS = { central: 'Central Events', signature: 'Signature Events', frontline: 'Frontline Events', onsite: 'Onsite Events', workshops: 'Workshops' };
  var CAT_ORDER = ['central', 'signature', 'frontline', 'onsite', 'workshops'];
  function catLabel(type) {
    var k = String(type || '').toLowerCase();
    if (CAT_LABELS[k]) return CAT_LABELS[k];
    return k ? k.charAt(0).toUpperCase() + k.slice(1) + ' Events' : 'Other Events';
  }
  function buildSidebar() {
    var s = sideEl;
    var dash = nav('Dashboard', 'sitem home', viewDashboard, 'dash');
    dash.setAttribute('data-first', '1');
    s.replaceChildren(dash, h('h3', {}, 'Registrations'),
      nav('All events data', 'sitem', function () { viewParticipants('allevents'); }, 'all'),
      nav('Internal students', 'sitem', function () { viewUsers('gmrit', 'Internal'); }, 'internal'),
      nav('External students', 'sitem', function () { viewUsers('non_gmrit', 'External'); }, 'external'),
      nav('Bulk registrations', 'sitem', viewBulk, 'bulk'),
      nav('Department counts', 'sitem', viewDeptCounts, 'dept'));

    Promise.all([
      loadLiveEvents().catch(function () { return null; }),
      api('events_summary').catch(function () { return { events: [] }; })
    ]).then(function (pair) {
      var j = pair[0];
      var sum = (pair[1] && pair[1].events) || [];
      state.evSummary = sum;
      var byNorm = {};
      sum.forEach(function (e) { byNorm[normEv(e.name)] = +e.paid || 0; });
      function evBtn(evName) {
        var cnt = byNorm[normEv(evName)] || 0;
        var label = cnt > 0 ? evName + ' (' + cnt + ')' : evName;
        return nav(label, 'sitem', function () { viewParticipants(evName); });
      }
      var evs = (j && j.events) || [];
      var seenTypes = {};
      evs.forEach(function (c) { var t = String(c.eventType || '').toLowerCase(); if (t) seenTypes[t] = true; });
      var order = CAT_ORDER.filter(function (t) { return seenTypes[t]; });
      Object.keys(seenTypes).forEach(function (t) { if (order.indexOf(t) < 0) order.push(t); });

      var known = {};
      order.forEach(function (type) {
        var matched = evs.filter(function (c) { return String(c.eventType || '').toLowerCase() === type; });
        if (type === 'central') {
          var central = [];
          matched.forEach(function (c) { (c.departments || []).forEach(function (d) { central = central.concat(d.events || []); }); });
          if (central.length) {
            s.appendChild(h('h3', {}, catLabel(type)));
            central.forEach(function (e) { known[normEv(e.name)] = true; s.appendChild(evBtn(e.name)); });
          }
          return;
        }
        var groups = {};
        matched.forEach(function (c) {
          (c.departments || []).forEach(function (d) {
            var dn = String(d.dept || 'OTHER').trim() || 'OTHER';
            groups[dn] = (groups[dn] || []).concat(d.events || []);
          });
        });
        var names = Object.keys(groups); if (!names.length) return;
        var det = h('details', {}, [h('summary', {}, catLabel(type))]);
        names.forEach(function (dn) {
          var inner = h('details', {}, [h('summary', {}, dn)]);
          groups[dn].forEach(function (e) { known[normEv(e.name)] = true; inner.appendChild(evBtn(e.name)); });
          det.appendChild(inner);
        });
        s.appendChild(det);
      });

      // Surface any live DB events not present in catalog so nothing is ever hidden
      var extra = sum.filter(function (e) { return !known[normEv(e.name)]; });
      if (extra.length) {
        var edet = h('details', {}, [h('summary', {}, 'Other Live Events (' + extra.length + ')')]);
        extra.forEach(function (e) { edet.appendChild(evBtn(e.name)); });
        s.appendChild(edet);
      }
    }).catch(function () { /* keep basic nav */ }).then(function () {
      return api('tables');
    }).then(function (j) {
      var det = h('details', {}, [h('summary', {}, 'All data tables')]);
      j.tables.forEach(function (t) { det.appendChild(nav(t.name + ' (' + t.rows + ')', 'sitem', function () { viewTable(t.name); })); });
      s.appendChild(det);
    }).catch(function () { /* ignore */ });
  }

  // ---------- generic paged list view (title, totals, search, table, pager, downloads) ----------
  function dataTable(cols, rows, start, actionsFor) {
    var head = h('tr', {}, [h('th', {}, 'S.No')].concat(cols.map(function (c) { return h('th', {}, c.label); }), actionsFor ? [h('th', { class: 'noprint' }, 'Actions')] : []));
    var body = rows.length ? rows.map(function (row, i) {
      return h('tr', {}, [h('th', { scope: 'row' }, start + i + 1)].concat(
        cols.map(function (c) { return h('td', { class: c.wrap ? 'wrap' : '' }, c.get(row)); }),
        actionsFor ? [h('td', { class: 'actions noprint' }, actionsFor(row))] : []));
    }) : [h('tr', {}, h('td', { colspan: cols.length + 2, class: 'empty' }, 'No data found'))];
    return h('div', { class: 'tablewrap' }, h('table', { id: 'tbl' }, [h('thead', {}, head), h('tbody', {}, body)]));
  }
  function errBox() { return h('div', { class: 'err', hidden: true }); }
  function showErr(box, m) { box.hidden = false; box.textContent = m; }

  function listView(o) {
    var st = { page: 1, q: '', status: 'paid' };
    var totals = h('div', { class: 'totals' });
    var holder = h('div', {});
    var q = h('input', { type: 'search', placeholder: o.searchPlaceholder || 'Search…', 'aria-label': 'Search' });
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { st.q = q.value.trim(); st.page = 1; reload(); } });
    var tools = [q];
    if (o.statusFilter) {
      var sel = h('select', { 'aria-label': 'Payment status filter' }, [h('option', { value: 'paid' }, 'Paid only (as on website)'), h('option', { value: 'all' }, 'All statuses')]);
      sel.addEventListener('change', function () { st.status = sel.value; st.page = 1; reload(); });
      tools.push(sel);
    }
    (o.extraButtons || []).forEach(function (b) { tools.push(b); });
    var dls = (o.downloads ? o.downloads(st) : []).map(function (d) { return h('button', { class: 'btn ' + d.cls, onclick: d.fn }, d.label); });
    if (!native) dls.unshift(h('button', { class: 'btn blue', onclick: function () { downloadPdf(o.title); } }, 'Download PDF'));
    setMain(h('div', {}, [h('h1', {}, o.title), totals, h('div', { class: 'toolbar' }, tools), holder, h('div', { class: 'dl' }, dls)]));

    function reload() {
      holder.replaceChildren(h('p', { class: 'muted', style: 'text-align:center' }, 'Loading data, please wait…'));
      o.fetch(st).then(function (j) {
        var pages = Math.max(1, Math.ceil(j.total / PER_PAGE));
        totals.replaceChildren.apply(totals, o.totals(j).map(function (t) { return h('h4', {}, t); }));
        holder.replaceChildren(
          dataTable(typeof o.columns === 'function' ? o.columns(j) : o.columns, j.rows, (j.page - 1) * PER_PAGE, o.actions ? function (row) { return o.actions(row, j, reload); } : null),
          h('div', { class: 'pager' }, [
            h('button', { class: 'btn light sm', disabled: st.page <= 1, onclick: function () { st.page--; reload(); } }, '‹ Prev'),
            h('span', { class: 'muted' }, 'Page ' + j.page + ' of ' + pages),
            h('button', { class: 'btn light sm', disabled: st.page >= pages, onclick: function () { st.page++; reload(); } }, 'Next ›')]));
      }).catch(function (e) { holder.replaceChildren(h('div', { class: 'err' }, e.message)); });
    }
    state.refresh = reload;
    reload();
  }

  // ---------- record edit / delete (shared) ----------
  function sheet(title, content) {
    var bg = h('div', { class: 'sheet-bg', onclick: function (e) { if (e.target === bg) bg.remove(); } });
    bg.appendChild(h('div', { class: 'sheet', role: 'dialog', 'aria-label': title }, [
      h('div', { class: 'between' }, [h('h2', {}, title), h('button', { class: 'btn light sm', onclick: function () { bg.remove(); } }, 'Close')]), content]));
    document.body.appendChild(bg);
    return bg;
  }
  function editRecord(table, pk, row, cols, reload) {
    var inputs = {}, err = errBox(), body = h('div', {});
    cols.filter(function (c) { return c !== pk; }).forEach(function (c) {
      var v = row[c] == null ? '' : String(row[c]);
      var el = v.length > 60 || v.indexOf('\n') >= 0 ? h('textarea', { rows: 3, id: 'f_' + c }) : h('input', { id: 'f_' + c, type: 'text' });
      el.value = v; inputs[c] = el;
      body.appendChild(h('label', { for: 'f_' + c }, c)); body.appendChild(el);
    });
    body.appendChild(err);
    var bg;
    var saveBtn = h('button', { class: 'btn blue', onclick: function () {
      var changed = {}, expected = {};
      Object.keys(inputs).forEach(function (c) {
        var orig = row[c] == null ? '' : String(row[c]);
        if (inputs[c].value !== orig) { changed[c] = inputs[c].value; expected[c] = orig; }
      });
      if (!Object.keys(changed).length) { bg.remove(); return; }
      saveBtn.disabled = true;
      api('update', { body: { table: table, id: row[pk], fields: changed, expected: expected } })
        .then(function () { bg.remove(); toast('Saved'); reload(); })
        .catch(function (e) { showErr(err, e.message); saveBtn.disabled = false; });
    } }, 'Save changes');
    var delBtn = h('button', { class: 'btn red', onclick: function () {
      if (!confirm('Delete this record permanently?\n\n' + pk + ' = ' + row[pk] + '\n\nThis cannot be undone.')) return;
      api('delete', { body: { table: table, id: row[pk] } }).then(function () { bg.remove(); toast('Deleted'); reload(); }).catch(function (e) { showErr(err, e.message); });
    } }, 'Delete');
    body.appendChild(h('div', { class: 'btnrow' }, [saveBtn, delBtn]));
    bg = sheet('Edit ' + table + ' · ' + pk + ' ' + row[pk], body);
  }
  function rowButtons(table, pk, cols, row, reload) {
    return [h('button', { class: 'btn blue sm', onclick: function () { editRecord(table, pk, row, cols, reload); } }, 'Edit')];
  }

  // ---------- views ----------
  function viewParticipants(ev) {
    var all = ev === 'allevents';
    var EDIT = ['Teamname', 'Eventname', 'name', 'email', 'mobile', 'teamId', 'Teamsize', 'amount', 'TransStatus', 'TransId'];
    listView({
      title: all ? 'All events data' : ev,
      searchPlaceholder: 'Search team, name, email, mobile…',
      statusFilter: true,
      fetch: function (st) { return api('event_participants', { query: 'event=' + encodeURIComponent(ev) + '&status=' + st.status + '&page=' + st.page + '&limit=' + PER_PAGE + '&q=' + encodeURIComponent(st.q) }); },
      totals: function (j) { return ['Total Number of Teams: ' + j.teams, 'Total Number of Participants: ' + j.total]; },
      columns: [
        { label: 'Team Id', get: function (r) { return show(r.teamId); } },
        { label: 'Team Name', get: function (r) { return show(r.Teamname); } },
        { label: 'Event Name', get: function (r) { return show(r.Eventname); } },
        { label: 'Name', get: function (r) { return show(r.name); } },
        { label: 'Student Email', get: function (r) { return show(r.email); } },
        { label: 'Mobile', get: function (r) { return show(r.mobile); } },
        { label: 'Department', get: function (r) { return normBranch(r.Branch); } },
        { label: 'Gender', get: function (r) { return show(r.Gender); } },
        { label: 'Amount', get: function (r) { return show(r.amount); } },
        { label: 'Payment Status', get: function (r) { return show(r.TransStatus); } }
      ],
      actions: function (row, j, reload) {
        var cols = EDIT.filter(function (c) { return c in row; });
        return rowButtons('events', 'id', cols, row, reload).concat(
          row.teamId ? [h('button', { class: 'btn light sm', onclick: function () { viewTeams(row.Eventname); } }, 'Team')] : []);
      },
      extraButtons: all ? [] : [h('button', { class: 'btn gold', onclick: function () { viewTeams(ev); } }, 'Manage teams')],
      downloads: function (st) {
        return [
          { label: 'Download Excel', cls: 'green', fn: function () { downloadExcel('event_export', 'event=' + encodeURIComponent(ev) + '&status=' + st.status, all ? 'All_Events' : ev); } },
          { label: 'Download CSV', cls: 'light', fn: function () { downloadCsv('event_export', 'event=' + encodeURIComponent(ev) + '&status=' + st.status, all ? 'All_Events' : ev); } }
        ];
      }
    });
  }

  var USER_COLS = {
    gmrit: [['username', 'Student Name'], ['jntu', 'JNTU NO'], ['email', 'Email'], ['mobile', 'Mobile'], ['term', 'Term'], ['branch', 'Branch'], ['gender', 'Gender'], ['live_timestamp', 'Time Stamp']],
    non_gmrit: [['username', 'Student Name'], ['stepcone_id', 'Stepcone Id'], ['clg_name', 'College Name'], ['email', 'Email'], ['mobile', 'Mobile'], ['term', 'Term'], ['branch', 'Branch'], ['gender', 'Gender'], ['accomodation', 'Accomodation'], ['paid_amount', 'Amount Paid'], ['TransStatus', 'Trans. Status'], ['TransId', 'Trans. Id'], ['live_timestamp', 'Time Stamp']]
  };
  function viewUsers(table, label) {
    listView({
      title: label,
      searchPlaceholder: 'Search name, email, mobile…',
      fetch: function (st) { return api('rows', { query: 'table=' + table + '&page=' + st.page + '&limit=' + PER_PAGE + '&q=' + encodeURIComponent(st.q) }); },
      totals: function (j) { return ['Number of Students: ' + j.total]; },
      columns: function (j) {
        return USER_COLS[table].filter(function (c) { return j.columns.indexOf(c[0]) >= 0; }).map(function (c) {
          var k = c[0];
          return { label: c[1], get: function (r) {
            if (k === 'live_timestamp') return stamp(r[k]);
            if (k === 'term') return 'term-' + show(r[k]);
            if (k === 'accomodation') return r[k] == 1 ? 'Registered' : r[k] == 0 ? 'not Registered' : show(r[k]);
            return show(r[k]);
          } };
        });
      },
      actions: function (row, j, reload) { return j.editable ? rowButtons(table, j.pk, j.columns, row, reload) : []; },
      downloads: function () {
        return [
          { label: 'Download Excel', cls: 'green', fn: function () { downloadExcel('export', 'table=' + table, label); } },
          { label: 'Download CSV', cls: 'light', fn: function () { downloadCsv('export', 'table=' + table, label); } }
        ];
      }
    });
  }

  function viewTable(name) {
    listView({
      title: name,
      searchPlaceholder: 'Search…',
      fetch: function (st) { return api('rows', { query: 'table=' + encodeURIComponent(name) + '&page=' + st.page + '&limit=' + PER_PAGE + '&q=' + encodeURIComponent(st.q) }); },
      totals: function (j) { return ['Total records: ' + j.total + (j.editable ? '' : ' (read-only: no primary key)')]; },
      columns: function (j) { return j.columns.map(function (c) { return { label: c, wrap: true, get: function (r) { return r[c] == null ? '—' : String(r[c]); } }; }); },
      actions: function (row, j, reload) { return j.editable ? rowButtons(name, j.pk, j.columns, row, reload) : []; },
      downloads: function () {
        return [
          { label: 'Download Excel', cls: 'green', fn: function () { downloadExcel('export', 'table=' + encodeURIComponent(name), name); } },
          { label: 'Download CSV', cls: 'light', fn: function () { downloadCsv('export', 'table=' + encodeURIComponent(name), name); } }
        ];
      }
    });
  }

  function viewBulk() {
    listView({
      title: 'Bulk Registrations (College Referrals)',
      searchPlaceholder: 'Search college, faculty, txn id…',
      fetch: function (st) { return api('bulk_list', { query: 'page=' + st.page + '&limit=' + PER_PAGE + '&q=' + encodeURIComponent(st.q) }); },
      totals: function (j) { return ['Total bulk registrations: ' + j.total]; },
      columns: [
        { label: 'Date', get: function (r) { return show(r.reg_date); } },
        { label: 'Txn ID', get: function (r) { return show(r.txnid); } },
        { label: 'College', wrap: true, get: function (r) { return show(r.college); } },
        { label: 'Faculty', wrap: true, get: function (r) { return show(r.faculty); } },
        { label: 'Mobile', get: function (r) { var m = String(r.faculty || '').match(/(?:\+?91[\s-]?)?([6-9]\d{9})\b/); return m ? m[1] : 'N/A'; } },
        { label: 'Package', get: function (r) { return show(r.package); } },
        { label: 'Amount', get: function (r) { return show(r.amount_paid); } },
        { label: 'Count', get: function (r) { return show(r.student_count); } },
        { label: 'Status', get: function (r) { return show(r.status); } }
      ],
      actions: function (row, j, reload) {
        return [
          h('button', { class: 'btn blue sm', onclick: function () { bulkSheet(row.id, reload); } }, 'Open / Edit'),
          h('button', { class: 'btn red sm', onclick: function () {
            if (!confirm('Delete this bulk registration permanently?\n\n' + (row.college || row.txnid) + '\n\nThis cannot be undone.')) return;
            api('bulk_delete', { body: { id: row.id } }).then(function () { toast('Deleted'); reload(); }).catch(failSoft);
          } }, 'Delete')
        ];
      },
      downloads: function () {
        return [
          { label: 'Download Bulk Excel', cls: 'green', fn: function () { downloadExcel('bulk_export', '', 'Bulk_Registrations'); } },
          { label: 'Download CSV', cls: 'light', fn: function () { downloadCsv('bulk_export', '', 'Bulk_Registrations'); } }
        ];
      }
    });
  }

  function viewDeptCounts() {
    var title = 'Departmental Event Count';
    var holder = h('div', {}, h('p', { class: 'muted', style: 'text-align:center' }, 'Loading data, please wait…'));
    var totals = h('div', { class: 'totals' });
    var rowsData = [];
    var dls = [h('button', { class: 'btn green', onclick: function () {
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsData.map(function (r, i) { return { 'S.No': i + 1, Department: r.dept, Category: r.cat, 'Event Name': r.name, 'Total Participants': r.p, 'Total Teams': r.t, Internal: r.i, External: r.e }; })), 'Departmental Count');
      workbookToFile(wb, 'Departmental_Event_Count').catch(failSoft);
    } }, 'Download Excel')];
    if (!native) dls.unshift(h('button', { class: 'btn blue', onclick: function () { downloadPdf(title); } }, 'Download PDF'));
    setMain(h('div', {}, [h('h1', {}, title), totals, holder, h('div', { class: 'dl' }, dls)]));
    function reload() {
      Promise.all([loadLiveEvents(), api('events_summary')]).then(function (pair) {
        var evData = pair[0];
        var j = pair[1];
        var by = {};
        (j.events || []).forEach(function (e) { by[normEv(e.name)] = e; });
        var matched = {};
        rowsData = [];
        ((evData && evData.events) || []).forEach(function (c) {
          var cLabel = catLabel(c.eventType).replace(/ Events$/, '');
          (c.departments || []).forEach(function (d) {
            (d.events || []).forEach(function (e) {
              var k = normEv(e.name);
              matched[k] = true;
              var s = by[k] || {};
              rowsData.push({ dept: d.dept, cat: cLabel, name: e.name, p: +s.paid || 0, t: +s.paid_teams || 0, i: +s.paid_internal || 0, e: +s.paid_external || 0 });
            });
          });
        });
        // Include any live DB event not listed in catalog
        (j.events || []).forEach(function (s) {
          var k = normEv(s.name);
          if (matched[k]) return;
          rowsData.push({ dept: 'UNLISTED', cat: 'Live DB', name: s.name, p: +s.paid || 0, t: +s.paid_teams || 0, i: +s.paid_internal || 0, e: +s.paid_external || 0 });
        });
        var uniq = {}, totP = 0, totT = 0;
        rowsData.forEach(function (r) { uniq[r.dept] = 1; totP += r.p; totT += r.t; });
        totals.replaceChildren(
          h('h4', {}, 'Total Departments: ' + Object.keys(uniq).length),
          h('h4', {}, 'Total Paid Participants: ' + totP),
          h('h4', {}, 'Total Paid Teams: ' + totT)
        );
        holder.replaceChildren(dataTable([
          { label: 'Department', get: function (r) { return r.dept; } },
          { label: 'Category', get: function (r) { return r.cat; } },
          { label: 'Event Name', wrap: true, get: function (r) { return r.name; } },
          { label: 'Total Participants', get: function (r) { return r.p; } }, { label: 'Total Teams', get: function (r) { return r.t; } },
          { label: 'Internal', get: function (r) { return r.i; } }, { label: 'External', get: function (r) { return r.e; } }], rowsData, 0, null));
      }).catch(function (e) { holder.replaceChildren(h('div', { class: 'err' }, e.message)); });
    }
    state.refresh = reload; reload();
  }

  // ---------- teams ----------
  function viewTeams(eventName) {
    var st = { page: 1, q: '' };
    var q = h('input', { type: 'search', placeholder: 'Search team, name, email…', 'aria-label': 'Search' });
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { st.q = q.value.trim(); st.page = 1; reload(); } });
    var results = h('div', {});
    setMain(h('div', {}, [h('h1', {}, eventName + ' · teams'),
      h('div', { class: 'toolbar' }, [q, h('button', { class: 'btn light', onclick: function () { viewParticipants(eventName); } }, '‹ Participants')]), results]));
    function reload() {
      results.replaceChildren(h('p', { class: 'muted', style: 'text-align:center' }, 'Loading…'));
      api('teams', { query: 'event=' + encodeURIComponent(eventName) + '&page=' + st.page + '&limit=15&q=' + encodeURIComponent(st.q) }).then(function (j) {
        var pages = Math.max(1, Math.ceil(j.total / j.limit));
        results.replaceChildren(
          h('p', { class: 'totals' }, j.total + ' team' + (j.total === 1 ? '' : 's') + ' · click Manage to edit'),
          h('div', { class: 'tablewrap' }, h('table', { id: 'tbl' }, [
            h('thead', {}, h('tr', {}, ['Team Id', 'Team Name', 'Payment Status', 'Members', ''].map(function (t) { return h('th', {}, t); }))),
            h('tbody', {}, j.teams.length ? j.teams.map(function (t) {
              return h('tr', {}, [h('td', {}, t.teamId), h('td', {}, show(t.Teamname)), h('td', {}, show(t.TransStatus)),
                h('td', { class: 'wrap' }, t.members.map(function (m) { return m.name + (m.mobile ? ' (' + m.mobile + ')' : ''); }).join(', ')),
                h('td', { class: 'noprint' }, h('button', { class: 'btn blue sm', onclick: function () { teamSheet(eventName, t, reload); } }, 'Manage'))]);
            }) : [h('tr', {}, h('td', { colspan: 5, class: 'empty' }, 'No teams found'))])])),
          h('div', { class: 'pager' }, [
            h('button', { class: 'btn light sm', disabled: st.page <= 1, onclick: function () { st.page--; reload(); } }, '‹ Prev'),
            h('span', { class: 'muted' }, 'Page ' + j.page + ' of ' + pages),
            h('button', { class: 'btn light sm', disabled: st.page >= pages, onclick: function () { st.page++; reload(); } }, 'Next ›')]));
      }).catch(function (e) { results.replaceChildren(h('div', { class: 'err' }, e.message)); });
    }
    state.refresh = reload; reload();
  }

  function teamSheet(eventName, team, reload) {
    var err = errBox(), fields = {}, body = h('div', {}), bg;
    [['Teamname', 'Team name', team.Teamname], ['TransStatus', 'Payment status', team.TransStatus]].forEach(function (f) {
      var el = h('input', { type: 'text', id: 't_' + f[0] }); el.value = f[2] == null ? '' : String(f[2]); fields[f[0]] = { el: el, orig: el.value };
      body.appendChild(h('label', { for: 't_' + f[0] }, f[1])); body.appendChild(el);
    });
    body.appendChild(h('p', { class: 'muted' }, 'Name and status are applied to every member of the team.'));
    body.appendChild(h('h2', { style: 'font-size:1rem;margin-top:14px' }, 'Members'));
    function done(msg) { bg.remove(); toast(msg); reload(); }
    team.members.forEach(function (m) {
      body.appendChild(h('div', { class: 'card' }, h('div', { class: 'between' }, [
        h('div', {}, [h('div', {}, m.name), h('div', { class: 'muted' }, m.email + (m.mobile ? ' · ' + m.mobile : ''))]),
        h('button', { class: 'btn red sm', 'aria-label': 'Remove ' + m.name, onclick: function () {
          if (!confirm('Remove ' + m.name + ' from this team?')) return;
          api('team_remove_member', { body: { id: m.id } }).then(function () { done('Member removed'); }).catch(function (e) { showErr(err, e.message); });
        } }, 'Remove')])));
    });
    var addIn = h('input', { type: 'email', placeholder: 'Registered email to add', 'aria-label': 'Email of member to add' });
    body.appendChild(h('div', { class: 'toolbar' }, [addIn, h('button', { class: 'btn light', onclick: function () {
      if (!addIn.value.trim()) return;
      api('team_add_member', { body: { teamId: team.teamId, email: addIn.value.trim() } }).then(function () { done('Member added'); }).catch(function (e) { showErr(err, e.message); });
    } }, 'Add member')]));
    body.appendChild(err);
    var save = h('button', { class: 'btn blue', onclick: function () {
      var changed = {};
      Object.keys(fields).forEach(function (k) { if (fields[k].el.value !== fields[k].orig) changed[k] = fields[k].el.value; });
      if (!Object.keys(changed).length) { bg.remove(); return; }
      api('team_update', { body: { teamId: team.teamId, fields: changed } }).then(function () { done('Team saved'); }).catch(function (e) { showErr(err, e.message); });
    } }, 'Save team');
    var del = h('button', { class: 'btn red', onclick: function () {
      if (!confirm('Delete the whole team "' + (team.Teamname || team.teamId) + '" and all ' + team.members.length + ' registration row(s)?\n\nThis cannot be undone.')) return;
      api('team_delete', { body: { teamId: team.teamId } }).then(function () { done('Team deleted'); }).catch(function (e) { showErr(err, e.message); });
    } }, 'Delete team');
    body.appendChild(h('div', { class: 'btnrow' }, [save, del]));
    bg = sheet('Team ' + team.teamId, body);
  }

  // ---------- bulk registration editor ----------
  function bulkSheet(id, reload) {
    api('bulk_get', { query: 'id=' + encodeURIComponent(id) }).then(function (j) {
      var b = j.bulk, err = errBox(), fields = {}, body = h('div', {}), bg;
      body.appendChild(h('p', { class: 'muted' }, 'Transaction ' + b.txnid + ' · ' + b.reg_date));
      [['college', 'College'], ['faculty', 'Faculty'], ['package', 'Package'], ['amount_paid', 'Amount paid'], ['status', 'Status']].forEach(function (f) {
        if (!(f[0] in b)) return;
        var el = h('input', { type: 'text', id: 'b_' + f[0] }); el.value = b[f[0]] == null ? '' : String(b[f[0]]); fields[f[0]] = { el: el, orig: el.value };
        body.appendChild(h('label', { for: 'b_' + f[0] }, f[1])); body.appendChild(el);
      });
      var students = j.students.map(function (s) { return Object.assign({}, s); });
      var keys = []; students.forEach(function (s) { Object.keys(s).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); }); });
      if (!keys.length) keys = ['name', 'email', 'mobile'];
      var listBox = h('div', {}), touched = false;
      function drawStudents() {
        listBox.replaceChildren.apply(listBox, students.map(function (s, i) {
          return h('div', { class: 'card' }, [h('div', { class: 'between' }, [h('strong', {}, 'Student ' + (i + 1)),
            h('button', { class: 'btn red sm', onclick: function () { students.splice(i, 1); touched = true; drawStudents(); } }, 'Remove')])]
            .concat(keys.map(function (k) {
              var el = h('input', { type: 'text', 'aria-label': k + ' of student ' + (i + 1) }); el.value = s[k] == null ? '' : String(s[k]);
              el.addEventListener('input', function () { s[k] = el.value; touched = true; });
              return h('div', {}, [h('label', {}, k), el]);
            })));
        }));
      }
      drawStudents();
      body.appendChild(h('h2', { style: 'font-size:1rem;margin-top:14px' }, 'Students (' + j.students.length + ')'));
      if (!j.students_valid) body.appendChild(h('div', { class: 'err' }, 'The stored student list could not be read, so it is not editable here.'));
      body.appendChild(h('div', { class: 'note' }, 'If the payment was already successful, these students were also created as normal users. Edit those under All data tables → non_gmrit if needed.'));
      body.appendChild(listBox);
      body.appendChild(h('button', { class: 'btn light', style: 'margin-top:6px', disabled: !j.students_valid, onclick: function () {
        var o = {}; keys.forEach(function (k) { o[k] = ''; }); students.push(o); touched = true; drawStudents();
      } }, '+ Add student'));
      body.appendChild(err);
      var save = h('button', { class: 'btn blue', onclick: function () {
        var payload = { id: id, fields: {} };
        Object.keys(fields).forEach(function (k) { if (fields[k].el.value !== fields[k].orig) payload.fields[k] = fields[k].el.value; });
        if (touched && j.students_valid) payload.students = students;
        if (!Object.keys(payload.fields).length && !payload.students) { bg.remove(); return; }
        api('bulk_save', { body: payload }).then(function () { bg.remove(); toast('Saved'); reload(); }).catch(function (e) { showErr(err, e.message); });
      } }, 'Save');
      var dl = h('button', { class: 'btn green', onclick: function () { downloadExcel('bulk_export', 'id=' + encodeURIComponent(id), 'Bulk_' + b.txnid); } }, 'Excel');
      var del = h('button', { class: 'btn red', onclick: function () {
        if (!confirm('Delete this bulk registration permanently?\n\n' + (b.college || b.txnid) + '\n\nThis cannot be undone.')) return;
        api('bulk_delete', { body: { id: id } }).then(function () { bg.remove(); toast('Deleted'); reload(); }).catch(function (e) { showErr(err, e.message); });
      } }, 'Delete');
      body.appendChild(h('div', { class: 'btnrow' }, [save, dl, del]));
      bg = sheet(b.college || 'Bulk registration', body);
    }).catch(function (e) { toast(e.message); });
  }

  if (state.site && state.token) boot(); else showLogin();
})();
