'use strict';

// LINES BETWEEN THINGS ON A MAP, for the site's apps: the mobile writer's wires and note pointers, and the mind map's
// branches and cross-links. The same rules as Unity's - the game repo's MapView.Lines
// (Assets/Scripts/Tools/Editor/MapView/MapViewLines.cs) - so a scene or a map looks the same on the phone as in
// Unity. A change to one is a change to the other.
const Lines = {
  // A wire's dashes, and a note pointer's - shorter and closer (Handles.DrawDottedLine's "came out long and far
  // apart" in Unity, so these are Unity's own).
  WIRE_DASH: [7, 4],
  POINTER_DASH: [4, 3],

  // HOW A WIRE BENDS (close cards' wires were S-curves cramped up on themselves). Its ends level: a straight line.
  // Going forward: an S whose bends reach half the gap between its ends, no further - a short wire is a gentle S, and
  // the nearer level, the straighter. Only a wire going back, with no room ahead, swings out in a loop. leaving is
  // which way it leaves its start: 1 rightward, -1 leftward (a mind map's wire to a child on its left), or a direction
  // { x, y } - the same rules whichever way, "level" meaning in line that way.

  bends(from, to, leaving = 1) {
    let f = typeof leaving === 'number' ? { x: leaving < 0 ? -1 : 1, y: 0 } : leaving;
    const length = Math.hypot(f.x, f.y);
    f = length > 0 ? { x: f.x / length, y: f.y / length } : { x: 1, y: 0 };
    const dx = to.x - from.x, dy = to.y - from.y;
    const across = dx * f.x + dy * f.y;
    const along = (from, by) => ({ x: from.x + f.x * by, y: from.y + f.y * by });
    if (across > 0) {
      if (Math.abs(dx * -f.y + dy * f.x) < 1.5)
        return [from, to];
      return [along(from, across * 0.5), along(to, -across * 0.5)];
    }
    const bend = Math.max(30, -across * 0.4);
    return [along(from, bend), along(to, -bend)];
  },

  // AN OMNI WIRE - SimpleMind's, measured from his map - between two boxes: a wire's S from one's middle to the
  // other's, leaving toward the side the other is on, drawn under them - so it comes out of a box wherever, at whatever
  // angle, the curve crosses its edge. A box straight below another gets a straight line down. As an SVG path. Unity's
  // MapView.Lines.Omni.
  omniPath(from, to) {
    const a = { x: from.x + from.w / 2, y: from.y + from.h / 2 }, b = { x: to.x + to.w / 2, y: to.y + to.h / 2 };
    return Math.abs(b.x - a.x) < 0.5 ? Lines.straightPath(a, b) : Lines.wirePath(a, b, b.x > a.x ? 1 : -1);
  },

  // Where the line from a box's middle toward a point crosses its edge - the point itself, if it's inside. Unity's
  // MapView.Lines.Edge.
  edge(b, toward) {
    const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const dx = toward.x - c.x, dy = toward.y - c.y;
    if (dx === 0 && dy === 0)
      return c;
    const t = Math.min(Math.abs(b.w / 2 / (dx || 1e-5)), Math.abs(b.h / 2 / (dy || 1e-5)));
    return { x: c.x + dx * Math.min(1, t), y: c.y + dy * Math.min(1, t) };
  },

  // A wire as an SVG path.
  wirePath(from, to, leaving = 1) {
    const [a, b] = Lines.bends(from, to, leaving);
    return `M${from.x},${from.y} C${a.x},${a.y} ${b.x},${b.y} ${to.x},${to.y}`;
  },

  // A STRAIGHT LINE, as a note points at a card: from one card's middle to another's, drawn under the cards so only
  // what's between them shows - as an SVG path. A mind map's cross-links use it, and an omni wire to a child straight
  // below. Unity's MapView.Lines.Straight.
  straightPath(from, to) {
    return `M${from.x},${from.y} L${to.x},${to.y}`;
  },

  // A dash pattern as SVG's stroke-dasharray.
  dashes(pattern) {
    return pattern.join(' ');
  },

  // An omni wire as points along it, for a label to follow: the two ends if it's straight, otherwise 40 points along
  // its curve, evenly in the curve's own measure, as Unity's MapView.Lines.OmniPath has them (Handles.MakeBezierPoints).
  omniPoints(from, to) {
    const a = { x: from.x + from.w / 2, y: from.y + from.h / 2 }, b = { x: to.x + to.w / 2, y: to.y + to.h / 2 };
    if (Math.abs(b.x - a.x) < 0.5)
      return [a, b];
    const [c, d] = Lines.bends(a, b, b.x > a.x ? 1 : -1);
    const points = [];
    for (let i = 0; i < 40; i++) {
      const t = i / 39, u = 1 - t;
      const w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
      points.push({ x: w0 * a.x + w1 * c.x + w2 * d.x + w3 * b.x, y: w0 * a.y + w1 * c.y + w2 * d.y + w3 * b.y });
    }
    return points;
  },

  // A LABEL ALONG A WIRE (DESIGN_NOTES, "A LABEL ON ANY WIRE"): its letters set one by one along the wire's curve, on
  // the part of it between the two boxes, the label's middle at the middle of that part. Unity's MapView.WireLabel
  // (Assets/Scripts/Tools/Editor/MapView/MapViewWireLabel.cs) - the same rules, a change to one is a change to the
  // other.
  //
  // Which way the letters stand, from the wire's ends, once for the whole label: mostly across, it reads left to right
  // along the wire, the letters' bottoms on it, above it; mostly up and down, the letters are stacked down it, each
  // upright to the wire with its left edge along it, right of it. Too long for the wire, it sandwiches it: split at the
  // space that leaves the halves nearest the same length, the first half above (or left), the second below (or right).
  // A half still too long - or a label with no space - is cut short with "…".
  //
  // points: the wire's own; from, to: the boxes { x, y, w, h }; gap: how far off the wire; measure(text): its width at
  // fontSize; lineHeight: a line's height at fontSize. Each letter as { text, x, y, w, h, angle } - its middle, its
  // size, how far it's turned (degrees, clockwise). None if nothing of it fits.
  wireLabel(points, from, to, label, fontSize, gap, measure, lineHeight) {
    const glyphs = [];
    label = (label ?? '').replace(/\n/g, ' ').trim();
    if (!label || fontSize < 4 || !points || points.length < 2)
      return glyphs;
    const visible = Lines.visible(points, from, to);
    if (visible.length < 2)
      return glyphs;
    const ex = visible[visible.length - 1].x - visible[0].x, ey = visible[visible.length - 1].y - visible[0].y;
    const upright = Math.abs(ey) > Math.abs(ex);
    // left to right across, top to bottom up and down: the way it's read
    if (upright ? ey < 0 : ex < 0)
      visible.reverse();
    const along = [0];
    for (let i = 1; i < visible.length; i++)
      along.push(along[i - 1] + Math.hypot(visible[i].x - visible[i - 1].x, visible[i].y - visible[i - 1].y));
    const total = along[along.length - 1], room = total - 2 * gap;
    if (room <= 0)
      return glyphs;

    // how far along the wire each letter takes: across, its width as set in the word (measured with the letters
    // before it, so pairs that tuck together do); stacked, a line's height each, a space half one
    const steps = (piece) => {
      const out = [];
      if (upright) {
        for (const ch of piece)
          out.push(ch === ' ' ? lineHeight / 2 : lineHeight);
        return out;
      }
      // with a letter after it, so a space at its end is counted
      const mark = measure('x');
      let before = 0;
      for (let i = 0; i < piece.length; i++) {
        const width = measure(piece.slice(0, i + 1) + 'x') - mark;
        out.push(Math.max(0, width - before));
        before = width;
      }
      return out;
    };
    const length = (piece) => steps(piece).reduce((sum, s) => sum + s, 0);
    // a piece cut short with "…" to fit, or as it is if it does; nothing, if not even "…" fits
    const cut = (piece) => {
      if (length(piece) <= room)
        return piece;
      for (let keep = piece.length - 1; keep > 0; keep--) {
        const shorter = piece.slice(0, keep).trimEnd() + '…';
        if (length(shorter) <= room)
          return shorter;
      }
      return length('…') <= room ? '…' : '';
    };
    // the point at a distance along the path, and the way the path runs there
    const at = (distance) => {
      let i = 1;
      while (i < along.length - 1 && along[i] < distance)
        i++;
      const span = along[i] - along[i - 1];
      const t = span <= 0 ? 0 : Math.min(1, Math.max(0, (distance - along[i - 1]) / span));
      const p = visible[i - 1], q = visible[i];
      const fx = q.x - p.x, fy = q.y - p.y, f = Math.hypot(fx, fy);
      return { x: p.x + fx * t, y: p.y + fy * t, fx: f > 0 ? fx / f : 1, fy: f > 0 ? fy / f : 0 };
    };
    // a piece's letters, its middle at the middle of the path: side 1 above (or right), -1 below (or left)
    const place = (piece, side) => {
      const s = steps(piece);
      let from = (total - s.reduce((sum, x) => sum + x, 0)) / 2;
      for (let i = 0; i < piece.length; i++) {
        const mid = from + s[i] / 2;
        from += s[i];
        if (piece[i] === ' ')
          continue;
        const p = at(mid);
        const w = upright ? measure(piece[i]) : s[i], h = lineHeight;
        // above the wire across, right of it up and down - the same turn from the way it runs
        const off = (gap + (upright ? w : h) / 2) * side;
        glyphs.push({
          text: piece[i], x: p.x + p.fy * off, y: p.y - p.fx * off, w, h,
          angle: Math.atan2(p.fy, p.fx) * 180 / Math.PI - (upright ? 90 : 0),
        });
      }
    };

    if (length(label) <= room)
      place(label, 1);
    else {
      // the two halves nearest the same length, split at a space
      let first = null, second = null, best = Infinity;
      for (let i = 0; i < label.length; i++) {
        if (label[i] !== ' ')
          continue;
        const a = label.slice(0, i).trimEnd(), b = label.slice(i + 1).trimStart();
        if (!a || !b)
          continue;
        const diff = Math.abs(length(a) - length(b));
        if (diff < best) {
          best = diff;
          first = a;
          second = b;
        }
      }
      if (second == null)
        place(cut(label), 1);
      else {
        const firstSide = upright ? -1 : 1;
        place(cut(first), firstSide);
        place(cut(second), -firstSide);
      }
    }
    return glyphs;
  },

  // Whether a point is on one of a label's letters, or within `margin` of one - for tapping a label.
  onLabel(glyphs, point, margin) {
    for (const g of glyphs) {
      const r = -g.angle * Math.PI / 180, dx = point.x - g.x, dy = point.y - g.y;
      const x = dx * Math.cos(r) - dy * Math.sin(r), y = dx * Math.sin(r) + dy * Math.cos(r);
      if (Math.abs(x) <= g.w / 2 + margin && Math.abs(y) <= g.h / 2 + margin)
        return true;
    }
    return false;
  },

  // How far a point is from a line through points.
  distance(points, point) {
    let best = Infinity;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const dx = b.x - a.x, dy = b.y - a.y, d = dx * dx + dy * dy;
      const t = d > 0 ? Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / d)) : 0;
      best = Math.min(best, Math.hypot(point.x - a.x - dx * t, point.y - a.y - dy * t));
    }
    return best;
  },

  // A wire's points between two boxes: from where it leaves the first to where it enters the second, no further apart
  // than 6, so where it leaves a box is found closely.
  visible(path, from, to) {
    const inside = (b, p) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h;
    const points = [];
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      if (i > 0) {
        const q = path[i - 1];
        const pieces = Math.ceil(Math.hypot(p.x - q.x, p.y - q.y) / 6);
        for (let k = 1; k < pieces; k++)
          points.push({ x: q.x + (p.x - q.x) * k / pieces, y: q.y + (p.y - q.y) * k / pieces });
      }
      points.push({ x: p.x, y: p.y });
    }
    // where the way from a point inside a box to one outside it crosses its edge
    const crossing = (a, b, box) => {
      for (let i = 0; i < 12; i++) {
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (inside(box, mid))
          a = mid;
        else
          b = mid;
      }
      return b;
    };
    const first = points.findIndex((p) => !inside(from, p));
    let last = points.length - 1;
    while (last >= 0 && inside(to, points[last]))
      last--;
    if (first < 0 || last < first)
      return [];
    const visible = [];
    if (first > 0)
      visible.push(crossing(points[first - 1], points[first], from));
    visible.push(...points.slice(first, last + 1));
    if (last < points.length - 1)
      visible.push(crossing(points[last + 1], points[last], to));
    return visible;
  },
};
