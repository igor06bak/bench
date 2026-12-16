/* Bench: offline workshop inventory. All data lives in this device's localStorage. */
(function () {
  'use strict';

  var KEY = 'bench.data.v1';
  var view = document.getElementById('view');
  var toastEl = document.getElementById('toast');
  var db = load();

  // ---------- storage ----------
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); }

  function fromSeed() {
    var s = JSON.parse(JSON.stringify(window.BENCH_SEED));
    s.items.forEach(function (it) { it.id = uid(); });
    s.settings = { focus: 'dog', lastExport: null };
    return s;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* fall through to seed */ }
    var fresh = fromSeed();
    localStorage.setItem(KEY, JSON.stringify(fresh));
    return fresh;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { toast('Could not save: storage is full'); }
  }

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

  // ---------- helpers ----------
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function byId(id) { return db.items.find(function (i) { return i.id === id; }); }
  function project(id) { return db.projects.find(function (p) { return p.id === id; }); }
  function projectName(id) { var p = project(id); return p ? p.name : ''; }
  function fmtQty(it) {
    var n = it.qty;
    var s = (it.approx ? '~' : '') + n;
    if (it.unit === 'g' && n >= 1000) s = (it.approx ? '~' : '') + (n / 1000).toString().replace('.', '.') + ' kg';
    else if (it.unit === 'g' || it.unit === 'm') s += ' ' + it.unit;
    return s;
  }
  function step(it) { return it.unit === 'g' ? 50 : 1; }
  function status(it) {
    if (it.need && it.qty < it.need) return { cls: 'bad', label: (it.need - it.qty) + ' short' };
    if (it.qty <= 0) return { cls: 'bad', label: 'Out' };
    if (it.lowAt != null && it.lowAt !== '' && it.qty <= it.lowAt) return { cls: 'warn', label: 'Low' };
    if (it.order) return { cls: 'warn', label: 'To order' };
    if (it.check) return { cls: 'warn', label: 'Check' };
    return { cls: 'ok', label: 'In stock' };
  }
  function onOrderList(it) { return it.order || (it.need && it.qty < it.need); }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }
  function parseHash() {
    var h = location.hash.replace(/^#/, '') || '/';
    var parts = h.split('?');
    var q = {};
    (parts[1] || '').split('&').forEach(function (kv) {
      if (!kv) return;
      var p = kv.split('=');
      q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
    });
    return { path: parts[0].split('/').filter(Boolean), q: q };
  }
  function go(hash) { location.hash = hash; }

  var ICON = {
    check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
    minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>'
  };

  // ---------- screens ----------
  function home() {
    var focus = db.settings.focus || 'all';
    var chips = [{ id: 'all', name: 'All' }].concat(db.projects).map(function (p) {
      return '<button class="chip" data-act="focus" data-id="' + esc(p.id) + '" aria-pressed="' + (p.id === focus) + '">' + esc(p.name) + '</button>';
    }).join('');

    var p = project(focus);
    var rel = db.items.filter(function (it) {
      var inScope = focus === 'all' || it.project === focus;
      return inScope && (it.need || it.check || it.order);
    });
    rel.sort(function (a, b) { return rank(status(a)) - rank(status(b)); });
    function rank(s) { return s.cls === 'bad' ? 0 : s.cls === 'warn' ? 1 : 2; }

    var rows = rel.slice(0, 8).map(function (it) {
      var s = status(it);
      var dot = s.cls === 'ok' ? ICON.check : (s.cls === 'bad' ? '!' : '?');
      var val = it.need && s.cls === 'ok' ? fmtQty(it) + ' / ' + it.need + ' needed' : s.label;
      return '<a class="check-row" href="#/item/' + it.id + '"><span class="dot ' + s.cls + '">' + dot + '</span><span class="name">' + esc(it.name) + '</span><span class="val ' + (s.cls === 'ok' ? '' : s.cls) + '">' + esc(val) + '</span></a>';
    }).join('');
    var missing = rel.filter(function (it) { return it.need && it.qty < it.need && !it.order; }).length;
    var goal = focus === 'all' ? 'Needs attention' : (p.goal || p.name);
    var stepCard =
      '<section class="card">' +
        '<div class="card-head"><div style="display:flex;flex-direction:column;gap:2px"><span class="eyebrow">' + (focus === 'all' ? 'All projects' : esc(p.name) + ' · next step') + '</span><h2 class="big">' + esc(goal) + '</h2></div>' +
        (focus === 'all' ? '' : '<button class="link" data-act="goal">Edit</button>') + '</div>' +
        (rows ? '<div style="display:flex;flex-direction:column;gap:10px">' + rows + '</div>' : '<p class="empty">Nothing tracked yet. Give a part a "needed" amount or mark it to check, and it shows up here.</p>') +
        (missing ? '<button class="btn" data-act="order-missing">Add what\'s missing to orders</button>' : '') +
      '</section>';

    var fil = db.items.filter(function (it) { return it.cap; });
    var filCard = fil.length ? '<section class="card"><div class="card-head"><h2>Filament</h2><a class="link" href="#/parts?cat=Filament">All spools</a></div>' +
      fil.map(function (it) {
        var pct = Math.max(0, Math.min(100, Math.round(it.qty / it.cap * 100)));
        var low = it.lowAt != null && it.qty <= it.lowAt;
        return '<a class="meter" href="#/item/' + it.id + '" style="text-decoration:none"><div class="meter-top"><span>' + esc(it.name) + '</span><span class="' + (low ? 'low' : '') + '">' + fmtQty(it) + (low ? ' · running low' : '') + '</span></div><div class="track"><div class="' + (low ? 'low' : '') + '" style="width:' + pct + '%"></div></div></a>';
      }).join('') + '</section>' : '';

    var checks = db.items.filter(function (it) { return it.check; }).length;
    var checkCard = checks ? navCard('#/parts?f=check', 'warn', checks, checks === 1 ? 'Part needs a closer look' : 'Parts need a closer look', 'Names, sizes and types to confirm') : '';

    var last = db.settings.lastExport ? new Date(db.settings.lastExport) : null;
    var stale = !last || (Date.now() - last.getTime()) > 14 * 864e5;
    if (!db.items.length) {
      stepCard = '<section class="card"><div style="display:flex;flex-direction:column;gap:2px"><span class="eyebrow">Welcome</span><h2 class="big">Fill your shelf</h2></div>' +
        '<p class="empty">Load your list from a backup file, or add parts one by one with the + button.</p>' +
        '<a class="btn" href="#/backup" style="display:flex;align-items:center;justify-content:center;text-decoration:none">Restore from a backup file</a></section>';
    }
    var backupCard = !db.items.length ? '' : stale ? navCard('#/backup', 'bad', '!', last ? 'Back up your inventory' : 'No backup yet', 'It only lives on this phone') : '';

    view.innerHTML =
      '<div class="topbar"><div class="brand"><i></i>Bench</div></div>' +
      '<div class="title-block"><h1>Your workshop</h1><p>Everything on your shelf, sorted by project.</p></div>' +
      '<form class="search" data-act="search" role="search">' + ICON.search + '<input name="q" type="search" placeholder="Search parts, sizes, notes" aria-label="Search parts" enterkeyhint="search"></form>' +
      '<div class="chips">' + chips + '</div>' + stepCard + backupCard + filCard + checkCard;
  }

  function navCard(href, cls, badge, title, sub) {
    return '<a class="nav-card" href="' + href + '"><span class="badge ' + cls + '">' + esc(badge) + '</span><span class="txt"><span>' + esc(title) + '</span><span>' + esc(sub) + '</span></span>' + ICON.chev + '</a>';
  }

  function parts(q) {
    var cat = q.cat || 'All';
    var term = (q.q || '').trim().toLowerCase();
    var tabs = ['All'].concat(db.categories).map(function (c) {
      return '<a class="chip" style="display:inline-flex;align-items:center;text-decoration:none" href="#/parts?cat=' + encodeURIComponent(c) + (q.q ? '&q=' + encodeURIComponent(q.q) : '') + '" aria-pressed="' + (c === cat && q.f !== 'check') + '">' + esc(c) + '</a>';
    }).join('');
    var items = db.items.filter(function (it) {
      if (q.f === 'check' && !it.check) return false;
      if (cat !== 'All' && it.cat !== cat) return false;
      if (!term) return true;
      return [it.name, it.detail, it.note, it.location, projectName(it.project), it.cat].join(' ').toLowerCase().indexOf(term) >= 0;
    });
    var groups = db.categories.concat(['Other']).map(function (c) {
      var list = items.filter(function (it) { return c === 'Other' ? db.categories.indexOf(it.cat) < 0 : it.cat === c; });
      if (!list.length) return '';
      return '<section class="group"><div class="group-head"><h2>' + esc(c) + '</h2><span>' + list.length + (list.length === 1 ? ' item' : ' items') + '</span></div><div class="list">' +
        list.map(row).join('') + '</div></section>';
    }).join('');
    view.innerHTML =
      '<div class="topbar"><h1 class="page-title">' + (q.f === 'check' ? 'To check' : 'Parts') + '</h1>' + (q.f === 'check' ? '<a class="pill-btn" href="#/parts">Show all</a>' : '') + '</div>' +
      '<form class="search" data-act="search" role="search">' + ICON.search + '<input name="q" type="search" value="' + esc(q.q || '') + '" placeholder="Search ' + db.items.length + ' parts" aria-label="Search parts" enterkeyhint="search"></form>' +
      (q.f === 'check' ? '' : '<div class="chips">' + tabs + '</div>') +
      (groups || '<p class="empty">No parts match' + (term ? ' "' + esc(q.q) + '"' : '') + '.</p>');
  }

  function row(it) {
    var s = status(it);
    var sub = [it.detail, projectName(it.project), it.location].filter(Boolean).join(' · ') || it.cat;
    return '<a class="row" href="#/item/' + it.id + '"><span class="code">' + esc(it.code || it.name.slice(0, 2).toUpperCase()) + '</span>' +
      '<span class="main"><span>' + esc(it.name) + '</span><span>' + esc(sub) + '</span></span>' +
      '<span class="side"><span class="qty">' + esc(fmtQty(it)) + '</span><span class="tag ' + s.cls + '">' + esc(s.label) + '</span></span></a>';
  }

  function item(id) {
    var it = byId(id);
    if (!it) { view.innerHTML = '<p class="empty">This part no longer exists.</p><a class="btn ghost" href="#/parts" style="display:flex;align-items:center;justify-content:center;text-decoration:none">Back to parts</a>'; return; }
    var s = status(it);
    var unit = it.unit && it.unit !== 'pcs' ? '<small>' + esc(it.unit) + '</small>' : '';
    var alloc = '';
    if (it.need) {
      var used = Math.min(it.qty, it.need), spare = Math.max(it.qty - it.need, 0), miss = Math.max(it.need - it.qty, 0);
      alloc = '<div style="display:flex;flex-direction:column;gap:10px"><div class="alloc">' +
        (used ? '<div class="used" style="flex:' + used + '"></div>' : '') +
        (spare ? '<div class="spare" style="flex:' + spare + '"></div>' : '') +
        (miss ? '<div class="missing" style="flex:' + miss + '"></div>' : '') + '</div>' +
        '<div class="legend"><span><i style="background:var(--text)"></i>' + it.need + ' for ' + esc(projectName(it.project) || 'the project') + '</span>' +
        (miss ? '<span style="color:var(--bad-fg)"><i style="background:var(--bad-bg);border:1px dashed var(--bad-fg)"></i>' + miss + ' missing</span>' : '<span style="color:var(--muted)"><i style="background:var(--spare)"></i>' + spare + ' spare</span>') + '</div></div>';
    } else if (it.cap) {
      var pct = Math.max(0, Math.min(100, Math.round(it.qty / it.cap * 100)));
      alloc = '<div class="track"><div class="' + (s.label === 'Low' ? 'low' : '') + '" style="width:' + pct + '%"></div></div>';
    }
    var banner = s.cls === 'ok' ? '' : '<div class="banner ' + s.cls + '">' + esc(
      s.label === 'Low' ? 'Running low.' :
      s.label === 'Check' ? 'Marked to check: confirm the exact type or size.' :
      s.label === 'To order' ? 'On the order list.' :
      s.label === 'Out' ? 'None left.' :
      'Below the ' + it.need + ' you need.') + '</div>';
    var kv = [
      ['Category', it.cat], ['Project', projectName(it.project) || 'None'],
      ['Details', it.detail], ['Location', it.location || '—'],
      ['Needed', it.need ? it.need + ' ' + (it.unit || '') : ''], ['Low below', it.lowAt != null && it.lowAt !== '' ? it.lowAt + ' ' + (it.unit || '') : '']
    ].filter(function (r) { return r[1]; }).map(function (r) { return '<div class="kv"><span>' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>'; }).join('');

    view.innerHTML =
      '<div class="topbar"><a class="round-btn" href="#/parts" aria-label="Back to parts" data-act="back">' + ICON.back + '</a><a class="pill-btn" href="#/edit/' + it.id + '">Edit</a></div>' +
      '<div class="hero"><div class="icon">' + esc(it.code || it.name.slice(0, 2).toUpperCase()) + '</div><div style="display:flex;flex-direction:column;gap:4px;min-width:0"><span class="eyebrow">' + esc(it.cat) + '</span><h1>' + esc(it.name) + '</h1>' + (it.detail ? '<span class="sub">' + esc(it.detail) + '</span>' : '') + '</div></div>' +
      '<section class="card"><div class="stock"><div style="display:flex;flex-direction:column"><span class="eyebrow">On hand</span><span class="num">' + (it.approx ? '~' : '') + it.qty + unit + '</span></div>' +
      '<div class="stepper"><button data-act="dec" data-id="' + it.id + '" aria-label="Remove ' + step(it) + '">' + ICON.minus + '</button><button class="plus" data-act="inc" data-id="' + it.id + '" aria-label="Add ' + step(it) + '">' + ICON.plus + '</button></div></div>' +
      alloc + banner + '</section>' +
      '<section class="group"><div class="group-head"><h2>Details</h2></div><div class="list">' + kv + '</div></section>' +
      (it.note ? '<section class="group"><div class="group-head"><h2>Note</h2></div><p class="note">' + esc(it.note) + '</p></section>' : '') +
      '<div class="btn-row"><button class="btn dark" data-act="toggle-order" data-id="' + it.id + '">' + (it.order ? 'Remove from orders' : 'Add to orders') + '</button>' +
      '<button class="btn ghost" data-act="toggle-check" data-id="' + it.id + '">' + (it.check ? 'Checked' : 'Mark to check') + '</button></div>';
  }

  function form(id) {
    var it = id ? byId(id) : { name: '', cat: db.categories[0], qty: 1, unit: 'pcs', project: db.settings.focus !== 'all' ? db.settings.focus : '' };
    if (!it) return go('#/parts');
    var cats = db.categories.map(function (c) { return '<option' + (c === it.cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
    var projs = '<option value="">None</option>' + db.projects.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === it.project ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('');
    function f(label, name, val, extra) {
      return '<label class="field"><span>' + label + '</span><input name="' + name + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + '></label>';
    }
    view.innerHTML =
      '<div class="topbar"><a class="round-btn" href="' + (id ? '#/item/' + id : '#/') + '" aria-label="Cancel">' + ICON.back + '</a><h1 class="page-title" style="font-size:22px">' + (id ? 'Edit part' : 'New part') + '</h1><span style="width:44px"></span></div>' +
      '<form class="form" data-act="save" data-id="' + (id || '') + '">' +
        f('Name', 'name', it.name, 'required autocomplete="off"' + (id ? '' : ' autofocus')) +
        '<div class="two"><label class="field"><span>Category</span><select name="cat">' + cats + '</select></label>' +
        '<label class="field"><span>Project</span><select name="project">' + projs + '</select></label></div>' +
        '<div class="two">' + f('Amount', 'qty', it.qty, 'inputmode="decimal" required') + f('Unit', 'unit', it.unit, 'placeholder="pcs, g, m"') + '</div>' +
        '<div class="two">' + f('Needed for project', 'need', it.need, 'inputmode="numeric" placeholder="optional"') + f('Warn when below', 'lowAt', it.lowAt, 'inputmode="numeric" placeholder="optional"') + '</div>' +
        '<div class="two">' + f('Short code', 'code', it.code, 'maxlength="3" placeholder="e.g. M3"') + f('Location', 'location', it.location, 'placeholder="e.g. Box 2"') + '</div>' +
        f('Details', 'detail', it.detail, 'placeholder="Size, voltage, model"') +
        '<label class="field"><span>Note</span><textarea name="note">' + esc(it.note || '') + '</textarea></label>' +
        '<label class="toggle"><input type="checkbox" name="approx"' + (it.approx ? ' checked' : '') + '>Amount is a rough count</label>' +
        '<label class="toggle"><input type="checkbox" name="check"' + (it.check ? ' checked' : '') + '>Needs a closer look</label>' +
        '<button class="btn" type="submit">' + (id ? 'Save changes' : 'Add part') + '</button>' +
        (id ? '<button class="btn danger" type="button" data-act="delete" data-id="' + id + '">Delete part</button>' : '') +
      '</form>';
  }

  function orders() {
    var list = db.items.filter(onOrderList);
    view.innerHTML =
      '<div class="topbar"><h1 class="page-title">Orders</h1>' + (list.length ? '<button class="pill-btn" data-act="copy-orders">Copy list</button>' : '') + '</div>' +
      (list.length ?
        '<div class="list">' + list.map(function (it) {
          var miss = it.need && it.qty < it.need ? it.need - it.qty : 0;
          return '<div class="row"><a href="#/item/' + it.id + '" style="display:flex;gap:12px;align-items:center;flex:1;min-width:0;text-decoration:none"><span class="code">' + esc(it.code || it.name.slice(0, 2).toUpperCase()) + '</span>' +
            '<span class="main"><span>' + esc(it.name) + '</span><span>' + esc(miss ? 'Need ' + miss + ' more' : 'Marked to order') + (it.project ? ' · ' + esc(projectName(it.project)) : '') + '</span></span></a>' +
            '<button class="pill-btn" data-act="arrived" data-id="' + it.id + '">Arrived</button></div>';
        }).join('') + '</div><p class="hint">"Arrived" adds the delivered amount to your stock and takes the part off this list.</p>' :
        '<section class="card"><h2>Nothing to order</h2><p class="empty">Parts land here when you have fewer than a project needs, or when you tap "Add to orders" on a part.</p></section>');
  }

  function backup() {
    var last = db.settings.lastExport ? new Date(db.settings.lastExport).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : 'never';
    view.innerHTML =
      '<div class="topbar"><h1 class="page-title">Backup</h1></div>' +
      '<section class="card"><div style="display:flex;flex-direction:column;gap:4px"><span class="eyebrow">Last backup: ' + esc(last) + '</span><h2>Your inventory lives on this phone</h2></div>' +
      '<p class="empty">No account, no server. If you remove Bench from the Home Screen, its data goes with it. Save a backup file to iCloud Drive or Files now and then.</p>' +
      '<button class="btn" data-act="export">Save backup file</button>' +
      '<label class="btn ghost" style="display:flex;align-items:center;justify-content:center">Restore from file<input type="file" accept="application/json,.json" data-act="import" hidden></label></section>' +
      '<section class="card"><h2>' + db.items.length + ' parts · ' + db.projects.length + ' projects</h2>' +
      '<p class="empty">Bench works offline. When you are online, it fetches updates by itself and applies them the next time you open it.</p>' +
      '<button class="btn danger" data-act="reset">Start over with the original list</button></section>';
  }

  // ---------- router ----------
  function render() {
    var r = parseHash();
    var tab = r.path[0] || 'home';
    document.querySelectorAll('.tabbar a[data-tab]').forEach(function (a) { a.classList.toggle('on', a.dataset.tab === (tab === 'item' || tab === 'edit' ? 'parts' : tab)); });
    if (tab === 'home') home();
    else if (tab === 'parts') parts(r.q);
    else if (tab === 'item') item(r.path[1]);
    else if (tab === 'edit') form(r.path[1]);
    else if (tab === 'new') form(null);
    else if (tab === 'orders') orders();
    else if (tab === 'backup') backup();
    else home();
  }
  var lastPath = '', navCount = 0;
  window.addEventListener('hashchange', function () {
    navCount++;
    var p = parseHash().path.join('/');
    render();
    if (p !== lastPath) window.scrollTo(0, 0);
    lastPath = p;
  });

  // ---------- actions ----------
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'FORM' || el.tagName === 'INPUT') return;
    var act = el.dataset.act, it = el.dataset.id ? byId(el.dataset.id) : null;

    if (act === 'back' && navCount > 0) { e.preventDefault(); history.back(); return; }
    if (act === 'focus') { db.settings.focus = el.dataset.id; save(); render(); }
    if (act === 'goal') {
      var p = project(db.settings.focus);
      var g = prompt('Next step for ' + p.name, p.goal || '');
      if (g != null) { p.goal = g.trim(); save(); render(); }
    }
    if (act === 'order-missing') {
      var n = 0;
      db.items.forEach(function (x) {
        if ((db.settings.focus === 'all' || x.project === db.settings.focus) && x.need && x.qty < x.need && !x.order) { x.order = true; n++; }
      });
      save(); render(); toast(n + (n === 1 ? ' part' : ' parts') + ' added to orders');
    }
    if ((act === 'inc' || act === 'dec') && it) {
      it.qty = Math.max(0, Math.round((Number(it.qty) + (act === 'inc' ? 1 : -1) * step(it)) * 100) / 100);
      save(); render();
    }
    if (act === 'toggle-order' && it) { it.order = !it.order; save(); render(); toast(it.order ? 'Added to orders' : 'Removed from orders'); }
    if (act === 'toggle-check' && it) { it.check = !it.check; save(); render(); }
    if (act === 'delete' && it) {
      if (confirm('Delete "' + it.name + '"? This cannot be undone.')) {
        db.items = db.items.filter(function (x) { return x !== it; }); save(); go('#/parts'); toast('Part deleted');
      }
    }
    if (act === 'arrived' && it) {
      var miss = it.need && it.qty < it.need ? it.need - it.qty : 1;
      var got = prompt('How many arrived? (' + it.unit + ')', String(miss));
      if (got == null) return;
      var num = Number(String(got).replace(',', '.'));
      if (!isFinite(num) || num < 0) { toast('Enter a number'); return; }
      it.qty = Number(it.qty) + num; it.order = false; save(); render(); toast(it.name + ': ' + fmtQty(it) + ' on hand');
    }
    if (act === 'copy-orders') {
      var text = db.items.filter(onOrderList).map(function (x) {
        var m = x.need && x.qty < x.need ? x.need - x.qty : null;
        return '- ' + x.name + (m ? ' × ' + m : '') + (x.detail ? ' (' + x.detail + ')' : '');
      }).join('\n');
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('Order list copied'); }, function () { prompt('Copy this list', text); });
    }
    if (act === 'export') exportData();
    if (act === 'reset') {
      if (confirm('Replace everything with the original starting list? Your changes are lost unless you saved a backup.')) {
        db = fromSeed(); save(); go('#/'); toast('Back to the original list');
      }
    }
  });

  document.addEventListener('submit', function (e) {
    var fEl = e.target;
    e.preventDefault();
    if (fEl.dataset.act === 'search') {
      var q = fEl.q.value.trim();
      go('#/parts' + (q ? '?q=' + encodeURIComponent(q) : ''));
      return;
    }
    if (fEl.dataset.act === 'save') {
      var d = new FormData(fEl);
      function num(k) { var v = String(d.get(k) || '').trim().replace(',', '.'); return v === '' ? null : Number(v); }
      var qty = num('qty');
      if (qty == null || !isFinite(qty)) { toast('Amount must be a number'); return; }
      var id = fEl.dataset.id;
      var it = id ? byId(id) : { id: uid() };
      it.name = String(d.get('name')).trim();
      it.cat = d.get('cat'); it.project = d.get('project') || '';
      it.qty = qty; it.unit = String(d.get('unit') || '').trim() || 'pcs';
      it.need = num('need') || null; it.lowAt = num('lowAt');
      it.code = String(d.get('code') || '').trim().toUpperCase();
      it.location = String(d.get('location') || '').trim();
      it.detail = String(d.get('detail') || '').trim();
      it.note = String(d.get('note') || '').trim();
      it.approx = d.get('approx') === 'on'; it.check = d.get('check') === 'on';
      if (!id) db.items.push(it);
      save(); go('#/item/' + it.id); toast(id ? 'Saved' : 'Part added');
    }
  });

  // live search on the parts screen
  document.addEventListener('input', function (e) {
    if (e.target.name === 'q' && parseHash().path[0] === 'parts') {
      clearTimeout(document.searchT);
      var v = e.target.value;
      document.searchT = setTimeout(function () {
        var q = parseHash().q; q.q = v;
        var qs = Object.keys(q).filter(function (k) { return q[k]; }).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
        history.replaceState(null, '', '#/parts' + (qs ? '?' + qs : ''));
        var pos = e.target.selectionStart;
        render();
        var inp = view.querySelector('input[name=q]');
        if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
      }, 150);
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target.dataset.act !== 'import') return;
    var file = e.target.files[0];
    if (!file) return;
    file.text().then(function (t) {
      var data = JSON.parse(t);
      if (!data || !Array.isArray(data.items) || !Array.isArray(data.projects)) throw new Error('not a Bench backup');
      if (!confirm('Replace your inventory with the ' + data.items.length + ' parts in this file?')) return;
      data.settings = data.settings || { focus: 'all' };
      db = data; save(); go('#/'); toast('Backup restored');
    }).catch(function () { toast('That file is not a Bench backup'); });
  });

  function exportData() {
    db.settings.lastExport = new Date().toISOString();
    save();
    var name = 'bench-backup-' + db.settings.lastExport.slice(0, 10) + '.json';
    var blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    var file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Bench backup' }).then(function () { toast('Backup saved'); render(); }, function () { render(); });
    } else {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      toast('Backup downloaded'); render();
    }
  }

  // ---------- offline + updates ----------
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      reg.update();
      document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update(); });
    });
    var reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (reloaded) return; reloaded = true; location.reload();
    });
  }

  render();
})();
