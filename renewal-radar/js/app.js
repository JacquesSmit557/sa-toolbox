/* app.js
   Rendering and events. The dates and the money are worked out in model.js. */

(function () {
  'use strict';

  var state = Store.load();
  var today = Model.todayIso();
  var filter = 'all';
  var category = 'all';
  var query = '';
  var editingId = null;
  var draft = null;
  var undoItems = null;
  var opened = {};
  var strip = { rows: [], active: 0 };

  /* The word beside the shape, for anyone who cannot use the colour. */
  var WORDS = {
    expired: 'Expired', critical: 'Act now', soon: 'Soon', watch: 'Plan', ok: 'On time'
  };
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function $(id) { return document.getElementById(id); }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function split(iso) { return iso.split('-').map(Number); }

  function weekday(iso) {
    var p = split(iso);
    return DAYS[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()];
  }

  function shortDate(iso) {
    var p = split(iso);
    return p[2] + '\u00a0' + Model.MONTHS[p[1] - 1] + '\u00a0' + p[0];
  }

  function longDate(iso) { return weekday(iso) + ' ' + shortDate(iso); }

  function count(number, one, many) { return number + ' ' + (number === 1 ? one : many); }

  function glyph(band) {
    return '<svg class="glyph g-' + band + '" viewBox="0 0 16 16" aria-hidden="true">' +
      '<use href="#m-' + band + '"/></svg>';
  }

  function find(id) {
    return state.items.filter(function (row) { return row.id === id; })[0];
  }

  /* ---------- changing the list ---------- */

  /* Every change goes through here. The list as it was is held until the next
     change or until it is dismissed, so one press takes back a delete, a
     renewal, an import or a cleared board. */
  function change(items, message) {
    var before = state.items;
    state = { version: Store.VERSION, items: items };
    Store.save(state);
    if (message) offerUndo(message, before);
    render();
  }

  function offerUndo(message, before) {
    undoItems = before;
    $('undo').hidden = false;
    document.body.classList.add('has-undo');
    $('undoText').textContent = message;
  }

  function closeUndo() {
    var held = $('undo').contains(document.activeElement);
    undoItems = null;
    $('undo').hidden = true;
    $('undoText').textContent = '';
    document.body.classList.remove('has-undo');
    if (held) (state.items.length ? $('listTitle') : $('btnTry')).focus();
  }

  $('btnUndo').addEventListener('click', function () {
    if (!undoItems) return;
    state = { version: Store.VERSION, items: undoItems };
    Store.save(state);
    render();
    closeUndo();
  });
  $('btnUndoClose').addEventListener('click', closeUndo);

  /* ---------- what is next ---------- */

  function flaps(figure) {
    return figure.split('').map(function (character, index) {
      return '<span class="flap' + (character === '.' ? ' dot' : '') +
        '" style="--n:' + index + '">' + character + '</span>';
    }).join('');
  }

  function renderNext(summary) {
    var ahead = summary.items.filter(function (row) { return row.days >= 0; });
    var late = summary.expired;
    var item = ahead[0] || late[0];
    var due = Model.countdown(item.days);
    var html = '<h2>' + (ahead.length ? 'Next up' : 'Nothing ahead, and this is late') + '</h2>' +
      '<div class="next-row">' +
        '<p class="next-count"><span class="sr">' + escapeHtml(due.text) + '</span>' +
          '<span class="flaps" aria-hidden="true">' + flaps(due.figure) + '</span>' +
          '<span class="unit" aria-hidden="true">' + due.unit + '</span></p>' +
        '<div class="next-what"><p class="next-name">' + escapeHtml(item.name) + '</p>' +
          '<p class="next-when">' + word(item.band) + ' <span>' + longDate(item.expires) + '</span></p></div>' +
      '</div>';

    if (late.length && ahead.length) {
      html += '<button type="button" class="late" data-show="' + escapeHtml(late[0].id) + '">' +
        glyph('expired') + '<span><b>' + late.length + ' expired</b> ' +
        escapeHtml(late[0].name) + ', ' + Model.countdown(late[0].days).text +
        (late.length > 1 ? ', and ' + (late.length - 1) + ' more' : '') + '</span></button>';
    }
    if ($('next').innerHTML !== html) $('next').innerHTML = html;
  }

  function word(band) {
    return '<span class="word w-' + band + '">' + glyph(band) + WORDS[band] + '</span>';
  }

  /* ---------- the strip ---------- */

  /* Marks that would touch are lifted onto the next lane, with a stem down to
     their real date. Lanes depend on how wide the strip is right now. */
  function placeMarks(view) {
    var size = 18;
    var lanes = 5;
    var bay = view.late.length ? 44 : 0;
    var plot = Math.max(120, $('strip').clientWidth - bay - size);
    var edges = [];
    var html = '';

    view.late.forEach(function (row, index) {
      var slot = Math.min(index, lanes * 2 - 1);
      html += mark(row, 'left:' + (2 + (slot % 2) * size) + 'px;--lane:' + Math.floor(slot / 2), index);
    });
    view.marks.forEach(function (row, index) {
      var x = row.at * plot;
      var lane = 0;
      while (lane < lanes && edges[lane] !== undefined && edges[lane] + size > x) lane += 1;
      if (lane === lanes) lane = edges.indexOf(Math.min.apply(null, edges));
      edges[lane] = x;
      html += mark(row, 'left:' + (bay + x).toFixed(1) + 'px;--lane:' + lane, view.late.length + index);
    });
    return { html: html, bay: bay, plot: plot, half: size / 2 };
  }

  function mark(row, style, index) {
    return '<span class="mark b-' + row.band + '" role="option" id="mark' + index +
      '" aria-selected="false" style="' + style + '"><span class="sr">' + escapeHtml(row.name) + ', ' +
      WORDS[row.band] + ', ' + longDate(row.expires) + ', ' + Model.countdown(row.days).text +
      '</span>' + glyph(row.band) + '</span>';
  }

  function renderStrip(view) {
    var keep = strip.rows[strip.active] && strip.rows[strip.active].id;
    strip.rows = view.late.concat(view.marks);

    var said = [];
    if (view.late.length) said.push(view.late.length + ' expired');
    said.push(view.marks.length + ' due');
    if (view.beyond.length) said.push(view.beyond.length + ' after ' + shortDate(view.to));
    $('stripNote').textContent = said.join(', ');

    var placed = placeMarks(view);
    $('strip').innerHTML = placed.html;
    /* An empty listbox is not allowed, and there is nothing to step through. */
    $('track').classList.toggle('no-marks', !strip.rows.length);
    if (strip.rows.length) $('strip').setAttribute('role', 'listbox');
    else $('strip').setAttribute('role', 'group');

    function at(share) { return (placed.bay + placed.half + share * placed.plot).toFixed(1) + 'px'; }
    $('scale').innerHTML =
      (placed.bay ? '<i class="bay" style="width:' + placed.bay + 'px"><b>Late</b></i>' : '') +
      view.months.map(function (month, index) {
        var wide = (month.to - month.from) * placed.plot;
        return '<i class="month' + (index ? '' : ' first') + '" style="left:' + at(month.from) +
          ';width:' + wide.toFixed(1) + 'px">' +
          (wide < 14 ? '' : '<b>' + (wide < 27 ? month.label.charAt(0) : month.label) + '</b>') + '</i>';
      }).join('') +
      [30, 90].map(function (days) {
        return '<i class="ahead" style="left:' + at(days / view.span) + '"><b>' + days +
          (placed.plot > 500 ? ' days' : 'd') + '</b></i>';
      }).join('');

    var index = 0;
    strip.rows.forEach(function (row, i) { if (row.id === keep) index = i; });
    if (keep === undefined || !strip.rows[index] || strip.rows[index].id !== keep) {
      index = view.marks.length ? view.late.length : 0;
    }
    setMark(index, false);
  }

  function setMark(index, speak) {
    var last = strip.rows.length - 1;
    strip.active = Math.max(0, Math.min(last, index));
    var row = strip.rows[strip.active];

    Array.prototype.forEach.call($('strip').children, function (node, i) {
      node.setAttribute('aria-selected', String(i === strip.active));
    });
    $('markPrev').disabled = strip.active <= 0;
    $('markNext').disabled = strip.active >= last;
    $('markGo').disabled = !row;
    if (!row) {
      $('strip').removeAttribute('aria-activedescendant');
      $('markGo').textContent = 'Nothing falls due in the next 12 months';
      return;
    }
    $('strip').setAttribute('aria-activedescendant', 'mark' + strip.active);
    $('markGo').innerHTML = glyph(row.band) + '<span><b>' + escapeHtml(row.name) + '</b> ' +
      '<span>' + shortDate(row.expires) + ', ' + Model.countdown(row.days).text +
      '<span class="sr">. Show in the list</span></span></span>';
    if (speak) {
      $('markSay').textContent = row.name + ', ' + WORDS[row.band] + ', ' + Model.countdown(row.days).text;
    }
  }

  $('markPrev').addEventListener('click', function () { setMark(strip.active - 1, true); });
  $('markNext').addEventListener('click', function () { setMark(strip.active + 1, true); });
  $('markGo').addEventListener('click', function () {
    if (strip.rows[strip.active]) showItem(strip.rows[strip.active].id);
  });

  $('strip').addEventListener('keydown', function (event) {
    var to = { ArrowRight: strip.active + 1, ArrowDown: strip.active + 1,
               ArrowLeft: strip.active - 1, ArrowUp: strip.active - 1,
               Home: 0, End: strip.rows.length - 1 }[event.key];
    if (to !== undefined) {
      event.preventDefault();
      setMark(to, false);
    } else if ((event.key === 'Enter' || event.key === ' ') && strip.rows.length) {
      event.preventDefault();
      showItem(strip.rows[strip.active].id);
    }
  });

  /* Marks sit closer together than a fingertip, so a press anywhere on the
     strip picks the nearest one, and sliding along it keeps picking. */
  function pickNearest(event) {
    var best = -1;
    var distance = Infinity;
    Array.prototype.forEach.call($('strip').children, function (node, index) {
      var box = node.getBoundingClientRect();
      var away = Math.hypot(event.clientX - box.left - box.width / 2,
        event.clientY - box.top - box.height / 2);
      if (away < distance) { distance = away; best = index; }
    });
    if (best !== -1 && best !== strip.active) setMark(best, false);
  }
  $('strip').addEventListener('pointerdown', pickNearest);
  $('strip').addEventListener('pointermove', function (event) {
    if (event.buttons) pickNearest(event);
  });

  function showItem(id) {
    if (!rowNode(id)) { clearFilters(); renderList(Model.summary(state.items, today)); }
    var node = rowNode(id);
    if (!node) return;
    setOpen(node, true);
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    node.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    node.focus({ preventScroll: true });
  }

  function rowNode(id) {
    return Array.prototype.filter.call(document.querySelectorAll('.row'), function (node) {
      return node.getAttribute('data-id') === id;
    })[0];
  }

  $('next').addEventListener('click', function (event) {
    var button = event.target.closest('[data-show]');
    if (button) showItem(button.getAttribute('data-show'));
  });

  /* ---------- the list ---------- */

  function inFilter(row, key) {
    if (key === 'expired') return row.days < 0;
    if (key === 'critical') return row.days >= 0 && row.days <= 7;
    if (key === 'soon') return row.days >= 0 && row.days <= 30;
    if (key === 'watch') return row.days >= 0 && row.days <= 90;
    return true;
  }

  function filtersAreOn() { return filter !== 'all' || category !== 'all' || query !== ''; }

  function matches(row) {
    if (!inFilter(row, filter)) return false;
    if (category !== 'all' && row.category !== category) return false;
    if (!query) return true;
    var text = [row.name, row.category, row.owner, row.notes, row.cycleLabel].join(' ').toLowerCase();
    return query.split(/\s+/).every(function (part) { return text.indexOf(part) !== -1; });
  }

  function cell(name, label, value) {
    return '<p class="cell c-' + name + (value ? '' : ' none') + '"><span class="tag">' + label +
      ': </span>' + (value || '') + '</p>';
  }

  function rowMarkup(row) {
    var due = Model.countdown(row.days);
    var id = escapeHtml(row.id);
    var name = escapeHtml(row.name);
    var link = Model.safeUrl(row.url);
    var open = Boolean(opened[row.id]);
    return '<li class="row b-' + row.band + (open ? ' open' : '') + '" data-id="' + id + '" tabindex="-1">' +
      '<p class="fig"><b>' + due.figure + '</b> <span>' + due.unit + '</span></p>' +
      '<p class="stat">' + word(row.band) + '</p>' +
      '<p class="what">' + name + '</p>' +
      '<p class="when"><span class="sr">Expires </span><span class="wd">' + weekday(row.expires) + ' </span>' +
        shortDate(row.expires) + '</p>' +
      '<button type="button" class="btn step toggle" data-toggle aria-expanded="' + open +
        '" aria-label="Details for ' + name + '"><svg viewBox="0 0 16 16" aria-hidden="true">' +
        '<path d="M2 5l6 7 6-7z" fill="currentColor"/></svg></button>' +
      '<div class="more">' +
        cell('renews', 'Renews', escapeHtml(row.cycleLabel)) +
        cell('cat', 'Category', escapeHtml(row.category)) +
        cell('owner', 'Provider', escapeHtml(row.owner)) +
        cell('cost', 'Cost', row.cents ? Model.rand(row.cents) : '') +
        cell('notes', 'Notes', escapeHtml(row.notes)) +
        '<div class="acts">' +
          (row.repeats ? '<button type="button" class="btn" data-renew aria-label="Mark ' + name +
            ' as renewed, next due ' + shortDate(row.renewedTo) + '">Renewed</button>' : '') +
          (link ? '<a class="btn" href="' + escapeHtml(link) +
            '" target="_blank" rel="noopener noreferrer" aria-label="Open the link for ' + name + '">Link</a>' : '') +
          '<button type="button" class="btn" data-edit aria-label="Edit ' + name + '">Edit</button>' +
          '<button type="button" class="btn" data-remove aria-label="Delete ' + name + '">Delete</button>' +
        '</div>' +
      '</div></li>';
  }

  function renderList(summary) {
    var rows = summary.items.filter(matches);
    var total = summary.items.length;

    $('listCount').textContent = rows.length === total ? count(total, 'item', 'items')
      : rows.length + ' of ' + count(total, 'item', 'items');
    $('btnClearFilters').hidden = !filtersAreOn();
    $('cols').hidden = !rows.length;

    if (!rows.length) {
      $('list').innerHTML = '<div class="zero"><p><b>Nothing matches.</b> ' +
        count(total, 'item is', 'items are') + ' on the board, but not under these filters.</p>' +
        '<button type="button" class="btn" data-unfilter>Show everything</button></div>';
      return;
    }

    $('list').innerHTML = Model.BANDS.map(function (band) {
      var group = rows.filter(function (row) { return row.band === band.key; });
      if (!group.length) return '';
      return '<section class="group b-' + band.key + '"><h3>' + glyph(band.key) + band.label +
        ' <span>' + group.length + '</span></h3><ul>' + group.map(rowMarkup).join('') + '</ul></section>';
    }).join('');
  }

  function setOpen(node, open) {
    opened[node.getAttribute('data-id')] = open;
    node.classList.toggle('open', open);
    node.querySelector('[data-toggle]').setAttribute('aria-expanded', String(open));
  }

  $('list').addEventListener('click', function (event) {
    var button = event.target.closest('button, a');
    if (button && button.hasAttribute('data-unfilter')) {
      clearFilters();
      render();
      $('listTitle').focus();
      return;
    }
    var node = event.target.closest('.row');
    if (!node) return;
    var id = node.getAttribute('data-id');
    var item = find(id);

    if (!button) {
      /* A tap on the row itself opens it too, unless text is being selected. */
      if (!event.target.closest('.more') && !String(window.getSelection())) {
        setOpen(node, !node.classList.contains('open'));
      }
      return;
    }
    if (button.hasAttribute('data-toggle')) setOpen(node, !node.classList.contains('open'));
    if (button.hasAttribute('data-edit')) openForm(item);
    if (button.hasAttribute('data-remove')) {
      change(state.items.filter(function (row) { return row.id !== id; }), 'Deleted ' + item.name + '.');
      $('btnUndo').focus();
    }
    if (button.hasAttribute('data-renew')) {
      var next = Store.clean(Model.renew(item, today));
      change(state.items.map(function (row) { return row.id === id ? next : row; }),
        item.name + ' renewed. Next due ' + shortDate(next.expires) + '.');
      $('btnUndo').focus();
    }
  });

  /* ---------- finding things ---------- */

  function renderTools(summary) {
    var names = [];
    summary.items.forEach(function (row) {
      if (names.indexOf(row.category) === -1) names.push(row.category);
    });
    names.sort(function (a, b) { return a.localeCompare(b); });
    if (names.indexOf(category) === -1) category = 'all';

    $('categoryFilter').innerHTML = '<option value="all">All categories</option>' +
      names.map(function (name) {
        return '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + '</option>';
      }).join('');
    $('categoryFilter').value = category;
    $('categoryFilter').disabled = names.length < 2;

    chips().forEach(function (chip) {
      var key = chip.getAttribute('data-filter');
      var size = summary.items.filter(function (row) { return inFilter(row, key); }).length;
      chip.setAttribute('aria-pressed', String(key === filter));
      chip.innerHTML = { all: 'All', expired: 'Expired', critical: '7 days', soon: '30 days', watch: '90 days' }[key] +
        ' <b>' + size + '</b>';
    });
  }

  function chips() { return Array.prototype.slice.call(document.querySelectorAll('.chip')); }

  chips().forEach(function (chip) {
    chip.addEventListener('click', function () {
      filter = chip.getAttribute('data-filter');
      render();
    });
  });
  $('search').addEventListener('input', function (event) {
    query = event.target.value.trim().toLowerCase();
    renderList(Model.summary(state.items, today));
  });
  $('categoryFilter').addEventListener('change', function (event) {
    category = event.target.value;
    renderList(Model.summary(state.items, today));
  });

  function clearFilters() {
    filter = 'all';
    category = 'all';
    query = '';
    $('search').value = '';
  }
  $('btnClearFilters').addEventListener('click', function () {
    clearFilters();
    render();
    $('search').focus();
  });

  function toggler(button, panel, className) {
    function set(open) {
      button.setAttribute('aria-expanded', String(open));
      if (className) panel.classList.toggle(className, open); else panel.hidden = !open;
    }
    button.addEventListener('click', function () {
      set(button.getAttribute('aria-expanded') !== 'true');
    });
    panel.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || button.getAttribute('aria-expanded') !== 'true') return;
      set(false);
      button.focus();
    });
    return set;
  }
  toggler($('btnFind'), $('tools'), 'open');
  var setFiles = toggler($('btnFiles'), $('files'));

  /* ---------- the money ---------- */

  function renderCosts(summary, view) {
    if (!summary.items.some(function (row) { return row.cents; })) {
      $('costs').innerHTML = '<p>Add a cost to an item and the yearly total shows here, month by month.</p>';
      return;
    }
    var most = Math.max.apply(null, view.months.map(function (month) { return month.cents; })) || 1;
    var total = view.months.reduce(function (sum, month) { return sum + month.cents; }, 0);
    $('costs').innerHTML =
      '<p class="sum"><b>' + Model.rand(summary.yearlyCents) + '</b> a year in renewals, about ' +
        Model.rand(Math.round(summary.yearlyCents / 1200) * 100) + ' a month</p>' +
      '<table><caption>Falling due by ' + shortDate(view.to) + '</caption>' +
      '<thead><tr><th scope="col">Month</th><th scope="col">Amount</th></tr></thead><tbody>' +
      view.months.map(function (month) {
        return '<tr><th scope="row">' + month.label + ' ' + month.year + '</th><td' +
          (month.cents ? '' : ' class="nil"') + '><i style="--share:' + (month.cents / most).toFixed(3) + '"></i>' +
          '<span>' + Model.rand(month.cents) + '</span></td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><th scope="row">Total</th><td><span>' + Model.rand(total) + '</span></td></tr></tfoot></table>' +
      '<p class="fine">An estimate, not a quote. It uses the costs you typed, unchanged, on each date they repeat, ' +
        'as at ' + shortDate(today) + '. The yearly figure spreads a five year renewal over five years. ' +
        'Anything already expired counts from its next date.</p>';
  }

  /* ---------- notices ---------- */

  function renderNotices() {
    var problem = Store.problem();
    var html = '';
    if (problem === 'full') {
      html += '<p><b>Not saved: this browser has no room left.</b> Your list is still here until you close the tab. ' +
        'Take a backup from Files, then clear some site data and try again.</p>';
    } else if (problem === 'blocked') {
      html += '<p><b>This browser will not remember your list.</b> Private browsing or blocked site data is the ' +
        'usual reason. Take a backup from Files before you close the tab.</p>';
    }
    if (Store.setAside()) {
      html += '<p><b>Some saved data could not be read.</b> What was readable is on the board. The original is kept ' +
        'in this browser under ' + Store.ASIDE + ' until you remove everything.</p>';
    }
    if ($('notices').innerHTML !== html) $('notices').innerHTML = html;
  }

  /* ---------- drawing it all ---------- */

  function render() {
    today = Model.todayIso();
    var any = state.items.length > 0;
    $('todayText').textContent = longDate(today);
    $('blank').hidden = any;
    $('hero').hidden = !any;
    $('floor').hidden = !any;
    ['btnIcs', 'btnCsvOut', 'btnExport', 'btnClear'].forEach(function (id) { $(id).disabled = !any; });
    $('foot').hidden = false;
    renderNotices();
    if (!any) { opened = {}; return; }

    var summary = Model.summary(state.items, today);
    var view = Model.horizon(state.items, today);
    renderNext(summary);
    renderStrip(view);
    renderTools(summary);
    renderList(summary);
    renderCosts(summary, view);
  }

  /* ---------- the form ---------- */

  var form = $('formItem');
  var FIELDS = ['name', 'expires', 'cycle', 'category', 'cost', 'owner', 'url', 'notes'];

  function options(names, labels) {
    return names.map(function (name, index) {
      return '<option value="' + escapeHtml(name) + '">' + escapeHtml(labels[index]) + '</option>';
    }).join('');
  }

  function openForm(item) {
    var values = item || draft || { cycle: 'annual', category: Model.CATEGORIES[0] };
    var names = Model.CATEGORIES.slice();
    /* A category that came in with a spreadsheet has to survive an edit. */
    if (values.category && names.indexOf(values.category) === -1) names.push(values.category);
    $('fCategory').innerHTML = options(names, names);

    editingId = item ? item.id : null;
    FIELDS.forEach(function (name) { form.elements[name].value = values[name] || ''; });
    if (item && !form.elements.cycle.value) form.elements.cycle.value = 'none';
    ['Name', 'Expires', 'Cost', 'Url'].forEach(function (key) { flag(key, ''); });
    $('formTitle').textContent = item ? 'Edit item' : 'Add an item';
    $('btnSubmit').textContent = item ? 'Save changes' : 'Add to the board';
    $('itemDialog').showModal();
    $('fName').focus();
  }

  function flag(key, message) {
    $('e' + key).textContent = message;
    if (message) $('f' + key).setAttribute('aria-invalid', 'true');
    else $('f' + key).removeAttribute('aria-invalid');
    return Boolean(message);
  }

  function read() {
    var out = {};
    FIELDS.forEach(function (name) { out[name] = form.elements[name].value.trim(); });
    return out;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var values = read();
    var cost = Csv.readCost(values.cost);
    var year = Number(values.expires.slice(0, 4));
    var wrong = [];

    if (flag('Name', values.name ? '' : 'Give it a name you will recognise.')) wrong.push('fName');
    if (flag('Expires', !Store.isDate(values.expires) ? 'Pick the full date it expires: day, month and year.'
      : year < 1990 || year > 2150 ? 'Check the year. ' + year + ' does not look right.' : '')) wrong.push('fExpires');
    if (flag('Cost', cost.error ? 'Use a plain amount such as 1250 or 1250.50, or leave it empty.' : '')) wrong.push('fCost');
    if (flag('Url', values.url && !Model.safeUrl(values.url)
      ? 'Start the link with https:// and leave out spaces.' : '')) wrong.push('fUrl');
    if (wrong.length) { $(wrong[0]).focus(); return; }

    var was = editingId ? find(editingId) : null;
    values.id = was ? was.id : Store.uid();
    values.cost = cost.value;
    /* The remembered day of the month belongs to the date it came with. */
    if (was && was.expires === values.expires && was.cycle === values.cycle) values.anchorDay = was.anchorDay;
    var item = Store.clean(values);

    if (!was) draft = null;
    $('itemDialog').close('saved');
    change(was ? state.items.map(function (row) { return row.id === item.id ? item : row; })
      : state.items.concat(item), (was ? 'Saved ' : 'Added ') + item.name + '.');
    showItem(item.id);
  });

  /* Closing a half filled form keeps what was typed for the next time. */
  $('itemDialog').addEventListener('close', function () {
    if ($('itemDialog').returnValue !== 'saved' && !editingId) {
      var values = read();
      draft = values.name || values.expires || values.cost || values.owner || values.url || values.notes
        ? values : null;
    }
    $('itemDialog').returnValue = '';
    editingId = null;
  });
  $('btnFormClose').addEventListener('click', function () { $('itemDialog').close(); });
  $('btnAdd').addEventListener('click', function () { openForm(null); });
  $('btnFirst').addEventListener('click', function () { openForm(null); });

  /* ---------- questions ---------- */

  /* In the page, because confirm() is blocked when this is shown in a frame. */
  var onYes = null;
  function ask(text, yes, action) {
    $('askText').textContent = text;
    $('askYes').textContent = yes;
    $('askNo').hidden = !action;
    onYes = action || null;
    $('askDialog').showModal();
  }
  function tell(text) { ask(text, 'OK', null); }
  $('askYes').addEventListener('click', function () {
    var action = onYes;
    $('askDialog').close();
    if (action) action();
  });
  $('askNo').addEventListener('click', function () { $('askDialog').close(); });

  /* ---------- files out ---------- */

  function download(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  $('btnExport').addEventListener('click', function () {
    download('renewal-radar-' + today + '.json', JSON.stringify(state, null, 2), 'application/json');
  });
  $('btnCsvOut').addEventListener('click', function () {
    download('renewal-radar-' + today + '.csv',
      Csv.toCsv(Model.decorateAll(state.items, today), Model.CYCLES), 'text/csv;charset=utf-8');
  });
  $('btnIcs').addEventListener('click', function () {
    download('renewal-radar.ics', Model.toIcs(state.items, today), 'text/calendar;charset=utf-8');
  });

  /* ---------- files in ---------- */

  function picker(button, input, use) {
    $(button).addEventListener('click', function () { $(input).click(); });
    $(input).addEventListener('change', function (event) {
      var file = event.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () { use(String(reader.result)); };
      reader.onerror = function () {
        tell('That file could not be read from disk. If it is open in another program, close it there and try again.');
      };
      reader.readAsText(file);
      event.target.value = '';
    });
  }

  picker('btnImport', 'fileInput', function (text) {
    var data;
    try {
      data = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch (error) {
      tell('That is not a backup file. Pick the .json file this tool saved, or use Spreadsheet (CSV) for a list from Excel.');
      return;
    }
    var incoming = Store.migrate(data).items;
    var lost = Store.rowsIn(data).length - incoming.length;
    if (!incoming.length) {
      tell('There was nothing usable in that file. Every item needs a name and an expiry date.');
      return;
    }
    function use() {
      clearFilters();
      setFiles(false);
      change(incoming, 'Brought in ' + count(incoming.length, 'item', 'items') + '.' +
        (lost ? ' ' + count(lost, 'row', 'rows') + ' had no name or no real date and stayed behind.' : ''));
      $('listTitle').focus();
    }
    if (!state.items.length) { use(); return; }
    ask('Replace the ' + count(state.items.length, 'item', 'items') + ' on the board with ' +
      incoming.length + ' from this file?', 'Replace', use);
  });

  var waiting = '';
  picker('btnCsv', 'csvInput', function (text) { importCsv(text, 'ask'); });

  function importCsv(text, order) {
    var review = Csv.review(text, state.items, { dateOrder: order });
    if (review.needsOrder) { askOrder(text, review.order); return; }

    var added = review.added.map(function (fields) {
      return Store.clean(Object.assign({ id: Store.uid() }, fields));
    }).filter(Boolean);
    setFiles(false);
    if (added.length) {
      clearFilters();
      change(state.items.concat(added), 'Added ' + count(added.length, 'item', 'items') + ' from the spreadsheet.');
    }
    showReport(review, added.length);
  }

  /* Nothing in the file says which way round 04/05/2026 is, so the person who
     knows the file does. */
  function askOrder(text, found) {
    var entry = found.unclear[0];
    var match = /^(\d+)\D(\d+)\D(\d+)$/.exec(entry.value);
    var a = Number(match[1]);
    var b = Number(match[2]);
    function said(day, month) { return day + ' ' + Model.MONTHS[month - 1] + ' ' + match[3]; }

    waiting = text;
    $('orderText').textContent = (found.dayFirst && found.monthFirst
      ? 'This file has dates written both ways, so ' : '') +
      count(found.unclear.length, 'date', 'dates') + ' could be read two ways. The first is ' + entry.value +
      ' on line ' + entry.line + (entry.label ? ', ' + entry.label : '') + '.';
    $('orderDay').innerHTML = '<b>Day first</b> <span>' + escapeHtml(entry.value) + ' is ' + said(a, b) + '</span>';
    $('orderMonth').innerHTML = '<b>Month first</b> <span>' + escapeHtml(entry.value) + ' is ' + said(b, a) + '</span>';
    $('orderDialog').showModal();
  }
  function answerOrder(order) {
    $('orderDialog').close();
    importCsv(waiting, order);
    waiting = '';
  }
  $('orderDay').addEventListener('click', function () { answerOrder('dmy'); });
  $('orderMonth').addEventListener('click', function () { answerOrder('mdy'); });
  $('orderCancel').addEventListener('click', function () { $('orderDialog').close(); });

  function reportList(title, rows) {
    if (!rows.length) return '';
    return '<h3>' + title + '</h3><ul>' + rows.map(function (row) {
      return '<li><b>Line ' + row.line + (row.label ? ', ' + escapeHtml(row.label) : '') + '</b> ' +
        escapeHtml(row.reason) + '</li>';
    }).join('') + '</ul>';
  }

  function showReport(review, added) {
    var html = '<div class="report-head"><h2 id="reportTitle" tabindex="-1">Spreadsheet import</h2>' +
      '<button type="button" class="btn" id="btnReportClose">Dismiss</button></div>';
    if (!review.ok) {
      html += '<p><b>Nothing was imported.</b> ' + escapeHtml(review.error) + '</p>';
    } else {
      html += '<p>Added ' + count(added, 'item', 'items') + '. ' +
        (review.duplicates.length || review.rejected.length ? '' : 'Every row was usable.') + '</p>';
      var settled = review.order && (review.order.order === 'dmy' ? review.order.dayFirst : review.order.monthFirst);
      if (settled && review.order.unclear.length) {
        html += '<p>Dates were read ' + (review.order.order === 'dmy' ? 'day' : 'month') +
          ' first, because ' + escapeHtml(settled.value) + ' on line ' + settled.line +
          ' can only be read that way.</p>';
      }
      html += reportList('Left out as duplicates: ' + review.duplicates.length, review.duplicates) +
        reportList('Could not be used: ' + review.rejected.length, review.rejected);
      if (review.rejected.length) html += '<p>Fix those lines and bring the file in again. What is already here will be skipped.</p>';
    }
    $('report').innerHTML = html;
    $('report').hidden = false;
    $('btnReportClose').addEventListener('click', function () {
      $('report').hidden = true;
      $('report').innerHTML = '';
      (state.items.length ? $('listTitle') : $('btnTry')).focus();
    });
    $('reportTitle').focus();
  }

  /* ---------- sample and clear ---------- */

  function loadSample() {
    var had = state.items.length;
    clearFilters();
    setFiles(false);
    change(Store.migrate(Model.freshSample(SampleData, today)).items, had ? 'Loaded the sample.' : '');
    $('listTitle').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  $('btnTry').addEventListener('click', loadSample);
  $('btnSample').addEventListener('click', function () {
    if (!state.items.length) { loadSample(); return; }
    ask('Replace the ' + count(state.items.length, 'item', 'items') + ' on the board with the sample?',
      'Replace', loadSample);
  });

  $('btnClear').addEventListener('click', function () {
    ask('Remove ' + count(state.items.length, 'item', 'items') +
      ' from the board and from this browser? You can undo it until you close the page.',
      'Remove everything', function () {
        var before = state.items;
        state = Store.empty();
        draft = null;
        Store.clear();
        clearFilters();
        setFiles(false);
        $('report').hidden = true;
        offerUndo('The board is empty.', before);
        render();
        $('btnTry').focus();
      });
  });

  /* ---------- start, and keeping up ---------- */

  $('fCycle').innerHTML = options(Object.keys(Model.CYCLES), Object.keys(Model.CYCLES).map(function (key) {
    return Model.CYCLES[key].label;
  }));
  document.querySelector('.blank-board').innerHTML =
    new Array(6).join('<p>' + new Array(17).join('<span class="flap"></span>') + '</p>');

  /* The lanes on the strip depend on its width. */
  var lastWidth = 0;
  window.addEventListener('resize', function () {
    var width = $('strip').clientWidth;
    if (!state.items.length || width === lastWidth) return;
    lastWidth = width;
    renderStrip(Model.horizon(state.items, today));
  });

  /* A board left open overnight has to turn over at midnight. */
  function turnOver() { if (Model.todayIso() !== today) render(); }
  setInterval(turnOver, 30000);
  document.addEventListener('visibilitychange', turnOver);

  /* The same list open in a second tab. Without this, whichever tab saved last
     would quietly undo the other. */
  window.addEventListener('storage', function (event) {
    if (event.key !== Store.KEY && event.key !== null) return;
    state = Store.load();
    closeUndo();
    render();
  });

  render();
})();
