'use strict';

// THE MIND MAP ON THE PHONE (the game repo's Notes/DESIGN_NOTES.md, "THE MIND MAP" - "HOW IT WORKS ON THE PHONE" and
// "THE PHONE APP'S FIRST VERSION"): the sync repo's mindmap/Mind Map.md, drawn as Unity's Mind Map window draws it
// (MindMapWindow.cs) - read here by map.js, Unity's reader rule for rule. This step reads and shows it: it opens where
// it was left, one finger pans and two zoom, a branch folds at its root's mark, Find goes to a topic by its words.
// EDITING as Unity edits, one topic at a time: a tap selects a topic and a bar at the bottom offers + Child,
// + Sibling, Note, Link, Style and More; a tap on it again edits its text where it sits; dragging it moves its
// branch; a new parent or a cross-link's end is tapped. Every change is kept on the phone at once, and Undo takes
// it back. SYNCING with no send button: a few seconds after a change the phone fetches the shared map, merges it
// with its own as Unity does, and sends what it has that the shared one hasn't; a clash waits in a sheet to be
// picked.
const { $, toast } = App;
const store = App.store('mm');

const PATH = 'mindmap/Mind Map.md';
const BASE = 12, PAD_X = 8, PAD_Y = 5, LEAST_WORDS = 40;    // Unity's, at zoom 1
const READABLE = 0.4;    // further out, no marks, nor ordinary words - bigger ones later (Unity's MapView.CardText.From)
const FARTHEST = 0.02, CLOSEST = 1.5;

let text = store.get('text', null);          // the map's file as the phone has it, its changes in
let based = store.get('based', text);        // as last fetched - what it was before the phone's changes
let basedCommit = store.get('basedCommit', null);    // the commit it was at (GitHub.compare: never merged with an older)
let fetched = store.get('fetched', null);    // when
let copies = store.get('copies', null);      // the phone-images branch's copies.txt
let dims = store.get('dims', {});            // a picture source's width and height, so it lays out before it loads
let folded = new Set(store.get('folded', []));
let view = store.get('view', null);          // { x, y, s }
let map = null;
let boxes = new Map();                       // a topic -> { el, x, y, w, h }
let selected = null;                         // a topic
let found = [], foundAt = -1;
let uploads = store.get('uploads', []);      // pictures added here, "images/x.jpg", kept with the pictures until sent
let sheetMode = null;                        // what the sheet shows: 'note', 'style' or 'more'
let choosing = null;                         // { kind: 'link' or 'move', from: a topic } while a tap chooses
let editing = null;                          // { t, chain } while a topic's text is written in
const undoSteps = App.history();             // the map's file before each change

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

  // A WIRE'S OWN COLOR (Unity's LineColor and LabelColor): a wire's line and its label as they're drawn - each its
  // own color if it has one, drawn as a branch line of that color is; otherwise a branch line its topic's, its label
  // its line's. A cross-link's are null without one: the stylesheet's purple, and gray for its label.
  line(t) {
    return t.wireColor ? Paint.for(t.wireColor).wire : Paint.of(t).wire;
  },

  label(t) {
    return t.wireTextColor ? Paint.for(t.wireTextColor).wire : Paint.line(t);
  },

  linkLine(link) {
    return link.color ? Paint.for(link.color).wire : null;
  },

  linkLabel(link) {
    return link.textColor ? Paint.for(link.textColor).wire : null;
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
      // an MP4 told it's a video, whatever GitHub called it, or the phone won't play it
      return URL.createObjectURL(isVideo(where.path) ? new Blob([blob], { type: 'video/mp4' }) : blob);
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
  for (const file of uploads)
    wanted.add(pictureKey({ path: 'mindmap/' + file, ref: null }));
  const cache = await caches.open(PICTURES);
  for (const request of await cache.keys())
    if (!wanted.has(request.url))
      await cache.delete(request);
}

// AN MP4 PICTURE plays, muted and over and over, as a GIF does - and as it is: Unity makes it no copy (his: "if we
// can play mp4s as is, then I'm happy to keep them that way").
function isVideo(path) {
  return /\.mp4$/i.test(path || '');
}

let redrawTimer = 0;
function pictureArrived(img, p, where) {
  const w = img.naturalWidth || img.videoWidth, h = img.naturalHeight || img.videoHeight;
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
    const video = isVideo(p.file);
    const img = document.createElement(video ? 'video' : 'img');
    const { w, h } = pictureSize(p);
    img.style.width = w + 'px';
    img.style.height = h + 'px';
    if (video) {
      // a phone plays one by itself only muted and inline - as attributes, which Safari goes by, not just properties
      for (const name of ['muted', 'loop', 'autoplay', 'playsinline', 'disablepictureinpicture'])
        img.setAttribute(name, '');
      img.muted = true;
    } else
      img.alt = '';
    const where = pictureFile(p, bySource);
    pictureUrl(where).then((url) => {
      img.addEventListener(video ? 'loadedmetadata' : 'load', () => pictureArrived(img, p, where), { once: true });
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
  said.className = 'text strike';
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
  if (MapData.isShelved(t))
    el.classList.add('shelved');    // struck through and faded, with everything under it (shared/app.css)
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

// The fold mark sits on the side most of its children are - up and down or across (Unity's FoldMark).
function foldSide(t) {
  const mean = t.children.reduce((sum, c) => ({ x: sum.x + c.at.x, y: sum.y + c.at.y }), { x: 0, y: 0 });
  if (Math.abs(mean.y) > Math.abs(mean.x))
    return mean.y < 0 ? 'up' : 'down';
  return mean.x < 0 ? 'left' : 'right';
}

function render() {
  const topics = $('#topics');
  topics.textContent = '';
  boxes = new Map();
  sized.topics = [];
  if (!map)
    return;
  const bySource = copyList();
  const add = (t) => {
    const el = topicElement(t, bySource);
    topics.appendChild(el);
    boxes.set(t, { el });
    sized.topics.push({ el, scale: Headings.look(map, t).size });
    if (!folded.has(t.id))
      t.children.forEach(add);
  };
  map.roots.forEach(add);
  readable(sized.topics);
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

// The branch lines and the cross-links (Unity's Draw): every wire omni, a curve from the parent's middle to the
// child's, under both cards, as SimpleMind draws them - the only way since Down, Across and Radial went. A cross-link
// straight from edge to edge, dashed unless it's solid, with an arrow and its label.
function renderLines() {
  const NS = 'http://www.w3.org/2000/svg';
  const wires = $('#wires'), links = $('#links');
  wires.textContent = '';
  links.innerHTML = '<defs><marker id="arrow" markerUnits="strokeWidth" markerWidth="6" markerHeight="6" refX="4.5" refY="2.5" orient="auto">'
    + '<path d="M0,0 L4.5,2.5 L0,5" fill="none" stroke="#b89eff" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>';
  // a cross-link of its own color has an arrow of that color: one marker for each color in use
  const arrows = new Set();
  const arrow = (color) => {
    if (!color)
      return 'arrow';
    const id = 'arrow-' + color.replace(/[^0-9a-z]/gi, '');
    if (!arrows.has(id)) {
      arrows.add(id);
      const marker = links.querySelector('#arrow').cloneNode(true);
      marker.id = id;
      marker.querySelector('path').setAttribute('stroke', color);
      links.querySelector('defs').appendChild(marker);
    }
    return id;
  };
  const center = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  const picked = pickedWire();
  const labels = document.createElementNS(NS, 'g');
  wiresSeen = [];
  sized.labels = [];
  // a label along its wire, each letter turned to it - drawn over the cross-links, under the topics
  const label = (words, size, points, from, to, color) => {
    const font = LABEL_SIZE * size;
    const glyphs = Lines.wireLabel(points, from, to, words, font, LABEL_GAP, (s) => measure(s, font), font * 1.25);
    const group = document.createElementNS(NS, 'g');
    if (glyphs.length) {
      labels.appendChild(group);
      sized.labels.push({ el: group, scale: size });
    }
    for (const g of glyphs) {
      const letter = document.createElementNS(NS, 'text');
      letter.setAttribute('transform', `translate(${g.x},${g.y}) rotate(${g.angle})`);
      letter.style.fontSize = font + 'px';
      if (color)
        letter.style.fill = color;
      letter.textContent = g.text;
      group.appendChild(letter);
    }
    return glyphs;
  };
  for (const [t, to] of boxes) {
    const from = t.parent && boxes.get(t.parent);
    if (!from)
      continue;
    const isPicked = picked && picked.t === t && !picked.link;
    if (isPicked) {
      const under = document.createElementNS(NS, 'path');
      under.setAttribute('d', Lines.omniPath(from, to));
      under.classList.add('picked');
      wires.appendChild(under);
    }
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', Lines.omniPath(from, to));
    path.style.stroke = Paint.line(t);
    if (MapData.isShelved(t))
      path.classList.add('shelved');    // to a shelved topic, faded as it is
    wires.appendChild(path);
    const points = Lines.omniPoints(from, to);
    wiresSeen.push({ id: t.id, link: -1, points, glyphs: label(t.wire, t.wireSize, points, from, to, isPicked ? PICKED : Paint.label(t)) });
  }
  const byId = MapData.byId(map);
  for (const [t, fromBox] of boxes)
    t.links.forEach((link, i) => {
      const target = byId.get(link.to ?? '');
      const toBox = target && boxes.get(target);
      if (!toBox)
        return;
      const isPicked = picked && picked.link === link;
      const start = Lines.edge(fromBox, center(toBox)), end = Lines.edge(toBox, center(fromBox));
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', Lines.straightPath(start, end));
      const color = Paint.linkLine(link);
      path.setAttribute('marker-end', `url(#${arrow(color)})`);
      if (color)
        path.style.stroke = color;
      if (isPicked) {
        const under = document.createElementNS(NS, 'path');
        under.setAttribute('d', Lines.straightPath(start, end));
        under.classList.add('picked');
        links.appendChild(under);
      }
      if (!link.solid)
        path.classList.add('dashed');
      links.appendChild(path);
      const points = [center(fromBox), center(toBox)];
      wiresSeen.push({ id: t.id, link: i, points, glyphs: label(link.label, link.size, points, fromBox, toBox, isPicked ? PICKED : Paint.linkLabel(link)) });
    });
  links.appendChild(labels);
  readable(sized.labels);
}

// WORDS TOO SMALL TO READ AREN'T SHOWN, EACH BY ITS OWN SIZE (his: "I have much larger text on the screen that seems
// like it should disappear later than the rest"; Unity's MapView.CardText.Shown): a topic's words and a wire's label
// go once their size against ordinary times the zoom is under 40% - ordinary at 40%, twice as big at 20%. Set as each
// is drawn, then while zooming only those that cross it, so a pinch touches a few, not every topic.
const sized = { topics: [], labels: [], at: null };
function readable(list) {
  const s = view ? view.s : 1;
  sized.at = s;
  for (const x of list)
    x.el.classList.toggle('small', x.scale * s < READABLE);
}

function zoomed(s) {
  const was = sized.at;
  sized.at = s;
  if (was == null || was === s)
    return;
  for (const x of sized.topics.concat(sized.labels))
    if (x.scale * was < READABLE !== x.scale * s < READABLE)
      x.el.classList.toggle('small', x.scale * s < READABLE);
}

// A LABEL ON A WIRE (DESIGN_NOTES, "A LABEL ON ANY WIRE"), as Unity draws it: 10 at size 1, the same on the map as
// the topics' words are, a little off the wire. Its letters measured in the app's own font.
const LABEL_SIZE = 10, LABEL_GAP = 3;
const PICKED = '#408cff';
let measurer = null;
const measured = new Map();
function measure(text, font) {
  const key = font + '|' + text;
  let width = measured.get(key);
  if (width === undefined) {
    if (!measurer) {
      measurer = document.createElement('canvas').getContext('2d');
    }
    measurer.font = `${font}px ${getComputedStyle(document.body).fontFamily}`;
    width = measurer.measureText(text).width;
    if (measured.size > 2000)
      measured.clear();
    measured.set(key, width);
  }
  return width;
}

// ---- A wire picked ------------------------------------------------------------------------------

// A WIRE TAPPED (his: "it seems like something we should be able to do to all wires. labels, basically"): its label
// and size in the sheet, as Unity's side panel has them - a branch line by its child topic, a cross-link by its topic
// and which of its cross-links it is. By id, so it's still the same one after a sync or an undo, or gone.
let wire = null;          // { id, link } - link -1 for a branch line
let wiresSeen = [];       // each wire as drawn: { id, link, points, glyphs }

function pickedWire() {
  const t = wire && MapData.byId(map).get(wire.id);
  if (!t || (wire.link < 0 ? !t.parent : !t.links[wire.link]))
    return null;
  return { t, link: wire.link < 0 ? null : t.links[wire.link] };
}

// The wire at a point on the screen: on a label's letters first, then the nearest line within reach of a finger.
function wireAt(x, y) {
  const rect = $('#map').getBoundingClientRect();
  const p = { x: (x - rect.left - view.x) / view.s, y: (y - rect.top - view.y) / view.s };
  const reach = 12 / view.s;
  for (let i = wiresSeen.length - 1; i >= 0; i--)
    if (Lines.onLabel(wiresSeen[i].glyphs, p, 6 / view.s))
      return wiresSeen[i];
  let best = null, nearest = reach;
  for (const w of wiresSeen) {
    const d = Lines.distance(w.points, p);
    if (d <= nearest) {
      nearest = d;
      best = w;
    }
  }
  return best;
}

function pickWire(w) {
  flushTyping();
  wire = w ? { id: w.id, link: w.link } : null;
  if (w) {
    selected = null;
    for (const box of boxes.values())
      box.el.classList.remove('picked');
    sheetMode = 'wire';
  } else if (sheetMode === 'wire')
    sheetMode = null;
  renderLines();
  renderSheet();
  renderBar();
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
  zoomed(view.s);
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

// What a finger going down is on: the text being written in is the browser's, for its caret; a fold mark, a
// checkbox, a note or web link mark; the selected topic, which drags with its branch; another topic, tapped.
// Anywhere else it pans.
function press(e) {
  if (e.target.closest('#edit'))
    return false;
  const fold = e.target.closest('.fold');
  if (fold)
    return { fold: topicOf(fold.parentElement) };
  const card = e.target.closest('.topic');
  if (!card)
    return null;
  const t = topicOf(card);
  if (!choosing) {
    if (e.target.closest('.tick'))
      return { tick: t };
    if (e.target.closest('.mark.note'))
      return { note: t };
    if (e.target.closest('.mark.url'))
      return { url: t };
  }
  return t === selected && !choosing ? Object.assign({ topic: t }, dragging(t)) : { topic: t };
}

function tap(g) {
  if (g.fold) {
    if (folded.has(g.fold.id))
      folded.delete(g.fold.id);
    else
      folded.add(g.fold.id);
    store.set('folded', [...folded]);
    render();
    placeEdit();
    return;
  }
  if (choosing) {
    chose(g.topic || null);
    return;
  }
  if (g.url) {
    window.open(g.url.url, '_blank', 'noopener');
    return;
  }
  const t = g.tick || g.note || g.topic || null;
  const w = !t && wireAt(g.x0, g.y0);
  if (w) {
    finishEdit();
    pickWire(w);
    return;
  }
  if (editing && editing.t === t && !g.tick)
    return;
  finishEdit();
  if (g.tick) {
    g.tick.check = !g.tick.check;
    commit();
    return;
  }
  if (g.note) {
    select(t);
    showSheet('note');
    return;
  }
  if (t && t === selected) {
    startEdit(t);
    return;
  }
  select(t);
}

// A selected topic dragged: its branch with it, each child keeping its step from it (Unity's drag). The boxes move
// as it goes; the map is drawn again, and kept, when it's let go.
function dragging(t) {
  let start, branch;
  return {
    drag(dx, dy, first) {
      if (first) {
        finishEdit();
        start = { x: t.at.x, y: t.at.y, boxes: new Map() };
        branch = MapData.branch(t).filter((x) => boxes.has(x));
        for (const x of branch)
          start.boxes.set(x, { x: boxes.get(x).x, y: boxes.get(x).y });
      }
      t.at = { x: Math.fround(start.x + dx / view.s), y: Math.fround(start.y + dy / view.s) };
      for (const x of branch) {
        const box = boxes.get(x), was = start.boxes.get(x);
        box.x = was.x + dx / view.s;
        box.y = was.y + dy / view.s;
        box.el.style.left = box.x + 'px';
        box.el.style.top = box.y + 'px';
      }
      renderLines();
    },
    drop() {
      commit();
    },
    // a second finger came down: a pinch now, not a move - back where it was (View.attach)
    cancel() {
      if (!start)
        return;
      t.at = { x: start.x, y: start.y };
      render();
    },
  };
}

// A PINCH SETS THE SELECTED CARD'S WIDTH (his, 2026-12-29: "right now, pinching with two fingers zooms. how about
// if there is one card selected, it sizes the card instead of zooming?" - anywhere on the screen, not only on the
// card: "there's too little real estate to navigate pinches starting on the card. I think it's easy enough to
// deselect a card before zooming"; and 2026-12-31, of it scaling everything: "I wanted it to replicate the Unity
// version's scaling - the text remains the same size, its word wrap updating as only the card's WIDTH changed. not
// its height"). Unity's grip, by fingers: the width spreads or closes with them, the words wrap in it at the size
// they are and the height follows them; pictures and text keep their sizes. A whole pixel, never narrower than its
// portraits, its checkbox and a little room for words (Unity's LeastWidth). Only the card is drawn again as the
// fingers move - its middle stays put, so do its lines - and less than 3% is fingers settling: nothing changes. One
// undo step.
function resizing(t) {
  finishEdit();
  const width0 = t.width, from = boxes.get(t)?.w ?? size(t).w;
  const least = PAD_X * 2 + t.pictures.filter((p) => p.beside).reduce((sum, p) => sum + pictureSize(p).w + PAD_X, 0)
    + (t.check != null ? BASE * Headings.look(map, t).size + 4 : 0) + LEAST_WORDS;
  const bySource = copyList();
  let k = 1;
  return {
    scale(by) {
      k = by;
      t.width = Math.fround(Math.round(Math.max(least, from * k)));
      redrawCard(t, bySource);
    },
    done() {
      if (Math.abs(k - 1) < 0.03) {
        t.width = width0;    // fingers that only settled: nothing changes
        render();
        return;
      }
      if (!commit())
        render();
    },
  };
}

// One card drawn again where it is, for a change while fingers move - the whole map is drawn when they lift.
function redrawCard(t, bySource) {
  const box = boxes.get(t);
  if (!box)
    return;
  const el = topicElement(t, bySource);
  box.el.replaceWith(el);
  const entry = sized.topics.find((x) => x.el === box.el);
  if (entry) {
    entry.el = el;
    readable([entry]);
  }
  box.el = el;
  box.w = el.offsetWidth;
  box.h = el.offsetHeight;
  const spot = MapData.spot(t);
  box.x = spot.x - box.w / 2;
  box.y = spot.y - box.h / 2;
  el.style.left = box.x + 'px';
  el.style.top = box.y + 'px';
  renderLines();
}

function select(t) {
  flushTyping();
  selected = t;
  if (wire) {
    wire = null;
    renderLines();
  }
  for (const [x, box] of boxes) {
    box.el.classList.toggle('picked', x === selected);
    box.el.classList.toggle('found', x !== selected && found.includes(x));
  }
  // its note shows if it has one; the style sheet stays, to give one look to topic after topic
  if (sheetMode !== 'clashes' && (!t || sheetMode !== 'style'))
    sheetMode = t && (t.note || t.url) ? 'note' : null;
  renderSheet();
  renderBar();
  keepInSight();
}

// The selected topic out from under the sheet and the bar, which come up over the bottom of the map.
function keepInSight() {
  const box = selected && boxes.get(selected);
  if (!box)
    return;
  const rect = $('#map').getBoundingClientRect(), card = box.el.getBoundingClientRect();
  const under = card.bottom - (rect.bottom - 12);
  if (under <= 0)
    return;
  view = { ...view, y: view.y - Math.min(under, card.top - rect.top - 12) };
  applyView();
  store.set('view', view);
}

// ---- Changing the map ---------------------------------------------------------------------------

// After any change to the map: kept on the phone at once and one step of undo, its saved time now - Unity's
// MapSync.Commit and Edited. Whether anything changed. step: false joins it to the undo step before, as a note's
// typing is; sheet: false leaves the sheet as it is, its field still being typed in.
function commit({ step = true, sheet = true } = {}) {
  if (typingTimer) {
    clearTimeout(typingTimer);
    typingTimer = 0;
    step = step || typingStep;
    typingStep = false;
  }
  if (MapText.write(map) === text)
    return false;
  if (step)
    undoSteps.push(text);
  map.saved = now();
  text = MapText.write(map);
  store.set('text', text);
  render();
  placeEdit();
  renderBar();
  if (sheet)
    renderSheet();
  showChanged();
  sendSoon();
  return true;
}

// A time as the map's file writes it - Unity's MapSync.Now.
function now() {
  return new Date().toISOString().replace(/\.\d+Z$/, 'Z');
}

// UNDO (his, 2026-12-25): back through the changes made since the app was opened, as the writer's Undo is - so
// Delete asks nothing.
function undo() {
  finishEdit();
  flushTyping();
  const was = undoSteps.pop();
  if (was === undefined)
    return toast('Nothing to undo.');
  const id = selected?.id;
  map = MapText.read(was);
  map.saved = now();    // an undo is a change too: newer than what it undoes
  text = MapText.write(map);
  store.set('text', text);
  selected = MapData.byId(map).get(id) || null;
  choosing = null;
  render();
  renderBar();
  renderSheet();
  renderBanner();
  showChanged();
  sendSoon();
}

function newId() {
  const used = new Set(MapData.all(map).map((t) => t.id));
  const digits = '0123456789abcdefghijklmnopqrstuvwxyz';
  let id;
  do
    id = Array.from({ length: 6 }, () => digits[Math.floor(Math.random() * 36)]).join('');
  while (used.has(id));
  return id;
}

// A topic's size as it's drawn at zoom 1 - Unity's Size: its box, or measured apart if it's folded away.
function size(t) {
  const box = boxes.get(t);
  if (box)
    return { w: box.w, h: box.h };
  const el = topicElement(t, copyList());
  $('#topics').appendChild(el);
  const measured = { w: el.offsetWidth, h: el.offsetHeight };
  el.remove();
  return measured;
}

// Under the one above, 14 apart - where Unity puts a new topic, or one moved, after another.
function below(t) {
  return { x: t.at.x, y: Math.fround(t.at.y + Math.fround(size(t).h + 14)) };
}

function unfold(t) {
  if (t && folded.delete(t.id)) {
    store.set('folded', [...folded]);
    render();
  }
}

// A new topic under parent, after the one given, or last; its text written in at once (Unity's Add). chain: Enter
// on it adds the next, so a list is type, Enter, type.
function add(parent, after) {
  finishEdit();
  unfold(parent);
  const t = MapData.topic({ id: newId(), parent });
  const into = parent ? parent.children : map.roots;
  const last = parent && parent.children[parent.children.length - 1];
  if (after)
    t.at = below(after);
  else if (last)
    t.at = below(last);
  else if (parent) {
    const away = parent.parent && parent.at.x < 0 ? -1 : 1;    // on from its parent, the way the branch goes
    t.at = { x: Math.fround(away * Math.fround(size(parent).w / 2 + 110)), y: 0 };
  }
  const at = after ? into.indexOf(after) : -1;
  into.splice(at >= 0 ? at + 1 : into.length, 0, t);
  selected = t;
  sheetMode = null;
  commit();
  startEdit(t, true);
}

// A topic and its branch, and the cross-links to them; its parent selected (Unity's Delete).
function remove(t) {
  finishEdit();
  const gone = new Set(MapData.branch(t).map((x) => x.id));
  const list = t.parent ? t.parent.children : map.roots;
  list.splice(list.indexOf(t), 1);
  for (const other of MapData.all(map))
    other.links = other.links.filter((l) => !gone.has(l.to));
  selected = t.parent && !gone.has(t.parent.id) ? t.parent : null;
  sheetMode = null;
  commit();
}

// A branch under a new parent, after its last child (Unity's MoveUnder).
function moveUnder(t, parent) {
  unfold(parent);
  const list = t.parent ? t.parent.children : map.roots;
  list.splice(list.indexOf(t), 1);
  const last = parent.children[parent.children.length - 1];
  t.at = last ? below(last) : { x: Math.fround(size(parent).w / 2 + 110), y: 0 };
  t.parent = parent;
  parent.children.push(t);
}

// DETACH (Unity's Detach): a branch off its parent, floating where it is, joined to nothing - keeping the color it
// had, one it took from its branch becoming its own. Moved to a parent again by Move to.
function detach(t) {
  for (let up = t.parent; up && !t.color; up = up.parent)
    t.color = up.color;
  t.at = MapData.spot(t);
  t.parent.children.splice(t.parent.children.indexOf(t), 1);
  t.parent = null;
  map.roots.push(t);
  commit();
}

// A NEW PARENT AND A CROSS-LINK'S END ARE TAPPED (DESIGN_NOTES, "HOW IT WORKS ON THE PHONE"), as wiring is in the
// writer, so the finger doesn't cover where it's going. Empty space stops.
function choose(kind) {
  finishEdit();
  choosing = { kind, from: selected };
  sheetMode = null;
  renderSheet();
  renderBar();
  renderBanner();
}

function chose(t) {
  const { kind, from } = choosing;
  choosing = null;
  renderBanner();
  if (t && kind === 'link' && t !== from) {
    from.links.push(MapData.link({ to: t.id }));
    commit();
  } else if (t && kind === 'move') {
    if (MapData.branch(from).includes(t))
      toast('A topic can\'t go under its own branch.');
    else {
      moveUnder(from, t);
      commit();
    }
  }
  renderBar();
}

function renderBanner() {
  const banner = $('#choosing');
  banner.hidden = !choosing;
  if (choosing)
    banner.textContent = choosing.kind === 'link' ? 'Tap the topic it points to. Tap empty space to stop.' : 'Tap its new parent. Tap empty space to stop.';
}

// ---- Writing a topic's text where it sits ---------------------------------------------------------

// A text box over its words, the size they're drawn and growing as they're typed (Unity's EditField): Enter finishes
// - and on a new topic adds the next, so a list is type, Enter, type. Its Markdown shows as it's written, **bold**
// and all.
function startEdit(t, chain = false) {
  finishEdit();
  if (!boxes.has(t))
    return;
  editing = { t, chain };
  bringToEdit(t);
  const field = $('#edit');
  field.value = t.text;
  field.enterKeyHint = chain ? 'next' : 'done';
  const paint = Paint.of(t);
  field.style.background = paint.card;
  field.style.color = paint.words;
  field.style.fontSize = BASE * Headings.look(map, t).size + 'px';
  field.hidden = false;
  mirror();
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
  renderSheet();
  renderBar();
}

// The card shows what's typed, so it grows with it, and the box sits over its words.
function mirror() {
  const box = editing && boxes.get(editing.t);
  if (!box)
    return;
  box.el.querySelector('.text > span').textContent = $('#edit').value || ' ';
  placeEdit();
}

function placeEdit() {
  const field = $('#edit');
  const box = editing && boxes.get(editing.t);
  if (!box) {
    field.hidden = true;
    return;
  }
  const words = box.el.querySelector('.text').getBoundingClientRect(), world = $('#world').getBoundingClientRect();
  field.classList.toggle('wraps', editing.t.width != null);
  field.style.left = (words.left - world.left) / view.s + 'px';
  field.style.top = (words.top - world.top) / view.s + 'px';
  field.style.width = words.width / view.s + (editing.t.width != null ? 0 : 12) + 'px';
  field.style.height = words.height / view.s + 'px';
}

// Close enough to read what's typed, and above where the keyboard comes up.
function bringToEdit(t) {
  const rect = $('#map').getBoundingClientRect(), box = boxes.get(t);
  const font = BASE * Headings.look(map, t).size;
  const s = Math.min(CLOSEST, Math.max(view.s, 14 / font));
  const x = view.x + (box.x + box.w / 2) * s, y = view.y + (box.y + box.h / 2) * s;
  if (s === view.s && x > 20 && x < rect.width - 20 && y > 20 && y < rect.height * 0.4)
    return;
  view = { s, x: rect.width / 2 - (box.x + box.w / 2) * s, y: rect.height * 0.25 - (box.y + box.h / 2) * s };
  applyView();
  store.set('view', view);
}

// The text kept (Unity's FinishEdit): a new topic left empty, with nothing under it, goes.
function finishEdit() {
  if (!editing)
    return;
  const { t, chain } = editing;
  editing = null;
  const field = $('#edit');
  field.hidden = true;
  if (document.activeElement === field)
    field.blur();
  t.text = MapText.lines(field.value).join('\n').replace(/^\n+|\n+$/g, '');
  if (chain && t.text.length === 0 && t.children.length === 0) {
    const list = t.parent ? t.parent.children : map.roots;
    if (list.includes(t))
      list.splice(list.indexOf(t), 1);
    selected = t.parent;
  }
  if (!commit())
    render();    // nothing changed: its words drawn again as they were
  renderSheet();
  renderBar();
}

// Enter: done - on a new topic, the next one under the same parent, unless it was left empty, which ends the list.
function enter() {
  if (!editing)
    return;
  const { t, chain } = editing;
  const empty = $('#edit').value.trim().length === 0;
  finishEdit();
  if (chain && !empty)
    add(t.parent, t);
}

// ---- The bar at the bottom and the sheet above it -------------------------------------------------

function renderBar() {
  const bar = $('#tools');
  bar.textContent = '';
  bar.hidden = !selected || !!choosing;
  if (bar.hidden)
    return;
  const button = (label, action, on) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (on)
      b.className = 'on';
    b.addEventListener('pointerdown', (e) => e.preventDefault());    // the text being written in keeps the keyboard
    b.addEventListener('click', action);
    bar.appendChild(b);
  };
  if (editing) {
    button('+ Child', () => {
      const t = editing.t;
      finishEdit();
      if (MapData.byId(map).get(t.id) === t)
        add(t, null);
    });
    button('+ Sibling', () => {
      const t = editing.t;
      finishEdit();
      add(t.parent, t);
    });
    button('Done', finishEdit);
    return;
  }
  button('+ Child', () => add(selected, null));
  button('+ Sibling', () => add(selected.parent, selected));
  button('Note', () => showSheet('note'), sheetMode === 'note');
  button('Link', () => choose('link'));
  button('Style', () => showSheet('style'), sheetMode === 'style');
  button('More', () => showSheet('more'), sheetMode === 'more');
}

// A sheet shown, or hidden if it's the one showing.
function showSheet(mode) {
  flushTyping();
  sheetMode = sheetMode === mode ? null : mode;
  renderSheet();
  renderBar();
  keepInSight();
}

function renderSheet() {
  const sheet = $('#sheet');
  sheet.textContent = '';
  const t = selected;
  if (sheetMode === 'clashes' && clashes.length && !editing && !choosing) {
    renderClashes(sheet);
    sheet.hidden = false;
    fitLimits();
    return;
  }
  if (sheetMode === 'wire' && !editing && !choosing && pickedWire()) {
    renderWireSheet(sheet);
    sheet.hidden = false;
    fitLimits();
    return;
  }
  if (!t || !sheetMode || sheetMode === 'clashes' || sheetMode === 'wire' || editing || choosing) {
    sheet.hidden = true;
    fitLimits();
    return;
  }
  const heading = (words) => {
    const h = document.createElement('h2');
    h.textContent = words;
    sheet.appendChild(h);
  };
  const row = () => {
    const r = document.createElement('div');
    r.className = 'row';
    sheet.appendChild(r);
    return r;
  };
  const button = (into, label, action, className) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (className)
      b.className = className;
    b.addEventListener('click', action);
    into.appendChild(b);
    return b;
  };
  heading(MapData.name(t) || '(no words)');

  if (sheetMode === 'note') {
    // its web link and note (Unity's Note tab), kept as they're typed - one undo step each time one's gone into
    const url = App.textField('Web link', t.url ?? '', false, (value, first) => {
      t.url = value.trim().length === 0 ? null : value.trim();
      typed(first);
    });
    url.querySelector('input').type = 'url';
    if (t.url) {
      const open = document.createElement('a');
      open.href = t.url;
      open.target = '_blank';
      open.rel = 'noopener';
      open.textContent = 'Open';
      open.className = 'open';
      url.appendChild(open);
    }
    const note = App.textField('Note', t.note, true, (value, first) => {
      t.note = value.replace(/\r\n/g, '\n');
      typed(first);
    });
    note.querySelector('textarea').rows = 8;
    sheet.append(url, note);
  }

  if (sheetMode === 'style') {
    // HEADING STYLES AND COLOR ARE ITS FORMATTING (DESIGN_NOTES, "THE PHONE APP'S FIRST VERSION"): a style in place of
    // its own look, each button drawn in its style's bold and italic; a color from the colors in use, each swatch as
    // its card is drawn (Unity's Palette), or its branch's.
    const styles = row();
    styles.classList.add('wrap');
    const shown = Headings.describe(map, t);
    for (let style = 0; style <= map.headings.length; style++) {
      const b = button(styles, Headings.name(style), () => {
        Headings.apply(t, style);
        commit();
      }, shown === Headings.name(style) ? 'on' : '');
      if (style > 0) {
        b.style.fontWeight = map.headings[style - 1].bold ? 'bold' : 'normal';
        b.style.fontStyle = map.headings[style - 1].italic ? 'italic' : 'normal';
      }
    }
    colorChoices(sheet, null, t.color, (color) => (t.color = color), 'Its branch\'s');
  }

  if (sheetMode === 'more') {
    const first = row();
    button(first, t.check == null ? 'Add a checkbox' : 'Remove the checkbox', () => {
      t.check = t.check == null ? false : null;
      commit();
    });
    button(first, 'Move to…', () => choose('move'));
    if (t.parent)
      button(first, 'Detach', () => detach(t));
    // SHELVED: set aside, not deleted, with everything under it. Under a shelved topic it's shelved with it - saved by
    // moving it out from under, not here.
    if (t.shelved || !t.parent || !MapData.isShelved(t.parent))
      button(row(), 'Shelved', () => {
        t.shelved = !t.shelved;
        commit();
      }, t.shelved ? 'on' : '');
    else
      button(row(), 'Shelved, with its branch', () => {}).disabled = true;
    const pictures = row();
    button(pictures, 'Add picture…', () => $('#picture-file').click());
    if (t.pictures.length)
      button(pictures, t.pictures.length > 1 ? 'Remove pictures' : 'Remove picture', () => {
        t.pictures = [];
        commit();
      });
    const icons = row();
    icons.classList.add('wrap', 'icons');
    button(icons, 'None', () => {
      t.icon = null;
      commit();
    }, t.icon == null ? 'on' : '');
    for (const symbol of Choices.SYMBOLS)
      button(icons, symbol, () => {
        t.icon = symbol;
        commit();
      }, t.icon === symbol ? 'on' : '');
    const byId = MapData.byId(map);
    for (const link of t.links)
      button(row(), 'Remove cross-link to ' + (byId.has(link.to ?? '') ? MapData.name(byId.get(link.to)) : '?'), () => {
        t.links.splice(t.links.indexOf(link), 1);
        commit();
      });
    button(row(), t.children.length ? 'Delete, with its branch' : 'Delete', () => remove(t), 'danger');
  }
  sheet.hidden = false;
  fitLimits();
}

// A PICKED WIRE'S SHEET (Unity's side panel for a wire): its label, typed in, and its size - 1 ordinary, any size above 0;
// for a cross-link, dashed or solid, and Remove; for a branch line, Detach (the child off its parent).
function renderWireSheet(sheet) {
  const { t, link } = pickedWire();
  const byId = MapData.byId(map);
  const h = document.createElement('h2');
  h.textContent = link ? 'Cross-link' : 'Branch line';
  const ends = document.createElement('p');
  ends.className = 'ends';
  const to = link ? byId.get(link.to ?? '') : t;
  ends.textContent = `${MapData.name(link ? t : t.parent) || '(no words)'} → ${to ? MapData.name(to) || '(no words)' : '?'}`;
  sheet.append(h, ends);
  const words = App.textField('Label', link ? link.label ?? '' : t.wire, false, (value, first) => {
    value = value.replace(/\n/g, ' ');
    if (link)
      link.label = value;
    else
      t.wire = value;
    typed(first);
  });
  const sizeField = App.textField('Size', String(link ? link.size : t.wireSize), false, () => {});
  const number = sizeField.querySelector('input');
  Object.assign(number, { type: 'number', inputMode: 'decimal', step: 0.1 });
  // kept when it's done with, as Unity's field is - not at each digit, "0." on the way to "0.8" being too small
  number.addEventListener('change', () => {
    // any size above nothing (his: "it's up to me how unwieldy I make the text"); 0 or less isn't a size, and it
    // goes back to what it was
    const value = parseFloat(number.value);
    const size = Number.isFinite(value) && value > 0 ? value : link ? link.size : t.wireSize;
    number.value = String(size);
    if (link)
      link.size = size;
    else
      t.wireSize = size;
    commit({ sheet: false });
  });
  sheet.append(words, sizeField);
  // A WIRE'S OWN COLOR, its line's and its label's, each Default until one's picked (Unity's wire panel)
  if (link) {
    colorChoices(sheet, 'Line color', link.color, (color) => (link.color = color), 'Default');
    colorChoices(sheet, 'Label color', link.textColor, (color) => (link.textColor = color), 'Default');
  } else {
    colorChoices(sheet, 'Line color', t.wireColor, (color) => (t.wireColor = color), 'Default');
    colorChoices(sheet, 'Label color', t.wireTextColor, (color) => (t.wireTextColor = color), 'Default');
  }
  const row = () => {
    const r = document.createElement('div');
    r.className = 'row';
    sheet.appendChild(r);
    return r;
  };
  const button = (into, label, action, className) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (className)
      b.className = className;
    b.addEventListener('click', action);
    into.appendChild(b);
  };
  if (link) {
    const line = row();
    button(line, 'Dashed', () => {
      link.solid = false;
      commit();
    }, link.solid ? '' : 'on');
    button(line, 'Solid', () => {
      link.solid = true;
      commit();
    }, link.solid ? 'on' : '');
    button(row(), 'Remove cross-link', () => {
      t.links.splice(t.links.indexOf(link), 1);
      wire = null;
      sheetMode = null;
      commit();
    }, 'danger');
  } else
    button(row(), 'Detach', () => {
      wire = null;
      sheetMode = null;
      detach(t);
    });
}

// A COLOR FROM THOSE IN USE (Unity's ColorRow): `caption` over it, each swatch as a card of that color is drawn, the
// one it has ringed, then its default's button, `none` - for a topic's card, and a wire's line and its label.
function colorChoices(sheet, caption, current, set, none) {
  if (caption) {
    const c = document.createElement('div');
    c.className = 'caption';
    c.textContent = caption;
    sheet.appendChild(c);
  }
  const swatches = document.createElement('div');
  swatches.className = 'swatches';
  for (const color of palette()) {
    const paint = Paint.for(color);
    const b = document.createElement('button');
    b.className = current && current.toLowerCase() === color.toLowerCase() ? 'swatch on' : 'swatch';
    b.style.background = paint.card;
    b.style.setProperty('--edge', paint.edge);
    b.title = color;
    b.addEventListener('click', () => {
      set(color);
      commit();
    });
    swatches.appendChild(b);
  }
  sheet.appendChild(swatches);
  const r = document.createElement('div');
  r.className = 'row';
  const b = document.createElement('button');
  b.textContent = none;
  if (!current)
    b.className = 'on';
  b.addEventListener('click', () => {
    set(null);
    commit();
  });
  r.appendChild(b);
  sheet.appendChild(r);
}

// Every color a topic, a wire or a label has, once each, grays first, then by hue - like colors side by side (Unity's
// Palette).
function palette() {
  const seen = new Set(), colors = [];
  const add = (color) => {
    if (!color || seen.has(color.toLowerCase()))
      return;
    seen.add(color.toLowerCase());
    const c = Paint.parse(color);
    if (!c)
      return;
    const [h, s, v] = Paint.hsv(c);
    colors.push({ color, gray: s < 0.08, h, v });
  };
  for (const t of MapData.all(map)) {
    add(t.color);
    add(t.wireColor);
    add(t.wireTextColor);
    for (const link of t.links) {
      add(link.color);
      add(link.textColor);
    }
  }
  colors.sort((a, b) => (a.gray ? 0 : 1) - (b.gray ? 0 : 1) || (a.gray ? 0 : a.h) - (b.gray ? 0 : b.h) || a.v - b.v);
  return colors.map((c) => c.color);
}

// A note or web link typed into: kept after a pause, so the map isn't drawn again at every letter. One undo step for
// each time a field is gone into.
let typingTimer = 0, typingStep = false;
function typed(first) {
  typingStep = typingStep || first;
  clearTimeout(typingTimer);
  typingTimer = setTimeout(flushTyping, 500);
}

function flushTyping() {
  if (typingTimer)
    commit({ sheet: false });
}

// ---- Pictures added from the phone ----------------------------------------------------------------

// A PHOTO SHRUNK BEFORE IT'S ADDED (his, 2026-12-25): a phone's photo is about 4000 by 3000 and several MB, slow to
// send on a weak signal; 1600 on its longest side keeps it sharp at any size the map draws it, at about 300 KB. A
// PNG stays a PNG (his art, its transparency kept), anything else becomes a JPEG; one already that small, PNG or
// JPEG, goes as it is, and a GIF always does - a canvas would keep only its first frame.
const LONGEST_PHOTO = 1600;

async function addPicture(t, file) {
  try {
    const { bytes, ext, type, w, h } = await shrink(file);
    if (bytes.length > 100 * 1024 * 1024)
      throw new Error('it\'s over 100 MB, more than GitHub takes in one file');
    // named by its contents, as Unity names one (MapImages.Add)
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-1', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const name = hash + ext, path = 'images/' + name;
    if ('caches' in window)
      await (await caches.open(PICTURES)).put(pictureKey({ path: 'mindmap/' + path, ref: null }), new Response(new Blob([bytes], { type })));
    dims[name] = [w, h];
    store.set('dims', dims);
    if (!uploads.includes(path)) {
      uploads.push(path);
      store.set('uploads', uploads);
    }
    if (MapData.byId(map).get(t.id) !== t)
      return;
    t.pictures.push(MapData.picture({ file: path, scale: Math.fround(MapData.USUAL) }));
    commit();
  } catch (e) {
    toast('Couldn\'t add the picture: ' + e.message);
  }
}

async function shrink(file) {
  const raw = new Uint8Array(await file.arrayBuffer());
  const bitmap = await createImageBitmap(file);
  const w = bitmap.width, h = bitmap.height;
  if (file.type === 'image/gif')
    return { bytes: raw, ext: '.gif', type: file.type, w, h };
  const png = file.type === 'image/png';
  if ((png || file.type === 'image/jpeg') && Math.max(w, h) <= LONGEST_PHOTO)
    return { bytes: raw, ext: png ? '.png' : '.jpg', type: file.type, w, h };
  const k = Math.min(1, LONGEST_PHOTO / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, png ? 'image/png' : 'image/jpeg', 0.9));
  if (!blob)
    throw new Error('the phone couldn\'t read it as a picture');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: png ? '.png' : '.jpg', type: blob.type, w: canvas.width, h: canvas.height };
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

// ---- Getting the map, and sending it ------------------------------------------------------------

// What it last heard from GitHub, and whether the phone has changes of its own.
let news = '';
function status(words) {
  news = words;
  showChanged();
}

function showChanged() {
  $('#status').textContent = (news + (unsent() && !syncing ? ' Changed on the phone, not sent yet.' : '')).trim();
  const button = $('#clashes');
  button.hidden = clashes.length === 0;
  button.textContent = `Changed in both places - pick (${clashes.length})`;
}

// Whether the phone's map differs from the one fetched - by more than its saved time, which an undo back to it sets.
function unsent() {
  const unsaved = (file) => (file ?? '').replace(/^([^\n]*?)  <!-- saved=[^\n]*? -->/, '$1');
  return text != null && unsaved(text) !== unsaved(based);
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
  editing = choosing = null;
  $('#edit').hidden = true;
  clashes = loadClashes();
  render();
  renderBar();
  renderBanner();
  if (!view && map.roots.length) {
    view = { s: 0.8, x: 0, y: 0 };
    centerOn(map.roots[0]);
  }
  if (!view)
    return true;
  view.s = Math.min(CLOSEST, Math.max(least, view.s));
  applyView();
  renderSheet();
  showChanged();
  return true;
}

// SAVING HAS NO SEND BUTTON (DESIGN_NOTES, "HOW IT WORKS ON THE PHONE"): a few seconds after a change, a ROUND -
// Unity's MapSync.Round, through GitHub's contents API in place of git:
//   1. the shared map fetched: THEIRS;
//   2. if it's changed since the phone last had it - BASED - the two merged (Merge, Unity's rules), clashes waiting
//      to be picked and the phone's side kept until then;
//   3. pictures added here sent first, so Unity never reads a map naming one that isn't there;
//   4. the map sent, if the phone's has what theirs hasn't - with the sha it was read at, so a send in between,
//      from Unity, is refused and the round goes again from 1. Sent, it's the new based.
// THEIRS IS READ AT THE BRANCH'S NEWEST COMMIT, AND NEVER AN OLDER ONE THAN BASED'S (his, 2026-12-28: "I'm pretty
// sure it's not holding everything I write"): right after the phone sent, GitHub gave the map as it was before the
// send, and merged, the paragraph just written looked taken out in Unity - so it went. Now the commit comes first,
// and one older than the phone's last is waited out, a few seconds at a time; the map's file is read as it is at
// that commit. Nothing new since based, and nothing to send: the map isn't downloaded at all.
// A round waits while a topic's text, a note or a link is being written: the map changing under a finger.
const AFTER = 4000, CATCH_UP = 3000, CATCH_UPS = 10;
let roundTimer = 0, syncing = false, again = false, lastRound = 0, waited = 0;

function setBased(file, commit) {
  based = file;
  basedCommit = commit;
  store.set('based', based);
  store.set('basedCommit', basedCommit);
}

function sendSoon(wait = AFTER) {
  clearTimeout(roundTimer);
  roundTimer = setTimeout(round, wait);
}

function busy() {
  return editing || choosing || typingTimer || document.activeElement?.closest('#sheet');
}

async function round() {
  clearTimeout(roundTimer);
  lastRound = Date.now();
  if (!GitHub.ready()) {
    status('Set the sync repo in Settings to get the map.');
    return;
  }
  if (syncing) {
    again = true;
    return;
  }
  if (busy()) {
    sendSoon();
    return;
  }
  syncing = true;
  status(unsent() ? 'Sending…' : text ? 'Getting the latest…' : 'Getting the map…');
  try {
    for (let tries = 0; ; tries++) {
      const [head, list] = await Promise.all([
        GitHub.head(),
        GitHub.call('copies.txt', { raw: true, ref: 'phone-images' }).catch(() => copies),
      ]);
      if (list !== copies) {
        copies = list;
        store.set('copies', copies);
        render();
        placeEdit();
      }
      if (head && basedCommit && head !== basedCommit && text != null) {
        const order = await GitHub.compare(basedCommit, head);
        if (order === 'behind' || order === null) {    // older than the phone's, or GitHub doesn't know its yet
          if (++waited <= CATCH_UPS) {
            status('Waiting for GitHub to catch up…');
            sendSoon(CATCH_UP);
            return;
          }
          waited = 0;
          if (order === 'behind')
            throw new Error('GitHub keeps giving an older map than the phone has - tap Refresh to try again.');
          // never known: the phone's last commit isn't in the repo's history any more - merged as before
        }
      }
      waited = 0;
      fetched = new Date().toISOString();
      store.set('fetched', fetched);
      if (head && head === basedCommit && text != null && !unsent()) {    // nothing new, nothing to send
        status('Up to date, ' + App.when(fetched));
        break;
      }
      const there = head ? await GitHub.call(PATH, { ref: head }) : null;
      let theirs = null;
      if (there)
        theirs = there.content || !there.size ? GitHub.text(there) : await GitHub.call(PATH, { raw: true, ref: head });    // over 1 MB, GitHub sends no contents
      if (theirs == null && text == null) {
        status('There\'s no mind map in the sync repo yet (mindmap/Mind Map.md).');
        return;
      }
      if (busy()) {    // a finger started writing while it fetched: the next round
        sendSoon();
        return;
      }
      if (text == null) {    // first time on this phone: the shared map is the phone's
        text = theirs;
        store.set('text', text);
        setBased(theirs, head);
        load();
      } else if (theirs != null && theirs !== based)
        mergeIn(theirs);
      if (theirs != null && text === theirs) {
        setBased(theirs, head);
        status('Up to date, ' + App.when(fetched));
        break;
      }
      await sendPictures();
      const sending = text;
      let sent;
      try {
        sent = await GitHub.call(PATH, {
          method: 'PUT',
          body: { message: 'Mind map from the phone', content: GitHub.base64(sending), branch: GitHub.branch(), ...(there ? { sha: there.sha } : {}) },
        });
      } catch (e) {
        if ((e.status === 409 || e.status === 422) && tries < 3)
          continue;    // Unity sent in between: its map, merged in, and sent again
        throw e;
      }
      setBased(sending, sent?.commit?.sha ?? null);
      status('Sent, ' + App.when(new Date().toISOString()));
      break;
    }
    tidyPictures(copyList()).catch(() => {});
  } catch (e) {
    const offline = !navigator.onLine || e instanceof TypeError;
    status((text ? `The copy from ${App.when(fetched)}. ` : '') + (offline ? 'No signal - it sends when there is one.' : e.message));
  } finally {
    syncing = false;
    showChanged();
    if (again || (unsent() && Date.now() - lastRound > AFTER)) {
      again = false;
      sendSoon(0);
    }
  }
}

// Theirs merged into the phone's map (Unity's MergeIn): the newer side's saved time kept; clashes added to those
// waiting, a topic's newest replacing its older; the undo history starting over if the map changed - undoing past
// this would take their changes out again.
function mergeIn(theirsText) {
  const ours = map, theirsMap = MapText.read(theirsText);
  const basedMap = based != null ? MapText.read(based) : MapData.map();
  const time = (iso) => { const t = Date.parse(iso ?? ''); return isNaN(t) ? -Infinity : t; };
  const theirsNewer = time(theirsMap.saved) > time(ours.saved);
  const merge = new Merge(basedMap, ours, theirsMap, theirsNewer);
  merge.map.saved = theirsNewer ? theirsMap.saved : ours.saved;
  if (merge.clashes.length > 0) {
    clashes = clashes.filter((c) => !merge.clashes.some((n) => n.id === c.id)).concat(merge.clashes);
    clashesTheirsNewer = theirsNewer;
  }
  const before = text;
  map = merge.map;
  text = MapText.write(map);
  store.set('text', text);
  for (const c of clashes)
    c.ours = MapData.byId(map).get(c.id) ?? null;
  saveClashes();
  if (text !== before)
    undoSteps.clear();
  const id = selected?.id;
  selected = id ? MapData.byId(map).get(id) ?? null : null;
  render();
  renderBar();
  renderSheet();
  if (merge.clashes.length > 0) {
    sheetMode = 'clashes';
    renderSheet();
  }
}

// Pictures added here that the map uses, sent - a clash's other side counts as using one. One already there, as an
// image added twice is, isn't sent again. Those no longer used are let go of.
async function sendPictures() {
  const used = new Set(MapData.used(map).concat(clashes.filter((c) => c.theirs).flatMap((c) => c.theirs.pictures.map((p) => p.file))));
  const cache = 'caches' in window ? await caches.open(PICTURES) : null;
  for (const file of [...uploads]) {
    if (used.has(file)) {
      const path = 'mindmap/' + file;
      if (!(await GitHub.call(path))) {
        const kept = cache && await cache.match(pictureKey({ path, ref: null }));
        if (!kept)
          throw new Error(`A picture added on the phone is missing from it (${file}) - remove it from its topic and add it again.`);
        const bytes = new Uint8Array(await kept.arrayBuffer());
        await GitHub.call(path, { method: 'PUT', body: { message: 'Picture from the phone', content: GitHub.base64(bytes), branch: GitHub.branch() } });
      }
    }
    uploads = uploads.filter((u) => u !== file);
    store.set('uploads', uploads);
  }
}

// ---- Clashes ------------------------------------------------------------------------------------

// A CLASH IS PICKED, NOT DECIDED FOR HIM (DESIGN_NOTES): the same part of the same topic changed in both places
// while they were out of touch. Kept on the phone as Unity keeps its own (MapSync.SaveClashes): their side of each,
// as a map of just those topics, each where it was; until it's picked the map keeps the phone's side.
let clashes = [];
let clashesTheirsNewer = false;

function saveClashes() {
  const theirs = MapData.map();
  for (const c of clashes.filter((c) => c.theirs)) {
    const copy = Merge.copy(c.theirs);
    copy.at = MapData.spot(c.theirs);    // where it was on the map, its parent being kept by id
    theirs.roots.push(copy);
  }
  store.set('clashes', {
    theirsNewer: clashesTheirsNewer, theirs: MapText.write(theirs),
    items: clashes.map((c) => ({ id: c.id, theirsGone: !c.theirs, theirsParent: c.theirsParent, parts: c.parts })),
  });
  showChanged();
}

function loadClashes() {
  const kept = store.get('clashes', null);
  if (!kept || !map)
    return [];
  clashesTheirsNewer = kept.theirsNewer;
  const theirs = MapData.byId(MapText.read(kept.theirs)), ours = MapData.byId(map);
  return kept.items.map((item) => ({
    id: item.id, parts: item.parts, theirsParent: item.theirsParent,
    theirs: item.theirsGone ? null : theirs.get(item.id) ?? null,
    ours: ours.get(item.id) ?? null,
  }));
}

// A clash picked (Unity's MapSync.Pick): Unity's side put in the map, or the phone's left as it is.
function pick(clash, theirs) {
  Merge.pick(map, clash, theirs);
  clashes = clashes.filter((c) => c !== clash);
  if (theirs) {
    map.saved = now();
    text = MapText.write(map);
    store.set('text', text);
    undoSteps.clear();
    const id = selected?.id;
    selected = id ? MapData.byId(map).get(id) ?? null : null;
    render();
    renderBar();
    sendSoon();
  }
  saveClashes();
  if (!clashes.length)
    sheetMode = null;
  renderSheet();
}

// The picker, as a sheet: a row a topic, In Unity beside On the phone, the newer colored; a tap keeps one.
function renderClashes(sheet) {
  const h = document.createElement('h2');
  h.textContent = `Changed in both places - pick which to keep (${clashes.length})`;
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent = 'Until then, the phone\'s stays.';
  sheet.append(h, hint);
  for (const c of clashes) {
    const ours = MapData.byId(map).get(c.id) ?? null;
    const name = document.createElement('div');
    name.className = 'clash-name';
    name.textContent = ours || c.theirs ? MapData.name(ours || c.theirs) : c.id;
    const row = document.createElement('div');
    row.className = 'row clash';
    for (const [theirs, where, topic] of [[true, 'In Unity', c.theirs], [false, 'On the phone', ours]]) {
      const b = document.createElement('button');
      b.textContent = `${where}: ${describe(topic, c)}`;
      if (theirs === clashesTheirsNewer)
        b.classList.add('newer');
      b.addEventListener('click', () => pick(c, theirs));
      row.appendChild(b);
    }
    sheet.append(name, row);
  }
}

// What one side has for the parts in question, short (Unity's Describe).
function describe(t, c) {
  if (!t)
    return 'deleted';
  const short = (s) => {
    s = (s ?? '').replace(/\n/g, ' ').split('**').join('');
    return s.length > 60 ? s.slice(0, 57) + '...' : s.length === 0 ? '(empty)' : s;
  };
  return c.parts.map((part) => {
    switch (part) {
      case 'text': return short(t.text);
      case 'note': return 'note: ' + short(t.note);
      case 'deleted': return 'changed: ' + short(t.text);
      case 'checkbox': return t.check == null ? 'no checkbox' : t.check ? 'checked' : 'unchecked';
      case 'icon': return 'icon ' + (t.icon ?? 'none');
      case 'color': return 'color ' + (t.color ?? 'its branch\'s');
      case 'link': return 'link ' + (t.url ?? 'none');
      case 'style': return 'style ' + Headings.name(t.style);
      case 'align': return 'aligned ' + t.align + ', ' + t.valign;
      case 'width': return t.width == null ? 'fits its text' : 'width ' + Math.round(t.width);
      case 'images': return t.pictures.length === 0 ? 'no pictures' : t.pictures.length === 1 ? 'a picture' : t.pictures.length + ' pictures';
      case 'size': return 'text size ' + +t.size.toFixed(2);
      default: return part + ' changed';
    }
  }).join('; ');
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
  pinch: () => (selected && !choosing && boxes.has(selected) ? resizing(selected) : null),    // with a card selected, its width
  done: () => store.set('view', view),
});

$('#refresh').addEventListener('click', () => round());
$('#clashes').addEventListener('click', () => showSheet('clashes'));
window.addEventListener('online', () => round());
$('#undo').addEventListener('click', undo);
const edit = $('#edit');
edit.addEventListener('input', mirror);
// Enter, from a phone's keyboard or a computer's: done, or the next topic
edit.addEventListener('beforeinput', (e) => {
  if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
    e.preventDefault();
    enter();
  }
});
edit.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    enter();
  } else if (e.key === 'Escape')
    finishEdit();
});
edit.addEventListener('blur', () => setTimeout(() => {
  if (editing && document.activeElement !== edit)
    finishEdit();    // the keyboard put away
}));
// While a topic's text is written in, a press on the map leaves it the keyboard: the tap that started writing - on
// the card's edge, not its words - and a pan don't put it away. A tap elsewhere finishes it (tap).
$('#map').addEventListener('mousedown', (e) => {
  if (editing && !e.target.closest('#edit'))
    e.preventDefault();
});
$('#picture-file').addEventListener('change', (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (file && selected)
    addPicture(selected, file);
});
$('#open-settings').addEventListener('click', async () => {
  if (await GitHub.openSettings())
    round();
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
  if (document.visibilityState === 'hidden') {
    flushTyping();
    if (unsent())
      round();    // sent before the phone puts it away, if it can be
  }
  else if (Date.now() - lastRound > 20000)
    round();
});
App.installable($('#install'));

if (text)
  load();
if (fetched && text)
  status(`The copy from ${App.when(fetched)}.`);
if (GitHub.ready())
  round();
else {
  status('Set the sync repo in Settings to get the map.');
  GitHub.openSettings().then((saved) => saved && round());
}
