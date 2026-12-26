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
  // which way it leaves its start: 1 rightward, -1 leftward (a mind map's branches on its left), or a direction such
  // as Lines.DOWN (a branch SimpleMind lays out vertically) - the same rules whichever way, "level" meaning in line
  // that way.
  RIGHT: { x: 1, y: 0 },
  LEFT: { x: -1, y: 0 },
  DOWN: { x: 0, y: 1 },
  UP: { x: 0, y: -1 },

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

  // A wire as an SVG path.
  wirePath(from, to, leaving = 1) {
    const [a, b] = Lines.bends(from, to, leaving);
    return `M${from.x},${from.y} C${a.x},${a.y} ${b.x},${b.y} ${to.x},${to.y}`;
  },

  // A STRAIGHT LINE, as a note points at a card: from one card's middle to another's, drawn under the cards so only
  // what's between them shows - as an SVG path. A mind map's cross-links use it, and a radial topic's wires to its
  // children. Unity's MapView.Lines.Straight.
  straightPath(from, to) {
    return `M${from.x},${from.y} L${to.x},${to.y}`;
  },

  // A dash pattern as SVG's stroke-dasharray.
  dashes(pattern) {
    return pattern.join(' ');
  },
};
