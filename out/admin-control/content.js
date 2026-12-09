/* Stepcone Content Editor: change any event detail, price, or about-page entry on the live website.
   Saves to the server (admin_api content actions); the public site picks the change up on its next load. */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var qs = new URLSearchParams(location.search);
  var siteParam = qs.get('site') || '';
  var local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(siteParam);
  var SITE = local ? siteParam + '/stepcone' : (location.origin + location.pathname.split('/admin-control/')[0]);
  var API = SITE + '/stepcone_backend/admin_api/index.php';

  function load(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }

  var SETS = {
    events: { label: 'Events', file: 'events' },
    siteConfig: { label: 'Theme & Controls', file: 'siteConfig' },
    aboutTeam: { label: 'Crew & Reps', file: 'aboutTeam' },
    aboutDev: { label: 'Developers', file: 'aboutDev' }
  };
  var DEPT_OPTIONS = [
    'CSE/IT/AI&ML/AI&DS', 'CSE', 'IT', 'AIML', 'ECE', 'EEE', 'MECH', 'CIVIL', 'Central', 'General'
  ];
  var S = { token: load('token'), tab: 'events', set: 'events', data: null, rev: 'none', custom: false, dirty: false, sel: null, q: '' };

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
  var tt;
  function toast(m) { var t = document.getElementById('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('show'); }, 3200); }

  function api(action, opts) {
    opts = opts || {};
    var url = API + '?action=' + encodeURIComponent(action) + (opts.query ? '&' + opts.query : '');
    var init = { method: opts.body ? 'POST' : 'GET', headers: { 'X-Admin-Token': S.token } };
    if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(url, init).then(function (r) {
      return r.text().then(function (txt) {
        var j; try { j = JSON.parse(txt); } catch (e) { throw new Error('Unexpected reply from server (' + r.status + ')'); }
        if (r.status === 401 && action !== 'login') { signOut(); throw new Error('Session expired. Sign in again.'); }
        if (!j.ok) throw new Error(j.error || 'Request failed');
        return j;
      });
    }, function () { throw new Error('Cannot reach the server.'); });
  }
  function signOut() { S.token = ''; drop('token'); showLogin(); }

  window.addEventListener('beforeunload', function (e) { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- login ----------
  function showLogin(msg) {
    var u = h('input', { type: 'text', id: 'u', autocomplete: 'username', autocapitalize: 'none', required: true });
    var p = h('input', { type: 'password', id: 'p', autocomplete: 'current-password', required: true });
    var err = h('div', { class: 'err', hidden: !msg }, msg || '');
    var btn = h('button', { class: 'btn blue', type: 'submit', style: 'width:100%;margin-top:16px' }, 'Sign in');
    app.replaceChildren(h('div', { class: 'loginwrap' }, h('form', { class: 'logincard', onsubmit: function (e) {
      e.preventDefault(); btn.disabled = true; err.hidden = true;
      api('login', { body: { email: u.value, password: p.value } }).then(function (j) {
        S.token = j.token; save('token', j.token); boot();
      }).catch(function (x) { err.hidden = false; err.textContent = x.message; btn.disabled = false; });
    } }, [
      h('img', { src: 'logo.png', alt: '' }), h('h2', {}, 'Content Editor'),
      h('p', { class: 'muted', style: 'text-align:center;margin:0 0 6px' }, 'Events, prices and pages of the website'),
      h('label', { for: 'u' }, 'Username'), u, h('label', { for: 'p' }, 'Password'), p, err, btn
    ])));
  }

  // ---------- load / save ----------
  function bundled(file) { return fetch(SITE + '/Assets/' + file + '.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('no bundled copy'); return r.json(); }); }
  function loadSet(name) {
    S.set = name; S.data = null; S.sel = null; S.dirty = false;
    render();
    return api('content_get', { query: 'name=' + name }).then(function (j) {
      S.rev = j.rev; S.custom = j.custom;
      if (j.data) return j.data;
      return bundled(SETS[name].file); // no edits yet: start from what the site ships with
    }).then(function (d) { S.data = d; render(); }).catch(function (e) { toast(e.message); S.data = false; render(); });
  }
  function doSave() {
    if (!S.data) return;
    api('content_save', { body: { name: S.set, data: S.data, rev: S.rev } }).then(function (j) {
      S.rev = j.rev; S.custom = true; S.dirty = false; toast('Saved. The website shows this on its next page load.'); render();
    }).catch(function (e) { toast(e.message); });
  }
  function doReset() {
    if (!confirm('Discard ALL edits to "' + SETS[S.set].label + '" and go back to the data built into the website? (A backup is kept on the server.)')) return;
    api('content_reset', { body: { name: S.set } }).then(function () { toast('Reset to the built-in data'); loadSet(S.set); }).catch(function (e) { toast(e.message); });
  }
  function doHistory() {
    api('content_history', { query: 'name=' + S.set }).then(function (j) {
      if (!j.versions.length) { toast('No earlier versions yet'); return; }
      var sel = h('select', {}, j.versions.map(function (v) { return h('option', { value: v }, v.replace(/^.*-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)\.json$/, '$3-$2-$1 $4:$5:$6')); }));
      var bg = h('div', { class: 'sheet-bg' }, h('div', { class: 'sheet' }, [
        h('h2', {}, 'Restore an earlier version'), h('label', {}, 'Saved at (server time)'), sel,
        h('div', { class: 'btnrow' }, [
          h('button', { class: 'btn light', onclick: function () { bg.remove(); } }, 'Cancel'),
          h('button', { class: 'btn blue', onclick: function () {
            api('content_restore', { body: { name: S.set, file: sel.value } }).then(function () { bg.remove(); toast('Version restored'); loadSet(S.set); }).catch(function (e) { toast(e.message); });
          } }, 'Restore')
        ])
      ]));
      document.body.appendChild(bg);
    }).catch(function (e) { toast(e.message); });
  }
  function touch() { if (!S.dirty) { S.dirty = true; var d = document.getElementById('dirty'); if (d) d.hidden = false; } }

  // ---------- generic editor (any JSON value) ----------
  function blank(v) {
    if (Array.isArray(v)) return [];
    if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = blank(v[k]); }); return o; }
    if (typeof v === 'number') return 0;
    if (typeof v === 'boolean') return false;
    return '';
  }
  function niceKey(k) { return String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }); }

  function field(box, key, label, rerender) {
    var v = box[key];
    if (Array.isArray(v)) return listEditor(box, key, label, rerender);
    if (v && typeof v === 'object') return objEditor(box, key, label, rerender);
    var wrap = h('div', { class: 'ed-field' });
    if (typeof v === 'boolean') {
      wrap.appendChild(h('label', { class: 'ed-check' }, [h('input', { type: 'checkbox', checked: v, onchange: function (e) { box[key] = e.target.checked; touch(); } }), label]));
      return wrap;
    }
    var id = 'f' + Math.random().toString(36).slice(2, 8);
    wrap.appendChild(h('label', { for: id }, label));
    if (key === 'dept') {
      var curDept = v == null ? '' : String(v);
      var opts = DEPT_OPTIONS.slice();
      if (curDept && opts.indexOf(curDept) < 0) opts.unshift(curDept);
      var selDept = h('select', { id: id }, opts.map(function (d) { return h('option', { value: d }, d); }));
      selDept.value = curDept || opts[0];
      selDept.addEventListener('change', function () { box[key] = selDept.value; touch(); });
      wrap.appendChild(selDept);
      return wrap;
    }
    if (/^(posterColor|accentColor|primary|secondary|accent)$/i.test(key)) {
      var colorWrap = h('div', { style: 'display:flex;gap:8px;align-items:center' });
      var picker = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(String(v || '')) ? v : '#2563eb', style: 'width:52px;height:38px;padding:2px' });
      var txt = h('input', { id: id, type: 'text', placeholder: '#2563eb (optional)', value: v == null ? '' : String(v), style: 'flex:1' });
      picker.addEventListener('input', function () { txt.value = picker.value; box[key] = picker.value; touch(); });
      txt.addEventListener('input', function () {
        box[key] = txt.value.trim();
        if (/^#[0-9a-f]{6}$/i.test(txt.value.trim())) picker.value = txt.value.trim();
        touch();
      });
      colorWrap.appendChild(picker); colorWrap.appendChild(txt);
      wrap.appendChild(colorWrap);
      return wrap;
    }
    var long = typeof v === 'string' && (v.length > 90 || v.indexOf('\n') >= 0);
    var num = typeof v === 'number';
    var el = long ? h('textarea', { id: id }) : h('input', { id: id, type: num ? 'number' : 'text', step: num ? 'any' : null });
    el.value = v == null ? '' : v;
    el.addEventListener('input', function () {
      box[key] = num ? (el.value === '' ? 0 : Number(el.value)) : el.value; touch();
    });
    wrap.appendChild(el);
    return wrap;
  }
  function objEditor(parent, key, label, rerender) {
    var o = parent[key];
    var g = h('div', { class: 'ed-group' });
    var head = h('div', { class: 'ed-head' }, [h('span', {}, label), h('button', { class: 'btn light sm', type: 'button', onclick: function () {
      var k = prompt('Name of the new field (no spaces, e.g. venue):'); if (!k) return;
      k = k.trim(); if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) || (k in o)) { toast('Invalid or duplicate field name'); return; }
      o[k] = ''; touch(); rerender();
    } }, '+ Field')]);
    g.appendChild(head);
    Object.keys(o).forEach(function (k) { g.appendChild(field(o, k, niceKey(k), rerender)); });
    return g;
  }
  // what one new entry of an empty list looks like (an empty list has nothing to copy the shape from)
  var SAMPLE_ITEMS = {
    facultyCoordinators: { name: '', details: '' },
    studentCoordinators: { name: '', details: '' },
    externalJudges: { name: '', details: '' },
    rounds: { name: '', details: '' },
    facultyRepresentatives: { id: 1, name: '', dept: 'CSE', designation: 'Faculty Representative', role: '', mail: '', image: '', lead: false },
    studentRepresentatives: { id: 1, name: '', dept: 'CSE', year: '3rd Year', phone: '', designation: 'Student Representative', image: '', lead: false }
  };
  // a brand new event, used when the list has no event to copy from
  var NEW_EVENT = {
    id: 0, dept: '', name: 'New event', poster: '', posterColor: '', ruleBook: '', description: '',
    teamSize: 1, registrationFee: '0', firstPrize: '', secondPrize: '', date: '', duration: '', venue: '',
    facultyCoordinators: [], studentCoordinators: [], rounds: [], eventGuidelines: [], requirements: [], judgingCriteria: []
  };

  function listEditor(parent, key, label, rerender) {
    var arr = parent[key];
    var g = h('div', { class: 'ed-group' });
    g.appendChild(h('div', { class: 'ed-head' }, [h('span', {}, label + ' (' + arr.length + ')'), h('button', { class: 'btn light sm', type: 'button', onclick: function () {
      arr.push(blank(arr.length ? arr[0] : (SAMPLE_ITEMS[key] !== undefined ? SAMPLE_ITEMS[key] : '')));
      touch(); rerender();
    } }, '+ Add')]));
    arr.forEach(function (item, i) {
      var rm = h('button', { class: 'btn red sm', type: 'button', 'aria-label': 'Remove item ' + (i + 1), onclick: function () { arr.splice(i, 1); touch(); rerender(); } }, '✕');
      if (item && typeof item === 'object') {
        var it = h('div', { class: 'ed-item' }, [h('div', { class: 'between' }, [h('span', { class: 'muted' }, '#' + (i + 1)), rm])]);
        Object.keys(item).forEach(function (k) { it.appendChild(field(item, k, niceKey(k), rerender)); });
        if (!Array.isArray(item)) { /* nested objects handled by field() */ }
        g.appendChild(it);
      } else {
        var inp = h('input', { type: typeof item === 'number' ? 'number' : 'text', 'aria-label': label + ' ' + (i + 1) });
        inp.value = item == null ? '' : item;
        inp.addEventListener('input', function () { arr[i] = typeof item === 'number' ? Number(inp.value || 0) : inp.value; touch(); });
        g.appendChild(h('div', { class: 'ed-row' }, [inp, rm]));
      }
    });
    return g;
  }

  // ---------- events helpers ----------
  function allEvents() {
    var out = [];
    ((S.data && S.data.events) || []).forEach(function (cat) {
      (cat.departments || []).forEach(function (d) { (d.events || []).forEach(function (e, i) { out.push({ cat: cat, dept: d, ev: e, i: i }); }); });
    });
    return out;
  }
  function nextId() { return allEvents().reduce(function (m, x) { return Math.max(m, Number(x.ev.id) || 0); }, 0) + 1; }

  // ---------- views ----------
  function render() {
    var tabs = h('div', { class: 'tabs' }, [
      ['events', 'Events'], ['prices', 'Prices'], ['siteConfig', 'Theme & Controls'], ['aboutTeam', 'Crew & Reps'], ['aboutDev', 'Developers'], ['raw', 'Raw JSON']
    ].map(function (t) {
      return h('button', { class: 'btn light' + (S.tab === t[0] ? ' active' : ''), style: S.tab === t[0] ? 'background:#000;color:#fff' : '', onclick: function () {
        if (S.dirty && !confirm('You have unsaved changes. Leave without saving?')) return;
        S.tab = t[0];
        var set = t[0] === 'raw' ? S.set : (t[0] === 'prices' ? 'events' : t[0]);
        if (set !== S.set || !S.data) loadSet(set); else render();
      } }, t[1]);
    }));
    var main = h('div', { class: 'main', style: 'position:absolute;inset:0' });
    var body;
    if (S.data === null) body = h('p', { class: 'muted' }, 'Loading…');
    else if (S.data === false) body = h('p', { class: 'err' }, 'Could not load this content.');
    else if (S.tab === 'prices') body = pricesView();
    else if (S.tab === 'raw') body = rawView();
    else if (S.tab === 'events') body = eventsView();
    else body = simpleView();

    var bar = h('div', { class: 'savebar' }, [
      h('button', { class: 'btn green', onclick: doSave, disabled: !S.data }, 'Save to website'),
      h('span', { class: 'dirty', id: 'dirty', hidden: !S.dirty }, 'Unsaved changes'),
      h('span', { class: 'muted' }, S.custom ? 'Website is using your edits' : 'No edits saved yet (website uses built-in data)'),
      h('span', { style: 'flex:1' }),
      h('button', { class: 'btn light sm', onclick: doHistory }, 'History'),
      h('button', { class: 'btn light sm', onclick: doReset }, 'Reset to built-in')
    ]);
    main.appendChild(h('h1', {}, 'Website content: ' + (S.tab === 'prices' ? 'Prices' : SETS[S.set].label)));
    main.appendChild(tabs); main.appendChild(body); main.appendChild(bar);
    app.replaceChildren(
      h('div', { class: 'topbar' }, [h('img', { src: 'logo.png', alt: '' }), h('span', { class: 'brand' }, 'STEPCONE CONTENT'), h('span', { class: 'spacer' }),
        h('a', { class: 'tbtn', href: './', style: 'display:inline-flex;align-items:center;text-decoration:none', 'aria-label': 'Open the Control Centre' }, 'Control Centre'),
        h('button', { class: 'tbtn', onclick: function () { if (!S.dirty || confirm('Sign out and lose unsaved changes?')) signOut(); } }, 'Sign out')]),
      h('div', { class: 'layout' }, h('div', { style: 'position:relative;flex:1;min-width:0' }, main))
    );
  }

  function eventsView() {
    var list = allEvents();
    var q = S.q.toLowerCase();
    var side = h('div', { style: 'display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start' });
    var left = h('div', { style: 'flex:1 1 260px;max-width:340px;min-width:240px' });
    var search = h('input', { type: 'search', placeholder: 'Search events…', value: S.q, 'aria-label': 'Search events' });
    search.addEventListener('input', function () { S.q = search.value; var pos = search.selectionStart; render(); var n = document.querySelector('input[type=search]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
    left.appendChild(search);
    var shown = list.filter(function (x) { return !q || (x.ev.name + ' ' + x.dept.dept + ' ' + x.cat.eventType).toLowerCase().indexOf(q) >= 0; });
    var box = h('div', { style: 'margin-top:8px;max-height:60vh;overflow:auto;border:1px solid var(--line);border-radius:6px' });
    shown.forEach(function (x) {
      box.appendChild(h('button', { class: 'sitem' + (S.sel === x.ev ? ' active' : ''), style: 'color:#212529;border-bottom:1px solid #eee;border-radius:0', onclick: function () { S.sel = x.ev; render(); } },
        [x.ev.name, h('br'), h('small', {}, x.cat.eventType + ' · ' + x.dept.dept + ' · ₹' + (x.ev.registrationFee == null ? '-' : x.ev.registrationFee))]));
    });
    if (!shown.length) box.appendChild(h('div', { class: 'empty' }, 'No events found'));
    left.appendChild(box);
    left.appendChild(h('button', { class: 'btn blue', style: 'margin-top:8px;width:100%', onclick: addEvent }, '+ Add new event'));
    var right = h('div', { style: 'flex:3 1 380px;min-width:0' });
    var cur = list.filter(function (x) { return x.ev === S.sel; })[0];
    if (!cur) right.appendChild(h('p', { class: 'muted' }, 'Pick an event on the left to edit every detail: name, fee, dates, rules, prizes, coordinators and more.'));
    else {
      right.appendChild(h('div', { class: 'between' }, [h('h2', { style: 'margin:0' }, cur.ev.name), h('button', { class: 'btn red sm', onclick: function () { delEvent(cur); } }, 'Delete event')]));
      var catId = 'cat' + Math.random().toString(36).slice(2, 8);
      var catSel = h('select', { id: catId }, CATEGORY_CHOICES.map(function (c) { return h('option', { value: c[0] }, c[1]); }));
      catSel.value = cur.cat.eventType;
      catSel.addEventListener('change', function () { moveEvent(cur, catSel.value); });
      right.appendChild(h('div', { class: 'ed-field' }, [h('label', { for: catId }, 'Category (where it appears on the website)'), catSel]));
      Object.keys(cur.ev).forEach(function (k) { right.appendChild(field(cur.ev, k, niceKey(k), render)); });
    }
    side.appendChild(left); side.appendChild(right);
    return side;
  }
  function addEvent() {
    var list = allEvents();
    if (!list.length) {
      // nothing to copy from: start from the template in the first category (and department) that exists
      var cats = (S.data && S.data.events) || [];
      if (!cats.length) { toast('No category to add to'); return; }
      var cat = cats[0];
      if (!cat.departments) cat.departments = [];
      if (!cat.departments.length) cat.departments.push({ dept: 'General', events: [] });
      var dep = cat.departments[0];
      if (!dep.events) dep.events = [];
      var first = JSON.parse(JSON.stringify(NEW_EVENT)); first.id = nextId(); first.dept = dep.dept;
      dep.events.push(first); S.sel = first; touch(); render();
      toast('Added to ' + cat.eventType + ' / ' + dep.dept + '. Fill it in, then Save.');
      return;
    }
    var base = S.sel ? list.filter(function (x) { return x.ev === S.sel; })[0] : list[0];
    base = base || list[0];
    var ne = blank(base.ev); ne.id = nextId(); ne.name = 'New event'; ne.dept = base.dept.dept || ne.dept;
    if ('registrationFee' in ne) ne.registrationFee = '0';
    base.dept.events.push(ne); S.sel = ne; touch(); render();
    toast('Added to ' + base.cat.eventType + ' / ' + base.dept.dept + '. Fill it in, then Save.');
  }
  var CATEGORY_CHOICES = [
    ['central', 'Central (open to everyone)'],
    ['signature', 'Signature (flagship events)'],
    ['frontline', 'Frontline (technical events)'],
    ['onsite', 'On-site (non-technical events)'],
    ['workshops', 'Workshops']
  ];
  // move an event into another category; its department group is created there if it does not exist yet
  function moveEvent(x, toType) {
    if (!S.data || x.cat.eventType === toType) return;
    var cats = S.data.events;
    var target = cats.filter(function (c) { return c.eventType === toType; })[0];
    if (!target) { target = { eventType: toType, departments: [] }; cats.push(target); }
    if (!target.departments) target.departments = [];
    var name = x.dept.dept || x.ev.dept || 'General';
    var dep = target.departments.filter(function (d) { return d.dept === name; })[0];
    if (!dep) { dep = { dept: name, events: [] }; target.departments.push(dep); }
    x.dept.events.splice(x.dept.events.indexOf(x.ev), 1);
    dep.events.push(x.ev);
    S.sel = x.ev; touch(); render();
    toast('Moved to ' + toType + ' / ' + name + '. Save to publish.');
  }
  function delEvent(x) {
    if (!confirm('Delete "' + x.ev.name + '" from the website? Existing registrations stay in the database.')) return;
    x.dept.events.splice(x.i, 1); S.sel = null; touch(); render();
  }

  function pricesView() {
    var list = allEvents();
    var tbody = h('tbody');
    var q = S.q.toLowerCase();
    var inputs = [];
    list.filter(function (x) { return !q || (x.ev.name + ' ' + x.dept.dept).toLowerCase().indexOf(q) >= 0; }).forEach(function (x) {
      var inp = h('input', { class: 'price-in', type: 'text', inputmode: 'decimal', 'aria-label': 'Fee for ' + x.ev.name });
      var isClosed = function () { return String(x.ev.registrationFee).toLowerCase() === 'closed'; };
      inp.value = x.ev.registrationFee == null ? '' : x.ev.registrationFee;
      inp.disabled = isClosed();
      inp.addEventListener('input', function () {
        var asNum = typeof x.ev.registrationFee === 'number';
        x.ev.registrationFee = asNum && /^\d+(\.\d+)?$/.test(inp.value) ? Number(inp.value) : String(inp.value === '' ? '0' : inp.value.trim()); touch();
      });
      var closed = h('input', { type: 'checkbox', 'aria-label': 'Registration closed for ' + x.ev.name });
      closed.checked = isClosed();
      closed.addEventListener('change', function () {
        S.lastFee = S.lastFee || {};
        if (closed.checked) {
          if (!isClosed()) S.lastFee[x.ev.name] = x.ev.registrationFee;
          x.ev.registrationFee = 'closed'; inp.value = 'closed'; inp.disabled = true;
        } else {
          var back = S.lastFee[x.ev.name];
          x.ev.registrationFee = back == null || String(back).toLowerCase() === 'closed' ? '0' : back;
          inp.value = x.ev.registrationFee; inp.disabled = false;
        }
        touch();
      });
      inputs.push({ x: x, inp: inp, closed: closed });
      tbody.appendChild(h('tr', {}, [h('td', { class: 'wrap' }, x.ev.name), h('td', {}, x.cat.eventType), h('td', { class: 'wrap' }, x.dept.dept), h('td', {}, inp), h('td', { style: 'text-align:center' }, closed)]));
    });
    var search = h('input', { type: 'search', placeholder: 'Filter by event or department…', value: S.q, 'aria-label': 'Filter prices' });
    search.addEventListener('input', function () { S.q = search.value; var pos = search.selectionStart; render(); var n = document.querySelector('input[type=search]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
    var all = h('input', { type: 'number', min: '0', placeholder: 'Set all shown to…', style: 'width:150px', 'aria-label': 'Set every shown fee' });
    var setAll = h('button', { class: 'btn gold sm', onclick: function () {
      if (all.value === '') return; inputs.forEach(function (o) { if (o.closed.checked) return; o.inp.value = all.value; o.inp.dispatchEvent(new Event('input')); });
    } }, 'Apply to shown');
    var openAllShown = h('button', { class: 'btn green sm', onclick: function () {
      inputs.forEach(function (o) { if (o.closed.checked) o.closed.click(); });
    } }, 'Open shown');
    var closeAllShown = h('button', { class: 'btn red sm', onclick: function () {
      inputs.forEach(function (o) { if (!o.closed.checked) o.closed.click(); });
    } }, 'Close shown');
    return h('div', {}, [
      h('div', { class: 'toolbar' }, [search, all, setAll, openAllShown, closeAllShown]),
      h('div', { class: 'note' }, 'Fees are in rupees. The registration form and the payment gateway use the fee saved here. Tick Closed to shut registration for an event (the website then shows it as closed and the payment is refused); untick to reopen it with its old fee.'),
      h('div', { class: 'tablewrap' }, h('table', { class: 'price-table' }, [h('thead', {}, h('tr', {}, ['Event', 'Category', 'Department', 'Fee (₹)', 'Closed'].map(function (t) { return h('th', {}, t); }))), tbody]))
    ]);
  }

  function simpleView() {
    var wrap = h('div', {});
    var d = S.data;
    var again = function () { render(); };
    if (S.set === 'siteConfig') {
      if (!d.theme) d.theme = { primary: '#2563eb', secondary: '#10b981', accent: '#f5c04a' };
      if (!d.registrationControls) d.registrationControls = { generalRegistrationOpen: true, centralOpen: true, closedCategories: [], closedDepartments: [] };
      if (!d.registrationPopup) d.registrationPopup = { enabled: true, title: 'Registrations Open', subtitle: '', showGeneralRegistration: true, featuredEvents: [] };
      wrap.appendChild(objEditor(d, 'theme', 'Central Colour Palette (#3)', again));
      wrap.appendChild(objEditor(d, 'registrationControls', 'Registration Controls — Central / Category / Department (#24)', again));
      wrap.appendChild(objEditor(d, 'registrationPopup', 'Available Registrations Auto-Popup (#25)', again));
      return wrap;
    }
    if (S.set === 'aboutTeam') {
      if (!Array.isArray(d.facultyConvenors)) d.facultyConvenors = [];
      if (!Array.isArray(d.facultyRepresentatives)) d.facultyRepresentatives = [];
      if (!Array.isArray(d.studentRepresentatives)) d.studentRepresentatives = [];
      wrap.appendChild(listEditor(d, 'facultyConvenors', 'Faculty Convenors', again));
      wrap.appendChild(listEditor(d, 'facultyRepresentatives', 'Faculty Representatives (#21)', again));
      wrap.appendChild(listEditor(d, 'studentRepresentatives', 'Student Representatives (#21)', again));
      return wrap;
    }
    var holder = { list: d };
    wrap.appendChild(listEditor(holder, 'list', 'Developers', again));
    return wrap;
  }

  function rawView() {
    var ta = h('textarea', { class: 'rawbox', spellcheck: 'false', 'aria-label': 'Raw JSON' });
    ta.value = JSON.stringify(S.data, null, 2);
    var sel = h('select', { style: 'width:auto', onchange: function (e) { if (S.dirty && !confirm('Discard unsaved changes?')) { e.target.value = S.set; return; } loadSet(e.target.value); } },
      Object.keys(SETS).map(function (k) { return h('option', { value: k, selected: k === S.set }, SETS[k].label); }));
    return h('div', {}, [
      h('div', { class: 'toolbar' }, [h('span', {}, 'Editing:'), sel,
        h('button', { class: 'btn blue sm', onclick: function () {
          try { S.data = JSON.parse(ta.value); } catch (e) { toast('Not valid JSON: ' + e.message); return; }
          touch(); toast('Applied. Press Save to publish.'); render();
        } }, 'Apply JSON')]),
      h('div', { class: 'note' }, 'For power edits. Every field of the page data is here; invalid structures are rejected by the server.'),
      ta
    ]);
  }

  function boot() {
    if (!S.token) { showLogin(); return; }
    api('status').then(function () { loadSet(S.tab === 'prices' || S.tab === 'raw' ? S.set : S.tab === 'events' ? 'events' : S.tab); }).catch(function (e) { showLogin(e.message); });
  }
  boot();
})();
