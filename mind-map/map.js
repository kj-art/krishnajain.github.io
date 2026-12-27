'use strict';

// THE MIND MAP'S FILE AND ITS MERGE, ON THE PHONE: Unity's own, rule for rule - MindMapData.cs, MindMapText.cs and
// MindMapMerge.cs in the game repo's Assets/Scripts/Tools/Editor/MindMap - so a map the phone writes reads in Unity
// to the character, and two sides' changes come together the same whichever side puts them together. A change to
// one is a change to the other. The file's shape is drawn out at the top of MindMapText.cs.
//
// A map is { title, saved, headings, roots }; a topic is MapData.topic()'s fields - align "left", "center" or
// "right", valign "top", "center" or "bottom", at { x, y } its step from its parent. Numbers are kept as Unity keeps
// them, in single precision (Math.fround), so what's written comes out the same.

// ---- The map ------------------------------------------------------------------------------------

const MapData = {
  USUAL: 1.88,    // a picture's usual scale, SimpleMind's - drawn at most 200 across (Unity's Picture.Usual)
  get LEAST() { return Math.fround(MapData.USUAL / 4); },
  get MOST() { return Math.fround(MapData.USUAL * 2); },

  map() {
    return { title: 'Mind Map', saved: null, headings: [], roots: [] };
  },

  topic(fields) {
    return Object.assign({
      id: null, text: '', note: '', check: null, shelved: false, icon: null, color: null, size: 1, style: 0, width: null,
      align: 'left', valign: 'bottom', url: null, at: { x: 0, y: 0 }, wire: '', wireSize: 1, wireColor: null, wireTextColor: null,
      parent: null, children: [], pictures: [], links: [],
    }, fields);
  },

  picture(fields) {
    return Object.assign({ file: null, scale: 1, beside: false }, fields);
  },

  link(fields) {
    return Object.assign({ to: null, label: '', size: 1, color: null, textColor: null, solid: false }, fields);
  },

  heading(fields) {
    return Object.assign({ bold: false, italic: false, size: 1, align: 'left', valign: 'bottom' }, fields);
  },

  // Every topic, each before its children.
  all(map) {
    const all = [];
    const gather = (t) => { all.push(t); t.children.forEach(gather); };
    map.roots.forEach(gather);
    return all;
  },

  // A topic and everything under it.
  branch(t) {
    const all = [];
    const gather = (x) => { all.push(x); x.children.forEach(gather); };
    gather(t);
    return all;
  },

  // Every topic by its id - the first, if two share one.
  byId(map) {
    const byId = new Map();
    for (const t of MapData.all(map))
      if (t.id && !byId.has(t.id))
        byId.set(t.id, t);
    return byId;
  },

  // The topic's first line, without the Markdown - how a cross-link to it is written.
  name(t) {
    const first = CSharp.trim((t.text ?? '').split('\n')[0].split('**').join(''));
    return first.length > 1 && first.startsWith('*') && first.endsWith('*') ? first.slice(1, -1) : first;
  },

  // SHELVED, ITS OWN OR ITS BRANCH'S: an idea he isn't putting in but hasn't the heart to delete. Everything under a
  // shelved topic is shelved with it; one is saved by moving it out from under.
  isShelved(t) {
    for (let at = t; at; at = at.parent)
      if (at.shelved)
        return true;
    return false;
  },

  // Where it sits on the map: its parent's spot and its own step from it.
  spot(t) {
    if (!t.parent)
      return t.at;
    const p = MapData.spot(t.parent);
    return { x: Math.fround(p.x + t.at.x), y: Math.fround(p.y + t.at.y) };
  },

  isImage(icon) {
    return icon != null && icon.startsWith('images/');
  },

  // Every image the map uses, as its path in mindmap/.
  used(map) {
    return MapData.all(map).flatMap((t) => t.pictures.map((p) => p.file).concat(MapData.isImage(t.icon) ? [t.icon] : []));
  },
};

// ---- Heading styles -----------------------------------------------------------------------------

// A HEADING STYLE: a topic with one is drawn with its bold, italic, size and alignment, so changing the style changes
// every topic on it.
const Headings = {
  name(style) {
    return style > 0 ? 'Heading ' + style : 'Normal';
  },

  // How a topic is drawn: its style's look, or its own - bold or italic as the whole text wrapped in ** or *.
  look(map, t) {
    if (t.style > 0 && t.style <= map.headings.length) {
      const h = map.headings[t.style - 1];
      return { bold: h.bold, italic: h.italic, size: h.size };
    }
    const { bold, italic } = Headings.unwrap(t.text);
    return { bold, italic, size: t.size };
  },

  // How its text is aligned: its style's, or its own.
  align(map, t) {
    if (t.style > 0 && t.style <= map.headings.length) {
      const h = map.headings[t.style - 1];
      return { align: h.align, valign: h.valign };
    }
    return { align: t.align, valign: t.valign };
  },

  // Normal, a heading, or Custom - its own look.
  describe(map, t) {
    if (t.style > 0)
      return Headings.name(t.style);
    const { bold, italic } = Headings.unwrap(t.text);
    return bold || italic || Math.abs(t.size - 1) > Math.fround(0.001) || t.align !== 'left' || t.valign !== 'bottom' ? 'Custom' : 'Normal';
  },

  // A style given: it overwrites the topic's own look - the whole-text bold and italic, its size, its alignment.
  apply(t, style) {
    t.text = Headings.unwrap(t.text).text;
    t.size = 1;
    t.align = 'left';
    t.valign = 'bottom';
    t.style = style;
  },

  // Off its style, keeping its look as its own - before its look is changed directly.
  detach(map, t) {
    if (t.style === 0)
      return;
    const { bold, italic, size } = Headings.look(map, t);
    Object.assign(t, Headings.align(map, t));
    t.style = 0;
    t.size = size;
    t.text = Headings.wrap(Headings.unwrap(t.text).text, bold, italic);
  },

  // The text without a bold or italic wrapped round all of it, and whether it was.
  unwrap(text) {
    text = text ?? '';
    let bold = false, italic = false;
    if (text.length > 4 && text.startsWith('**') && text.endsWith('**') && !text.slice(2, -2).includes('**')) {
      bold = true;
      text = text.slice(2, -2);
    }
    if (text.length > 2 && text[0] === '*' && text[text.length - 1] === '*' && text[1] !== '*' && !text.slice(1, -1).includes('*')) {
      italic = true;
      text = text.slice(1, -1);
    }
    return { bold, italic, text };
  },

  wrap(text, bold, italic) {
    if (text.length === 0)
      return text;
    if (italic)
      text = '*' + text + '*';
    return bold ? '**' + text + '**' : text;
  },
};

// ---- Colors and icons ---------------------------------------------------------------------------

const Choices = {
  // SimpleMind's palette as its dark mode draws a card, 1 to 8, measured from his screenshot of the map.
  COLORS: ['#4b341a', '#5b0e1e', '#463408', '#423d0b', '#203a2c', '#192f39', '#321e47', '#491849'],

  // The pastels the import guessed before: read as the color at that number.
  GUESSED: ['#fff2b3', '#cde8f6', '#d8f0c8', '#f9d3d3', '#e5d8f5', '#fbe0c3', '#c9efe8', '#ead9c6'],

  current(color) {
    const i = color == null ? -1 : Choices.GUESSED.indexOf(color.toLowerCase());
    return i >= 0 ? Choices.COLORS[i] : color;
  },

  // Plain symbols and emoji - SimpleMind's icons as they came over, the four he used most first.
  SYMBOLS: [
    '★', '!', '⚔', '↓', '❤', '🙂', '😉', '🙁', '🧮', '🏃', '👑', '✏', '🌧', '👪', '🚗', '🛠', '🤝', '📶', '🏠', '🌡', '🐊',
    '🔥', '📉', '💵', '🎩', '📏', '📖', '🎵', '🏊', '💡', '⌛', '🌳', '🏁',
  ],
};

// ---- What C# does with text and numbers, as JavaScript ------------------------------------------

const CSharp = {
  // C#'s white space - char.IsWhiteSpace - which isn't quite JavaScript's \s.
  WHITE: '[\\t\\n\\v\\f\\r\\x85\\p{Z}]',
  trim(s) { return CSharp.trimEnd(s.replace(new RegExp('^' + CSharp.WHITE + '+', 'u'), '')); },
  trimEnd(s) { return s.replace(new RegExp(CSharp.WHITE + '+$', 'u'), ''); },

  // A number as C#'s float.TryParse reads it, with the file's own dot; otherwise, `otherwise`.
  float(s, otherwise) {
    return /^[ \t\n\v\f\r]*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[ \t\n\v\f\r]*$/.test(s ?? '') ? Math.fround(parseFloat(s.trim())) : otherwise;
  },

  // A whole number as C#'s int.TryParse reads it, or null.
  int(s) {
    if (!/^[ \t\n\v\f\r]*[+-]?\d+[ \t\n\v\f\r]*$/.test(s ?? ''))
      return null;
    const n = parseInt(s.trim(), 10);
    return n >= -2147483648 && n <= 2147483647 ? n : null;
  },

  // A number as the file writes it: whole when it nearly is, otherwise to two places at most.
  num(v) {
    if (Math.abs(v - Math.round(v)) < Math.fround(0.005))
      return String(Math.round(v) || 0);
    return CSharp.places(v, 2);
  },

  // C#'s "0.##"-style formatting of a float: up to n places, no trailing zeros. C# takes the float to 7 significant
  // digits first, then rounds those to the places, a 5 going up - so 1.005 is "1.01", where JavaScript's own rounding
  // of the same float (1.00499999...) would give "1".
  places(v, n) {
    let digits = Math.abs(v).toPrecision(7);
    if (digits.includes('e'))    // 7 digits of a big number, or a tiny one that rounds to nothing
      digits = Math.abs(v) < 1 ? '0' : BigInt(Math.round(Number(digits))).toString();
    let [whole, part = ''] = digits.split('.');
    if (part.length > n) {
      const up = part[n] >= '5';
      part = part.slice(0, n);
      if (up) {
        const raised = (BigInt(whole + part) + 1n).toString().padStart(whole.length + part.length, '0');
        whole = raised.slice(0, raised.length - n) || '0';
        part = raised.slice(raised.length - n);
      }
    }
    part = part.replace(/0+$/, '');
    const s = whole.replace(/^0+(?=\d)/, '') + (part ? '.' + part : '');
    return v < 0 || Object.is(v, -0) ? '-' + s : s;    // C# keeps the sign of a negative that rounds to nothing: "-0"
  },
};

// ---- The map as text ----------------------------------------------------------------------------

const MapText = {
  INDENT: '  ',
  SHELVED: '(shelved)',
  COMMENT: new RegExp(CSharp.WHITE + '*<!--([^\\n]*?)-->' + CSharp.WHITE + '*$', 'u'),
  HEADING: new RegExp('^<!-- heading (\\p{Nd}+):([^\\n]*?)-->' + CSharp.WHITE + '*$', 'u'),
  ESCAPED: new RegExp('^(' + CSharp.WHITE + '|[-*+] |>|→|!\\[|<|\\\\|#|\\p{Nd}+[.)] )', 'u'),
  ALIGNS: ['left', 'center', 'right'],
  VALIGNS: ['top', 'center', 'bottom'],

  write(map) {
    let s = '# ' + (map.title ?? '');
    if (map.saved)
      s += '  <!-- saved=' + map.saved + ' -->';
    s += '\n';
    // the heading styles, a hidden line each
    map.headings.forEach((h, i) => {
      const look = [];
      if (h.bold)
        look.push('bold');
      if (h.italic)
        look.push('italic');
      look.push('size=' + CSharp.num(h.size));
      look.push(...MapText.aligned(h.align, h.valign));
      s += '<!-- heading ' + (i + 1) + ': ' + look.join(' ') + ' -->\n';
    });
    const byId = MapData.byId(map);
    const out = [s];
    for (const root of map.roots) {
      out.push('\n');
      MapText.writeTopic(out, root, 0, byId);
    }
    return out.join('');
  },

  writeTopic(out, t, depth, byId) {
    const pad = MapText.INDENT.repeat(depth), inner = pad + MapText.INDENT;
    const lines = MapText.lines(t.text);

    let first = '- ';
    if (t.check != null)
      first += t.check ? '[x] ' : '[ ] ';
    const iconInText = !!t.icon && !MapData.isImage(t.icon), struck = MapData.isShelved(t);
    if (iconInText)
      first += t.icon + ' ';
    else if (!struck && /^(\[[ xX]\] |\\)/.test(lines[0]))
      first += '\\';    // text that would read as a checkbox, or that starts with the backslash this adds
    first += struck ? MapText.strike(lines[0]) : lines[0];
    if (t.shelved)
      first += lines[0].length === 0 ? MapText.SHELVED : ' ' + MapText.SHELVED;

    const meta = ['id=' + (t.id ?? ''), 'at=' + CSharp.num(t.at.x) + ',' + CSharp.num(t.at.y)];
    if (t.color)
      meta.push('color=' + t.color);
    if (t.style > 0)
      meta.push('style=' + t.style);
    if (Math.abs(t.size - 1) > Math.fround(0.001))
      meta.push('size=' + CSharp.num(t.size));
    if (t.width != null)
      meta.push('width=' + CSharp.num(t.width));
    meta.push(...MapText.aligned(t.align, t.valign));
    if (iconInText)
      meta.push('icon');
    else if (t.icon)
      meta.push('icon=' + t.icon);
    if (t.shelved)
      meta.push('shelved');
    if (t.wire)
      meta.push('wire=' + MapText.quote(t.wire));
    if (Math.abs(t.wireSize - 1) > Math.fround(0.001))
      meta.push('wiresize=' + CSharp.num(t.wireSize));
    if (t.wireColor)
      meta.push('wirecolor=' + t.wireColor);
    if (t.wireTextColor)
      meta.push('wiretextcolor=' + t.wireTextColor);
    out.push(pad + first + '  <!-- ' + meta.join(' ') + ' -->\n');

    for (const line of lines.slice(1))
      out.push(inner + (!struck ? MapText.escape(line) : line.length === 0 ? '\\' : MapText.strike(line)) + '\n');
    if (t.url)
      out.push(inner + '<' + t.url + '>\n');
    for (const p of t.pictures) {
      let line = inner + '![](' + (p.file ?? '') + ')';
      const pm = [];
      if (Math.abs(p.scale - 1) > Math.fround(0.001))
        pm.push('scale=' + CSharp.num(p.scale));
      if (p.beside)
        pm.push('beside');
      if (pm.length > 0)
        line += '  <!-- ' + pm.join(' ') + ' -->';
      out.push(line + '\n');
    }
    if (t.note)
      for (const line of t.note.split('\n'))
        out.push(inner + (line.length === 0 ? '>' : '> ' + line) + '\n');
    for (const link of t.links) {
      const target = byId.get(link.to ?? '');
      let line = inner + '→ ' + (target ? MapData.name(target) : '?');
      if (link.label)
        line += ' — ' + link.label.split('\n').join(' ');
      out.push(line + '  <!-- to=' + (link.to ?? '') + (link.solid ? ' solid' : '')
        + (Math.abs(link.size - 1) > Math.fround(0.001) ? ' size=' + CSharp.num(link.size) : '')
        + (link.color ? ' color=' + link.color : '') + (link.textColor ? ' textcolor=' + link.textColor : '') + ' -->\n');
    }
    for (const child of t.children)
      MapText.writeTopic(out, child, depth + 1, byId);
  },

  // A topic's lines never end in spaces: the comment after the first line takes them, and an editor or git may too.
  lines(text) {
    return (text ?? '').split('\n').map(CSharp.trimEnd);
  },

  // A line of text that would read as something else - a bullet, a quote, a link, an image - or that starts with the
  // backslash this adds. An empty line is a lone backslash, since blank lines are skipped.
  escape(line) {
    return line.length === 0 || MapText.ESCAPED.test(line) ? '\\' + line : line;
  },

  // A shelved topic's line, struck through - an empty one left as it is, since ~~~~ strikes nothing.
  strike(line) {
    return line.length === 0 ? line : '~~' + line + '~~';
  },

  unstrike(line) {
    return line.length >= 4 && line.startsWith('~~') && line.endsWith('~~') ? line.slice(2, -2) : line;
  },

  // An alignment as the file writes it: only what isn't the default - left, and along the bottom.
  aligned(align, valign) {
    const out = [];
    if (align !== 'left')
      out.push('align=' + align);
    if (valign !== 'bottom')
      out.push('valign=' + valign);
    return out;
  },

  // A named value - "center" - or its number, as C#'s Enum.TryParse takes them; the default where it's missing or
  // unknown.
  parse(s, names, otherwise) {
    if (s == null)
      return otherwise;
    const word = CSharp.trim(s).toLowerCase();
    if (names.includes(word))
      return word;
    const n = CSharp.int(word);
    return n != null && n >= 0 && n < names.length ? names[n] : otherwise;
  },

  read(text) {
    const map = MapData.map();
    const stack = [];    // the topic open at each depth
    const linkNames = [];
    const noted = new Set();    // a note's first line may be blank, so "has a note" isn't "note isn't empty"
    for (const raw of (text ?? '').split('\r\n').join('\n').split('\n')) {
      if (CSharp.trim(raw).length === 0)
        continue;
      if (raw.startsWith('# ') && map.roots.length === 0) {
        const { readable, meta } = MapText.split(raw.slice(2));
        map.title = CSharp.trim(readable);
        map.saved = MapText.get(meta, 'saved');
        continue;
      }
      const heading = MapText.HEADING.exec(raw);
      if (heading && map.roots.length === 0) {
        const h = MapData.heading();
        for (const part of heading[2].split(' ').filter((p) => p.length > 0))
          if (part === 'bold')
            h.bold = true;
          else if (part === 'italic')
            h.italic = true;
          else if (part.startsWith('size='))
            h.size = CSharp.float(part.slice(5), 1);
          else if (part.startsWith('align='))
            h.align = MapText.parse(part.slice(6), MapText.ALIGNS, 'left');
          else if (part.startsWith('valign='))
            h.valign = MapText.parse(part.slice(7), MapText.VALIGNS, 'bottom');
        map.headings.push(h);
        continue;
      }
      const spaces = raw.length - raw.replace(/^ +/, '').length;
      let line = raw.slice(spaces);
      if (line.startsWith('- ') && spaces % 2 === 0 && spaces / 2 <= stack.length) {
        const depth = spaces / 2;
        const topic = MapText.readBullet(line.slice(2), depth > 0 && MapData.isShelved(stack[depth - 1]));
        stack.length = depth;
        if (depth === 0)
          map.roots.push(topic);
        else {
          topic.parent = stack[depth - 1];
          topic.parent.children.push(topic);
        }
        stack.push(topic);
        continue;
      }
      // a line inside the topic whose body is at this depth
      const owner = Math.floor(spaces / 2) - 1;
      if (owner < 0 || owner >= stack.length)
        throw new Error(`A line the map can't place: "${CSharp.trim(raw)}"`);
      stack.length = owner + 1;
      const t = stack[owner];
      line = raw.slice(Math.min(raw.length, (owner + 1) * MapText.INDENT.length));
      if (line.startsWith('>')) {
        const first = !noted.has(t);
        noted.add(t);
        t.note = (first ? '' : t.note + '\n') + (line.startsWith('> ') ? line.slice(2) : line.slice(1));
      } else if (line.startsWith('→ ')) {
        const { readable, meta } = MapText.split(line.slice(2));
        const link = MapData.link({ to: MapText.get(meta, 'to'), solid: 'solid' in meta, color: MapText.get(meta, 'color'), textColor: MapText.get(meta, 'textcolor') });
        if ('size' in meta)
          link.size = CSharp.float(meta.size, 1);
        t.links.push(link);
        linkNames.push({ link, readable });
      } else if (line.startsWith('![')) {
        const { readable, meta } = MapText.split(line);
        const m = /^!\[[^\]]*\]\(([^)]*)\)/.exec(readable);
        const p = MapData.picture({ file: m ? m[1] : '' });
        if ('scale' in meta)
          p.scale = CSharp.float(meta.scale, 1);
        // one placed apart from its topic (SimpleMind's, "at=") is a portrait: nothing could select or move it where
        // it stood
        p.beside = 'beside' in meta || 'at' in meta;
        t.pictures.push(p);
      } else if (line.startsWith('<') && line.endsWith('>') && !line.startsWith('<!--'))
        t.url = line.slice(1, -1);
      else if (MapData.isShelved(t))
        t.text += '\n' + (line === '\\' ? '' : MapText.unstrike(line));
      else
        t.text += '\n' + (line.startsWith('\\') ? line.slice(1) : line);
    }
    // a cross-link's label is what follows the name of the topic it points at
    const byId = MapData.byId(map);
    for (const { link, readable } of linkNames) {
      const target = byId.get(link.to ?? '');
      const name = target ? MapData.name(target) : null;
      const dash = readable.indexOf(' — ', name != null && readable.startsWith(name) ? name.length : 0);
      link.label = dash >= 0 ? readable.slice(dash + 3) : '';
    }
    return map;
  },

  // A bullet's line - struck, under a shelved topic.
  readBullet(line, struck) {
    let { readable, meta } = MapText.split(line);
    const t = MapData.topic({ id: MapText.get(meta, 'id'), color: Choices.current(MapText.get(meta, 'color')) });
    t.shelved = 'shelved' in meta;
    struck = struck || t.shelved;
    if ('at' in meta)
      t.at = MapText.vector(meta.at);
    if ('size' in meta)
      t.size = CSharp.float(meta.size, 1);
    if ('style' in meta)
      t.style = CSharp.int(meta.style) ?? 0;
    t.align = MapText.parse(MapText.get(meta, 'align'), MapText.ALIGNS, 'left');
    t.valign = MapText.parse(MapText.get(meta, 'valign'), MapText.VALIGNS, 'bottom');
    if ('width' in meta)
      t.width = CSharp.float(meta.width, 0) > 0 ? CSharp.float(meta.width, 0) : null;
    t.wire = MapText.get(meta, 'wire') ?? '';
    if ('wiresize' in meta)
      t.wireSize = CSharp.float(meta.wiresize, 1);
    t.wireColor = MapText.get(meta, 'wirecolor');
    t.wireTextColor = MapText.get(meta, 'wiretextcolor');
    if (readable.startsWith('[ ] ') || readable.startsWith('[x] ') || readable.startsWith('[X] ')) {
      t.check = readable[1] !== ' ';
      readable = readable.slice(4);
    }
    if ('icon' in meta) {
      if (meta.icon)
        t.icon = meta.icon;
      else {
        const space = readable.indexOf(' ');
        t.icon = space < 0 ? readable : readable.slice(0, space);
        readable = space < 0 ? '' : readable.slice(space + 1);
      }
    } else if (!struck && readable.startsWith('\\'))
      readable = readable.slice(1);
    if (t.shelved)
      readable = readable === MapText.SHELVED ? '' : readable.endsWith(' ' + MapText.SHELVED) ? readable.slice(0, -MapText.SHELVED.length - 1) : readable;
    t.text = struck ? MapText.unstrike(readable) : readable;
    return t;
  },

  // The words of a line, and what's in the comment at its end: "id=k3f9a2 at=420,-80 icon".
  // parts apart by spaces, but a quoted value's spaces its own: wire="Dual unlock" (Unity's MapText.Split)
  split(line) {
    const meta = Object.create(null);
    const m = MapText.COMMENT.exec(line);
    if (!m)
      return { readable: line, meta };
    const inside = m[1];
    for (let i = 0; i < inside.length;) {
      if (inside[i] === ' ') {
        i++;
        continue;
      }
      const start = i;
      while (i < inside.length && inside[i] !== ' ' && inside[i] !== '=')
        i++;
      const key = inside.slice(start, i);
      if (i >= inside.length || inside[i] !== '=') {
        meta[key] = '';
        continue;
      }
      i++;
      let value = '';
      if (i < inside.length && inside[i] === '"') {
        for (i++; i < inside.length && inside[i] !== '"'; i++)
          value += inside[i] === '\\' && i + 1 < inside.length ? inside[++i] : inside[i];
        i++;    // the closing quote
      } else
        for (; i < inside.length && inside[i] !== ' '; i++)
          value += inside[i];
      meta[key] = value;
    }
    return { readable: line.slice(0, m.index), meta };
  },

  // A value with spaces in it, for the comment: quoted, its quotes and backslashes after a backslash. On one line.
  quote(value) {
    return '"' + value.split('\n').join(' ').split('\\').join('\\\\').split('"').join('\\"') + '"';
  },

  get(meta, key) {
    const value = meta[key];
    return value != null && value.length > 0 ? value : null;
  },

  vector(s) {
    const xy = s.split(',');
    return xy.length === 2 ? { x: CSharp.float(xy[0], 0), y: CSharp.float(xy[1], 0) } : { x: 0, y: 0 };
  },
};

// ---- Two sides' changes, put together -----------------------------------------------------------

// Three versions: BASED, the last both sides had; OURS, this side's; THEIRS, the other's. Topic by topic, by id, and
// part by part:
//   - what only one side changed is taken from that side, without asking;
//   - WHERE A TOPIC IS - its parent, its step from it, its place among its siblings - never asks: the side that moved
//     it wins, the newer side if both did;
//   - anything else both sides changed differently is a CLASH, picked by him; until then the map keeps ours;
//   - a topic one side deleted and the other changed is a clash too (keep it, or let it go); deleted and not changed,
//     it goes. A topic left with no parent goes where its parent was.
// A clash is { id, ours, theirs, theirsParent, parts } - ours or theirs null where that side deleted it, parts what
// differs ("text", "note"... or "deleted").
class Merge {
  constructor(based, ours, theirs, theirsNewer) {
    const B = MapData.byId(based), O = MapData.byId(ours), T = MapData.byId(theirs);
    this.clashes = [];
    this.taken = 0;    // changes of theirs that went in by themselves
    const map = this.map = MapData.map();
    map.title = Merge.changed(based.title, theirs.title) && !Merge.changed(based.title, ours.title) ? theirs.title : ours.title;
    // the heading styles, all together: the side that changed them, the newer if both did
    const oStyled = Merge.looks(ours) !== Merge.looks(based), tStyled = Merge.looks(theirs) !== Merge.looks(based);
    map.headings.push(...(tStyled && (!oStyled || theirsNewer) ? theirs : ours).headings.map(Merge.copyHeading));

    // what each topic is, part by part, and whether it's there at all
    const merged = new Map();
    const ids = [...O.keys()];
    for (const id of T.keys())
      if (!O.has(id))
        ids.push(id);
    for (const id of ids) {
      const b = B.get(id), o = O.get(id), t = T.get(id);
      if (o && t) {
        const m = Merge.copy(o);
        const clash = { id, ours: o, theirs: t, theirsParent: t.parent?.id ?? null, parts: [] };
        for (const part of Merge.PARTS) {
          const bv = b ? part.get(b) : null, ov = part.get(o), tv = part.get(t);
          if (ov === tv || tv === bv)
            continue;
          if (ov === bv) {
            part.copy(m, t);
            this.taken++;
          } else
            clash.parts.push(part.name);
        }
        if (clash.parts.length > 0)
          this.clashes.push(clash);
        merged.set(id, m);
      } else if (o) {    // not in theirs: new here, or deleted there
        if (!b)
          merged.set(id, Merge.copy(o));
        else if (Merge.PARTS.some((p) => p.get(o) !== p.get(b))) {
          merged.set(id, Merge.copy(o));
          this.clashes.push({ id, ours: o, theirs: null, theirsParent: null, parts: ['deleted'] });
        } else
          this.taken++;    // deleted there, untouched here: it goes
      } else {    // not in ours: new there, or deleted here
        if (!b) {
          merged.set(id, Merge.copy(t));
          this.taken++;
        } else if (Merge.PARTS.some((p) => p.get(t) !== p.get(b)))
          this.clashes.push({ id, ours: null, theirs: t, theirsParent: t.parent?.id ?? null, parts: ['deleted'] });    // stays deleted until picked
        // deleted here, untouched there: it stays gone
      }
    }

    // where each one is: the side that moved it, the newer if both did
    const place = new Map();
    for (const id of merged.keys()) {
      const b = B.get(id), o = O.get(id), t = T.get(id);
      const oMoved = !!o && (!b || Merge.moved(b, o)), tMoved = !!t && (!b || Merge.moved(b, t));
      const from = !o ? t : !t ? o : oMoved && tMoved ? (theirsNewer ? t : o) : tMoved ? t : o;
      place.set(id, { parent: from.parent?.id ?? null, at: { x: from.at.x, y: from.at.y }, side: from });
    }

    // a topic whose parent is gone goes where its parent was, climbing as far as it must
    const climb = () => {
      for (const id of merged.keys()) {
        let { parent, at, side } = place.get(id);
        while (parent != null && !merged.has(parent)) {
          const gone = B.get(parent) ?? O.get(parent) ?? T.get(parent) ?? null;
          const by = gone?.at ?? { x: 0, y: 0 };
          at = { x: Math.fround(at.x + by.x), y: Math.fround(at.y + by.y) };
          parent = gone?.parent?.id ?? null;
        }
        place.set(id, { parent, at, side });
      }
    };

    // TWO MOVES THAT WOULD PUT TOPICS UNDER EACH OTHER: one side moving A under B while the other moved B under A left
    // each under the other, joined to nothing, and both dropped out of the map. The newer side's move wins, as with
    // any move both sides made: a topic in the loop that the older side moved goes back to where the newer side has
    // it. If none can - a loop made by climbing past a deleted parent - the first in it floats where it was.
    const older = theirsNewer ? O : T, newer = theirsNewer ? T : O;
    for (climb(); ; climb()) {
      const loop = Merge.loop(place);
      if (!loop)
        break;
      const back = loop.find((id) => place.get(id).side === (older.get(id) ?? null) && newer.has(id));
      if (back !== undefined) {
        const n = newer.get(back);
        place.set(back, { parent: n.parent?.id ?? null, at: { x: n.at.x, y: n.at.y }, side: n });
      } else {
        const first = place.get(loop[0]);
        place.set(loop[0], { parent: null, at: MapData.spot(first.side), side: first.side });
      }
    }

    // the tree, each parent's children in the order of the side that reordered them - the newer if both did
    for (const id of merged.keys())
      merged.get(id).at = place.get(id).at;
    const groups = new Map();
    for (const id of merged.keys()) {
      const key = place.get(id).parent ?? '';
      if (!groups.has(key))
        groups.set(key, []);
      groups.get(key).push(id);
    }
    for (const [key, group] of groups) {
      const order = Merge.order(key, group, B, O, T, based, ours, theirs, theirsNewer);
      if (key === '')
        map.roots.push(...order.map((id) => merged.get(id)));
      else
        for (const id of order) {
          merged.get(id).parent = merged.get(key);
          merged.get(key).children.push(merged.get(id));
        }
    }
  }

  static order(parent, ids, B, O, T, based, ours, theirs, theirsNewer) {
    const kids = (side, whole) => (parent === '' ? whole.roots : side.has(parent) ? side.get(parent).children : []).map((c) => c.id);
    const b = kids(B, based), o = kids(O, ours), t = kids(T, theirs);
    const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
    const oChanged = !same(Merge.relative(o, b), Merge.relative(b, o)), tChanged = !same(Merge.relative(t, b), Merge.relative(b, t));
    const first = tChanged && (!oChanged || theirsNewer) ? t : o, second = first === t ? o : t;
    const result = first.filter((id) => ids.includes(id));
    // the rest - placed by the other side - after the one they followed there, or at the start
    const rest = [...new Set(second.concat(b).filter((id) => ids.includes(id)))].filter((id) => !result.includes(id));
    for (const id of rest) {
      const from = second.includes(id) ? second : b;
      const at = from.indexOf(id);
      const before = from.slice(0, at).filter((x) => result.includes(x)).pop();
      result.splice(before === undefined ? 0 : result.indexOf(before) + 1, 0, id);
    }
    for (const id of ids)    // come from a parent that's gone
      if (!result.includes(id))
        result.push(id);
    return result;
  }

  // A loop in where the topics are - each under the next, the last under the first - or null. Parents are all in the
  // map by now, or null.
  static loop(place) {
    const done = new Set();
    for (const start of place.keys()) {
      const path = [];
      for (let id = start; id != null && !done.has(id); id = place.get(id).parent) {
        const at = path.indexOf(id);
        if (at >= 0)
          return path.slice(at);
        path.push(id);
      }
      path.forEach((id) => done.add(id));
    }
    return null;
  }

  // The order of what's in both lists - whether one side reordered rather than only added or removed.
  static relative(a, b) {
    return a.filter((x) => b.includes(x));
  }

  static moved(b, x) {
    const dx = Math.fround(b.at.x - x.at.x), dy = Math.fround(b.at.y - x.at.y);
    return (b.parent?.id ?? null) !== (x.parent?.id ?? null) || Math.fround(Math.fround(dx * dx) + Math.fround(dy * dy)) > Math.fround(0.01);
  }

  static changed(a, b) {
    return (a ?? '') !== (b ?? '');
  }

  static looks(map) {
    return map.headings.map((h) => h.bold + ' ' + h.italic + ' ' + CSharp.places(h.size, 3) + ' ' + h.align + ' ' + h.valign).join('|');
  }

  // ---- Picking ----

  // A clash picked: theirs takes their side's parts into the map (or deletes, or brings back); ours leaves it.
  static pick(map, clash, theirs) {
    if (!theirs)
      return;
    const byId = MapData.byId(map);
    const here = byId.get(clash.id);
    if (!clash.theirs) {    // deleted there: it goes, its children up to its parent
      if (here)
        Merge.remove(map, here);
      return;
    }
    if (!here) {    // deleted here, changed there: it comes back, under its parent if that's still here
      const back = Merge.copy(clash.theirs);
      const parent = clash.theirsParent != null ? byId.get(clash.theirsParent) : null;
      if (parent) {
        back.parent = parent;
        parent.children.push(back);
      } else {
        back.at = MapData.spot(clash.theirs);    // its parent's gone too: it floats where it was
        map.roots.push(back);
      }
      return;
    }
    for (const part of Merge.PARTS)
      if (clash.parts.includes(part.name))
        part.copy(here, clash.theirs);
  }

  // A topic taken out, its children kept where they are on the map, under its parent.
  static remove(map, t) {
    const into = t.parent ? t.parent.children : map.roots;
    const at = into.indexOf(t);
    into.splice(at, 1);
    for (const child of t.children) {
      child.at = { x: Math.fround(child.at.x + t.at.x), y: Math.fround(child.at.y + t.at.y) };    // the same spot on the map
      child.parent = t.parent;
    }
    into.splice(at, 0, ...t.children);
    t.children = [];
  }

  // ---- Copies ----

  // A topic's own parts, without its place in the tree.
  static copy(t) {
    return MapData.topic({
      id: t.id, text: t.text, note: t.note, check: t.check, shelved: t.shelved, icon: t.icon, color: t.color, size: t.size, style: t.style, width: t.width,
      align: t.align, valign: t.valign, url: t.url, at: { x: t.at.x, y: t.at.y }, wire: t.wire, wireSize: t.wireSize,
      wireColor: t.wireColor, wireTextColor: t.wireTextColor,
      pictures: t.pictures.map((p) => MapData.picture({ file: p.file, scale: p.scale, beside: p.beside })),
      links: t.links.map((l) => MapData.link({ to: l.to, label: l.label, size: l.size, color: l.color, textColor: l.textColor, solid: l.solid })),
    });
  }

  static copyHeading(h) {
    return MapData.heading({ bold: h.bold, italic: h.italic, size: h.size, align: h.align, valign: h.valign });
  }
}

// The parts that can clash, as they're compared.
Merge.PARTS = [
  { name: 'text', get: (t) => t.text, copy: (to, from) => { to.text = from.text; } },
  { name: 'note', get: (t) => t.note, copy: (to, from) => { to.note = from.note; } },
  { name: 'checkbox', get: (t) => t.check == null ? '' : t.check ? 'x' : ' ', copy: (to, from) => { to.check = from.check; } },
  { name: 'shelved', get: (t) => t.shelved ? 'shelved' : '', copy: (to, from) => { to.shelved = from.shelved; } },
  { name: 'icon', get: (t) => t.icon ?? '', copy: (to, from) => { to.icon = from.icon; } },
  { name: 'color', get: (t) => t.color ?? '', copy: (to, from) => { to.color = from.color; } },
  { name: 'size', get: (t) => CSharp.places(t.size, 3), copy: (to, from) => { to.size = from.size; } },
  { name: 'style', get: (t) => String(t.style), copy: (to, from) => { to.style = from.style; } },
  { name: 'width', get: (t) => t.width == null ? '' : CSharp.places(t.width, 1), copy: (to, from) => { to.width = from.width; } },
  { name: 'align', get: (t) => t.align + ' ' + t.valign, copy: (to, from) => { to.align = from.align; to.valign = from.valign; } },
  { name: 'link', get: (t) => t.url ?? '', copy: (to, from) => { to.url = from.url; } },
  { name: 'wire label', get: (t) => (t.wire ?? '') + ' ' + CSharp.places(t.wireSize, 3), copy: (to, from) => { to.wire = from.wire; to.wireSize = from.wireSize; } },
  { name: 'wire color', get: (t) => (t.wireColor ?? '') + ' ' + (t.wireTextColor ?? ''), copy: (to, from) => { to.wireColor = from.wireColor; to.wireTextColor = from.wireTextColor; } },
  { name: 'images', get: (t) => t.pictures.map((p) => (p.file ?? '') + ' ' + p.scale + ' ' + p.beside).join('|'),
    copy: (to, from) => { to.pictures = from.pictures.map((p) => MapData.picture({ file: p.file, scale: p.scale, beside: p.beside })); } },
  { name: 'cross-links', get: (t) => t.links.map((l) => (l.to ?? '') + ' ' + (l.label ?? '') + ' ' + l.solid + ' ' + CSharp.places(l.size, 3) + ' ' + (l.color ?? '') + ' ' + (l.textColor ?? '')).join('|'),
    copy: (to, from) => { to.links = from.links.map((l) => MapData.link({ to: l.to, label: l.label, size: l.size, color: l.color, textColor: l.textColor, solid: l.solid })); } },
];
