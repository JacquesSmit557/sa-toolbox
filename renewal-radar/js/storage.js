/* storage.js
   Local storage with a version stamp and validation on the way in, so a
   corrupted or hand edited file cannot take the app down. Reading and writing
   are judged separately: a browser whose storage is full can still show what
   it already holds, and one that has it blocked can still be used for the
   length of a visit. */

const Store = (function () {
  const KEY = 'renewal-radar/v1';
  const ASIDE = 'renewal-radar/unreadable';
  const VERSION = 1;

  function empty() {
    return { version: VERSION, items: [] };
  }

  function uid() {
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function isDate(value) {
    const match = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1) return false;
    return day <= new Date(Date.UTC(Number(match[1]), month, 0)).getUTCDate();
  }

  /* One line, trimmed, and never cut through the middle of a character. */
  function line(value, length) {
    if (value === null || value === undefined || typeof value === 'object') return '';
    return String(value).replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim()
      .slice(0, length).replace(/[\ud800-\udbff]$/, '');
  }

  function link(value) {
    const text = line(value, 2000);
    return text.length <= 300 && /^https?:\/\/[^\s<>"\\]+$/i.test(text) ? text : '';
  }

  function clean(item) {
    if (!item || typeof item !== 'object') return null;
    if (!isDate(item.expires)) return null;
    const name = line(item.name, 80);
    if (!name) return null;
    const cost = Math.round(Number(item.cost) * 100) / 100;
    const anchor = Math.floor(Number(item.anchorDay));
    const out = {
      /* The id ends up in the page and in the calendar file, so an imported
         one has to look like an id. */
      id: /^[A-Za-z0-9_-]{1,64}$/.test(String(item.id || '')) ? String(item.id) : uid(),
      name: name,
      category: line(item.category, 40) || 'Other',
      expires: item.expires,
      cycle: /^[A-Za-z]{1,12}$/.test(String(item.cycle || '')) ? String(item.cycle) : 'none',
      cost: cost > 0 && cost <= 1e9 ? cost : 0,
      owner: line(item.owner, 60),
      url: link(item.url),
      notes: line(item.notes, 160)
    };
    if (anchor > 28 && anchor <= 31) out.anchorDay = anchor;
    return out;
  }

  function rowsIn(data) {
    if (Array.isArray(data)) return data;
    return data && typeof data === 'object' && Array.isArray(data.items) ? data.items : [];
  }

  function migrate(data) {
    const out = empty();
    const used = {};
    out.items = rowsIn(data).map(clean).filter(Boolean).map(function (item) {
      while (Object.prototype.hasOwnProperty.call(used, item.id)) item.id = uid();
      used[item.id] = true;
      return item;
    });
    return out;
  }

  /* `reach` returns the browser's storage. Merely asking for it throws when
     site data is blocked, so it is asked for inside the try every time. */
  function open(reach) {
    /* '' while all is well, otherwise 'blocked' or 'full'. */
    let problem = '';
    let setAside = 0;

    function why(error) {
      const name = String((error && error.name) || '');
      return /quota/i.test(name) || (error && (error.code === 22 || error.code === 1014))
        ? 'full' : 'blocked';
    }

    function put(key, value) {
      try {
        reach().setItem(key, value);
        return '';
      } catch (error) {
        return why(error);
      }
    }

    function load() {
      setAside = 0;
      let raw;
      try {
        raw = reach().getItem(KEY);
      } catch (error) {
        problem = 'blocked';
        return empty();
      }
      problem = put('renewal-radar/probe', '1');
      try { reach().removeItem('renewal-radar/probe'); } catch (error) { /* nothing to undo */ }
      if (!raw) return empty();

      let data = null;
      try { data = JSON.parse(raw); } catch (error) { data = null; }
      const out = migrate(data);
      const lost = data === null ? 1 : rowsIn(data).length - out.items.length;
      /* The next save would write over whatever could not be read, so the
         original text is put to one side first. */
      if (lost > 0 && !put(ASIDE, raw)) setAside = lost;
      return out;
    }

    function save(data) {
      problem = put(KEY, JSON.stringify(data));
      return !problem;
    }

    function clear() {
      try {
        reach().removeItem(KEY);
        reach().removeItem(ASIDE);
        problem = '';
        return true;
      } catch (error) {
        problem = 'blocked';
        return false;
      }
    }

    return {
      load: load, save: save, clear: clear,
      problem: function () { return problem; },
      setAside: function () { return setAside; }
    };
  }

  const browser = open(function () { return window.localStorage; });

  return {
    VERSION: VERSION, KEY: KEY, ASIDE: ASIDE,
    empty: empty, uid: uid, clean: clean, migrate: migrate, rowsIn: rowsIn,
    isDate: isDate, open: open,
    load: browser.load, save: browser.save, clear: browser.clear,
    problem: browser.problem, setAside: browser.setAside
  };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = Store; }
