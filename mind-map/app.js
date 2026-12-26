'use strict';

// THE MIND MAP ON THE PHONE (the game repo's Notes/DESIGN_NOTES.md, "THE MIND MAP" - "HOW IT WORKS ON THE PHONE" and
// "THE PHONE APP'S FIRST VERSION"): the sync repo's mindmap/Mind Map.md, drawn as Unity's Mind Map window draws it
// (MindMapWindow.cs) - read here by map.js, Unity's reader rule for rule. This step reads and shows it: it opens where
// it was left, one finger pans and two zoom, a branch folds at its root's mark, Find goes to a topic by its words, and
// a tap on a topic shows its note. Editing and sending come next.
const { $, toast } = App;
const store = App.store('mm');

const PATH = 'mindmap/Mind Map.md';
const BASE = 12, PAD_X = 8, PAD_Y = 5, LEAST_WORDS = 40;    // Unity's, at zoom 1
const READABLE = 0.4;    // further out, no words or marks (Unity's MapView.CardText.From)
const FARTHEST = 0.02, CLOSEST = 1.5;

let text = store.get('text', null);          // the map's file, as last fetched
let fetched = store.get('fetched', null);    // when
let copies = store.get('copies', null);      // the phone-images branch's copies.txt
let dims = store.get('dims', {});            // a picture source's width and height, so it lays out before it loads
let folded = new Set(store.get('folded', []));
let view = store.get('view', null);          // { x, y, s }
let map = null;
let boxes = new Map();                       // a topic -> { el, x, y, w, h }
let selected = null;                         // a topic
let found = [], foundAt = -1;

// ---- Colors, as Unity draws them ----------------------------------------------------------------

// SIMPLEMIND'S DARK LOOK (Unity's PaintFor): a card is its color exactly; on one of the palette's eight the words
// are a light tint of it, on his own fill white or ink as it's dark or light; the wires and the card's edge its hue
// brightened; no color at all is a dark gray card.
const Paint = {
  NONE: { card: '#333336', words: '#dbdbdb', wire: '#808080', edge: '#57575a' },

  of(t) {
    for (let at = t; at; at = at.parent)
      if (at.color)
        return Paint.for(at.color);
    return Paint.NONE;
  },

  for(color) {
    const c = Paint.parse(color);
    if (!c)
      return Paint.NONE;
    const [h, s, v] = Paint.hsv(c);
    const bright = s < 0.08 ? [0.75, 0.75, 0.75] : Paint.rgb(h, Math.max(s, 0.7), Math.min(0.85, Math.max(0.85, v * 2)));    // MapView.Colors.Bright
    const words = Choices.COLORS.includes(color) ? Paint.rgb(h, 0.25, 0.97)
      : 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] < 0.5 ? [0.96, 0.96, 0.96] : [0.13, 0.13, 0.13];
    return { card: Paint.css(c), words: Paint.css(words), wire: Paint.css(bright), edge: Paint.css(c.map((x, i) => x + (bright[i] - x) * 0.5)) };
  },

  // "#rgb", "#rgba", "#rrggbb" or "#rrggbbaa", as 0-1 channels; null for anything else.
  parse(color) {
    const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color || '');
    if (!m)
      return null;
    const hex = m[1].length <= 4 ? [...m[1]].map((x) => x + x).join('') : m[1];
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  },

  hsv([r, g, b]) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d > 0)
      h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, max > 0 ? d / max : 0, max];
  },

  rgb(h, s, v) {
    const f = (n) => {
      const k = (n + h * 6) % 6;
      return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    };
    return [f(5), f(3), f(1)];
  },

  css(c) {
    return '#' + c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('');
  },
};

// ---- Pictures -----------------------------------------------------------------------------------

// THE PHONE'S COPIES (DESIGN_NOTES, "PHONE COPIES OF PICTURES"): Unity makes each picture a copy the size it's drawn
// at, on the sync repo's phone-images branch, and copies.txt there says which is which. The phone looks for its
// picture's source and size; failing that, that source's nearest copy, stretched; failing that, the source.
function copyList() {
  const bySource = new Map();
  for (const raw of (copies || '').split('\n')) {
    const parts = raw.trim().split(' ');
    if (parts.length !== 4 || parts[0].startsWith('#') || !/^\d+$/.test(parts[1]) || !/^\d+$/.test(parts[2]))
      continue;
    if (!bySource.has(parts[0]))
      bySource.set(parts[0], []);
    bySource.get(parts[0]).push({ longest: +parts[1], size: +parts[2], copy: parts[3] });
  }
  return bySource;
}

// The longest side a picture's copy is made at - Unity's PhoneCopies.SizeFor: the scale as the file writes it, to
// two places, rounded as C# rounds (a half to the even).
function sizeFor(longest, scale) {
  const round2 = (v) => {
    const r = v * 100, f = Math.floor(r);
    return (r - f === 0.5 ? (f % 2 === 0 ? f : f + 1) : Math.round(r)) / 100;
  };
  return Math.min(longest, Math.floor(Math.min(longest, 200) * round2(scale) / round2(MapData.USUAL) * 1.5 * 2 + 0.5));
}

// Where a picture comes from: { path, ref, longest } - ref the branch (null for the settings' own), longest the
// source's longest side when it's a copy.
function pictureFile(p, bySource) {
  const file = p.file || '';
  if (!file.startsWith('images/'))
    return { path: 'mindmap/' + file, ref: null };
  const source = file.slice('images/'.length);
  const lines = bySource.get(source);
  if (!lines)
    return { path: 'mindmap/' + file, ref: null };
  const size = sizeFor(lines[0].longest, p.scale);
  const line = lines.find((l) => l.size === size) || lines.reduce((a, b) => (Math.abs(b.size - size) < Math.abs(a.size - size) ? b : a));
  return line.copy === '-' ? { path: 'mindmap/' + file, ref: null } : { path: line.copy, ref: 'phone-images', longest: line.longest };
}

// A picture's size at zoom 1 (Unity's PictureSize): at the usual scale its own pixels, but never more than 200
// across; its scale against the usual makes it bigger or smaller from there.
function pictureSize(p) {
  const d = dims[(p.file || '').replace(/^images\//, '')];
  const [w, h] = d || [40, 30];
  const k = Math.min(1, 200 / Math.max(w, h)) * p.scale / MapData.USUAL;
  return { w: w * k, h: h * k };
}

// Pictures kept on the phone, so they show with no signal: GitHub's bytes, by branch and path.
const PICTURES = 'mind-map-pictures';
const pictureUrls = new Map();    // key -> a promise of an object URL

function pictureKey({ path, ref }) {
  return 'https://pictures.invalid/' + encodeURIComponent(ref || GitHub.branch()) + '/' + path.split('/').map(encodeURIComponent).join('/');
}

function pictureUrl(where) {
  const key = pictureKey(where);
  if (!pictureUrls.has(key))
    pictureUrls.set(key, (async () => {
      const cache = 'caches' in window ? await caches.open(PICTURES) : null;
      const kept = cache && await cache.match(key);
      let blob = kept ? await kept.blob() : null;
      if (!blob) {
        blob = await GitHub.call(where.path, { blob: true, ref: where.ref || undefined });
        if (!blob)
          throw new Error('not found: ' + where.path);
        if (cache)
          await cache.put(key, new Response(blob));
      }
      return URL.createObjectURL(blob);
    })().catch((e) => {
      pictureUrls.delete(key);    // tried again at the next drawing
      throw e;
    }));
  return pictureUrls.get(key);
}

// Pictures the map no longer uses, let go of.
async function tidyPictures(bySource) {
  if (!map || !('caches' in window))
    return;
  const wanted = new Set(MapData.all(map).flatMap((t) => t.pictures).map((p) => pictureKey(pictureFile(p, bySource))));
  const cache = await caches.open(PICTURES);
  for (const request of await cache.keys())
    if (!wanted.has(request.url))
      await cache.delete(request);
}

let redrawTimer = 0;
function pictureArrived(img, p, where) {
  const w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h)
    return;
  const k = where.longest ? where.longest / Math.max(w, h) : 1;    // a copy: the source's size, from its longest side
  const source = (p.file || '').replace(/^images\//, '');
  const size = [Math.round(w * k), Math.round(h * k)];
  const before = dims[source];
  if (before && before[0] === size[0] && before[1] === size[1])
    return;
  dims[source] = size;
  store.set('dims', dims);
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(render, 100);    // laid out at its real size, once the pictures that came are in
}

// ---- Drawing ------------------------------------------------------------------------------------

// Markdown's **bold** and *italic* as HTML - Unity's Rich - its heading style's round it all, the icon in front.
function rich(t) {
  let html = t.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  html = html.replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>');
  html = html.replace(/(?<![*\w])\*(?!\s)([\s\S]+?)(?<!\s)\*(?![*\w])/g, '<i>$1</i>');
  if (t.style > 0) {
    const look = Headings.look(map, t);
    if (look.italic)
      html = '<i>' + html + '</i>';
    if (look.bold)
      html = '<b>' + html + '</b>';
  }
  const icon = t.icon && !MapData.isImage(t.icon) ? t.icon.replace(/&/g, '&amp;').replace(/</g, '&lt;') + ' ' : '';
  return icon + html;
}

// WHAT'S INSIDE A TOPIC (Unity's LayOut): its portraits in a row on the left, its words beside them, along the row's
// bottom unless aligned otherwise; its illustrations under both, each centered across. A width set by its grip is
// the card's, the words wrapping in what the portraits leave of it.
function topicElement(t, bySource) {
  const el = document.createElement('div');
  el.className = 'topic';
  const paint = Paint.of(t);
  el.style.background = paint.card;
  el.style.color = paint.words;
  el.style.setProperty('--edge', paint.edge);
  const look = Headings.look(map, t), { align, valign } = Headings.align(map, t);
  el.style.fontSize = BASE * look.size + 'px';
  if (align !== 'left')
    el.classList.add(align);
  if (valign !== 'bottom')
    el.classList.add(valign === 'center' ? 'vcenter' : 'vtop');

  const row = document.createElement('div');
  row.className = 'row';
  const picture = (p) => {
    const img = document.createElement('img');
    const { w, h } = pictureSize(p);
    img.style.width = w + 'px';
    img.style.height = h + 'px';
    img.alt = '';
    const where = pictureFile(p, bySource);
    pictureUrl(where).then((url) => {
      img.addEventListener('load', () => pictureArrived(img, p, where), { once: true });
      img.src = url;
    }, () => {});
    return img;
  };
  const portraits = t.pictures.filter((p) => p.beside);
  for (const p of portraits)
    row.appendChild(picture(p));
  const words = document.createElement('div');
  words.className = 'words';
  if (t.check != null) {
    const tick = document.createElement('span');
    tick.className = 'tick';
    tick.textContent = t.check ? '✓' : '';
    words.appendChild(tick);
  }
  const said = document.createElement('div');
  said.className = 'text';
  said.innerHTML = '<span>' + rich(t) + '</span>';
  words.appendChild(said);
  if (t.width != null) {
    el.classList.add('wraps');
    words.style.width = Math.max(LEAST_WORDS, t.width - PAD_X * 2 - portraits.reduce((sum, p) => sum + pictureSize(p).w + PAD_X, 0)) + 'px';
  }
  row.appendChild(words);
  el.appendChild(row);
  for (const p of t.pictures.filter((p) => !p.beside))
    el.appendChild(picture(p));

  // marks: a note, a web link, a branch that folds
  if (t.note.length > 0)
    el.appendChild(mark('note', '≡'));
  if (t.url)
    el.appendChild(mark('url', '↗'));
  if (t.children.length > 0) {
    const fold = document.createElement('div');
    fold.className = 'fold ' + foldSide(t);
    fold.textContent = folded.has(t.id) ? '+' : '−';
    el.appendChild(fold);
  }
  if (t === selected)
    el.classList.add('picked');
  else if (found.includes(t))
    el.classList.add('found');
  return el;
}

function mark(kind, symbol) {
  const el = document.createElement('div');
  el.className = 'mark ' + kind;
  el.textContent = symbol;
  return el;
}

// The fold mark sits on the side its children are - below or above, in a vertical branch.
function foldSide(t) {
  if (vertical(t))
    return t.children.reduce((sum, c) => sum + c.at.y, 0) / t.children.length < 0 ? 'up' : 'down';
  return t.children.reduce((sum, c) => sum + c.at.x, 0) / t.children.length < 0 ? 'left' : 'right';
}

// A VERTICAL BRANCH: Down or Across on a topic is for it and everything under it - the nearest above decides.
// Radial is for a topic's own wires alone, and decides nothing here.
function vertical(t) {
  for (let at = t; at; at = at.parent)
    if (at.layout === 'vertical')
      return true;
    else if (at.layout === 'across')
      return false;
  return false;
}

function render() {
  const topics = $('#topics');
  topics.textContent = '';
  boxes = new Map();
  if (!map)
    return;
  const bySource = copyList();
  const add = (t) => {
    const el = topicElement(t, bySource);
    topics.appendChild(el);
    boxes.set(t, { el });
    if (!folded.has(t.id))
      t.children.forEach(add);
  };
  map.roots.forEach(add);
  // each box its size from what's in it, centered on where its topic is
  for (const [t, box] of boxes) {
    box.w = box.el.offsetWidth;
    box.h = box.el.offsetHeight;
    const spot = MapData.spot(t);
    box.x = spot.x - box.w / 2;
    box.y = spot.y - box.h / 2;
    box.el.style.left = box.x + 'px';
    box.el.style.top = box.y + 'px';
  }
  renderLines();
  fitLimits();
}

// The branch lines and the cross-links (Unity's Draw): a wire from the parent's side facing the child to the child's
// side facing back - leaving leftward for a branch on the left; in a vertical branch, from the parent's bottom to the
// child's top; from a radial topic, straight from its middle to each child's. A cross-link straight from edge to
// edge, dashed unless it's solid, with an arrow and its label.
function renderLines() {
  const NS = 'http://www.w3.org/2000/svg';
  const wires = $('#wires'), links = $('#links');
  wires.textContent = '';
  links.innerHTML = '<defs><marker id="arrow" markerUnits="strokeWidth" markerWidth="6" markerHeight="6" refX="4.5" refY="2.5" orient="auto">'
    + '<path d="M0,0 L4.5,2.5 L0,5" fill="none" stroke="#b89eff" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>';
  const center = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  for (const [t, to] of boxes) {
    const from = t.parent && boxes.get(t.parent);
    if (!from)
      continue;
    let d;
    if (t.parent.layout === 'radial')
      d = Lines.straightPath(center(from), center(to));
    else if (vertical(t.parent)) {
      const down = center(to).y >= center(from).y;
      d = Lines.wirePath({ x: center(from).x, y: down ? from.y + from.h : from.y }, { x: center(to).x, y: down ? to.y : to.y + to.h }, down ? Lines.DOWN : Lines.UP);
    } else {
      const right = center(to).x >= center(from).x;
      d = Lines.wirePath({ x: right ? from.x + from.w : from.x, y: center(from).y }, { x: right ? to.x : to.x + to.w, y: center(to).y }, right ? 1 : -1);
    }
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    path.style.stroke = Paint.of(t).wire;
    wires.appendChild(path);
  }
  const byId = MapData.byId(map);
  for (const [t, fromBox] of boxes)
    for (const link of t.links) {
      const target = byId.get(link.to ?? '');
      const toBox = target && boxes.get(target);
      if (!toBox)
        continue;
      const start = edge(fromBox, center(toBox)), end = edge(toBox, center(fromBox));
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', Lines.straightPath(start, end));
      path.setAttribute('marker-end', 'url(#arrow)');
      if (!link.solid)
        path.classList.add('dashed');
      links.appendChild(path);
      if (link.label) {
        const label = document.createElementNS(NS, 'text');
        label.setAttribute('x', (start.x + end.x) / 2);
        label.setAttribute('y', (start.y + end.y) / 2);
        label.textContent = link.label;
        links.appendChild(label);
      }
    }
}

// Where the line from a spot toward the box's middle meets its edge.
function edge(b, from) {
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const dx = from.x - c.x, dy = from.y - c.y;
  if (dx === 0 && dy === 0)
    return c;
  const t = Math.min(Math.abs(b.w / 2 / (dx || 1e-5)), Math.abs(b.h / 2 / (dy || 1e-5)));
  return { x: c.x + dx * Math.min(1, t), y: c.y + dy * Math.min(1, t) };
}

// ---- The view -----------------------------------------------------------------------------------

let least = 0.25;    // how far out: until the whole map fits, with a margin - never less far than 25%, never past 2%

function fitLimits() {
  if (!boxes.size)
    return;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const b of boxes.values()) {
    left = Math.min(left, b.x);
    top = Math.min(top, b.y);
    right = Math.max(right, b.x + b.w);
    bottom = Math.max(bottom, b.y + b.h);
  }
  const rect = $('#map').getBoundingClientRect();
  const fit = 0.9 * Math.min(rect.width / Math.max(1, right - left), rect.height / Math.max(1, bottom - top));
  least = Math.min(0.25, Math.max(FARTHEST, fit));
}

function applyView() {
  const world = $('#world');
  world.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`;
  world.style.setProperty('--s', view.s);
  $('#map').classList.toggle('far', view.s < READABLE);
}

function centerOn(t) {
  const rect = $('#map').getBoundingClientRect();
  const spot = MapData.spot(t);
  view = { s: view ? view.s : 1, x: 0, y: 0 };
  view.x = rect.width / 2 - spot.x * view.s;
  view.y = rect.height * 0.4 - spot.y * view.s;    // above the middle: a note's sheet comes up from the bottom
  applyView();
  store.set('view', view);
}

// ---- Tapping ------------------------------------------------------------------------------------

function topicOf(el) {
  for (const [t, box] of boxes)
    if (box.el === el)
      return t;
  return null;
}

function press(e) {
  const fold = e.target.closest('.fold');
  if (fold)
    return { fold: topicOf(fold.parentElement) };
  const card = e.target.closest('.topic');
  return card ? { topic: topicOf(card) } : null;    // a drag from a topic pans, as from anywhere: nothing moves yet
}

function tap(g) {
  if (g.fold) {
    if (folded.has(g.fold.id))
      folded.delete(g.fold.id);
    else
      folded.add(g.fold.id);
    store.set('folded', [...folded]);
    render();
    return;
  }
  select(g.topic || null);
}

function select(t) {
  selected = t;
  for (const [x, box] of boxes) {
    box.el.classList.toggle('picked', x === selected);
    box.el.classList.toggle('found', x !== selected && found.includes(x));
  }
  renderSheet();
}

// Its note and web link, from the bottom, while it's selected.
function renderSheet() {
  const sheet = $('#sheet');
  if (!selected || (!selected.note && !selected.url)) {
    sheet.hidden = true;
    return;
  }
  sheet.textContent = '';
  const title = document.createElement('h2');
  title.textContent = MapData.name(selected) || '(no words)';
  sheet.appendChild(title);
  if (selected.url) {
    const a = document.createElement('a');
    a.href = selected.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = selected.url;
    sheet.appendChild(a);
  }
  if (selected.note) {
    const note = document.createElement('div');
    note.className = 'note';
    note.textContent = selected.note;
    sheet.appendChild(note);
  }
  sheet.hidden = false;
  sheet.scrollTop = 0;
}

// ---- Finding ------------------------------------------------------------------------------------

// Topics whose words or note have the search in them (Unity's Find); Next goes to the next. Going to one unfolds
// its branch to it.
function find(next) {
  const words = $('#search-text').value.trim().toLowerCase();
  found = !words || !map ? [] : MapData.all(map).filter((t) => t.text.toLowerCase().includes(words) || t.note.toLowerCase().includes(words));
  if (!found.length) {
    foundAt = -1;
    $('#search-count').textContent = words ? 'none' : '';
    select(selected);
    return;
  }
  foundAt = next ? (foundAt + 1) % found.length : 0;
  $('#search-count').textContent = `${foundAt + 1} of ${found.length}`;
  goTo(found[foundAt]);
}

function goTo(t) {
  let unfolded = false;
  for (let up = t.parent; up; up = up.parent)
    unfolded = folded.delete(up.id) || unfolded;
  if (unfolded) {
    store.set('folded', [...folded]);
    render();
  }
  centerOn(t);
  select(t);
}

// ---- Getting the map ----------------------------------------------------------------------------

function status(words) {
  $('#status').textContent = words;
}

function load() {
  try {
    map = MapText.read(text);
  } catch (e) {
    map = null;
    status('The map\'s file couldn\'t be read: ' + e.message);
    return false;
  }
  const byId = MapData.byId(map);
  selected = selected && byId.get(selected.id) || null;
  found = [];
  render();
  if (!view && map.roots.length) {
    view = { s: 0.8, x: 0, y: 0 };
    centerOn(map.roots[0]);
  }
  if (!view)
    return true;
  view.s = Math.min(CLOSEST, Math.max(least, view.s));
  applyView();
  renderSheet();
  return true;
}

let lastRefresh = 0;
async function refresh() {
  lastRefresh = Date.now();
  if (!GitHub.ready()) {
    status('Set the sync repo in Settings to get the map.');
    return;
  }
  status(text ? 'Getting the latest…' : 'Getting the map…');
  try {
    const [got, list] = await Promise.all([
      GitHub.call(PATH, { raw: true }),
      GitHub.call('copies.txt', { raw: true, ref: 'phone-images' }).catch(() => copies),
    ]);
    if (got == null) {
      status('There\'s no mind map in the sync repo yet (mindmap/Mind Map.md).');
      return;
    }
    fetched = new Date().toISOString();
    store.set('fetched', fetched);
    const newList = list !== copies;
    copies = list;
    store.set('copies', copies);
    if (got !== text) {
      text = got;
      store.set('text', text);
      load();
    } else if (newList)
      render();
    status('Up to date, ' + App.when(fetched));
    tidyPictures(copyList()).catch(() => {});
  } catch (e) {
    const offline = !navigator.onLine || e instanceof TypeError;
    status((text ? `The copy from ${App.when(fetched)}. ` : '') + (offline ? 'No signal.' : e.message));
  }
}

// ---- Starting -----------------------------------------------------------------------------------

let viewTimer = 0;
View.attach($('#map'), {
  view: () => view,
  set: (v) => {
    view = v;
    applyView();
    clearTimeout(viewTimer);
    viewTimer = setTimeout(() => store.set('view', view), 400);    // a wheel's zoom too, which has no end of its own
  },
  get min() { return least; },
  max: CLOSEST,
  press,
  tap,
  done: () => store.set('view', view),
});

$('#refresh').addEventListener('click', refresh);
$('#open-settings').addEventListener('click', async () => {
  if (await GitHub.openSettings())
    refresh();
});
$('#open-search').addEventListener('click', () => {
  $('#search').hidden = false;
  $('#search-text').focus();
});
$('#search-close').addEventListener('click', () => {
  $('#search').hidden = true;
  $('#search-text').value = '';
  find(false);
});
$('#search-text').addEventListener('input', () => find(false));
$('#search-text').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    find(true);
  }
});
$('#search-next').addEventListener('click', () => find(true));
window.addEventListener('resize', () => {
  fitLimits();
  if (view)
    applyView();
});
// pulled when it's come back to - not every glance, though
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - lastRefresh > 20000)
    refresh();
});
App.installable($('#install'));

if (text)
  load();
if (fetched && text)
  status(`The copy from ${App.when(fetched)}.`);
if (GitHub.ready())
  refresh();
else {
  status('Set the sync repo in Settings to get the map.');
  GitHub.openSettings().then((saved) => saved && refresh());
}
