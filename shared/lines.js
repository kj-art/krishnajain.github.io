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
  // which way it leaves its start: 1 rightward, -1 leftward (a mind map's branches on its left).
  bends(from, to, leaving = 1) {
    const forward = leaving < 0 ? -1 : 1;
    const across = (to.x - from.x) * forward;
    if (across > 0) {
      if (Math.abs(to.y - from.y) < 1.5)
        return [from, to];
      return [{ x: from.x + forward * across * 0.5, y: from.y }, { x: to.x - forward * across * 0.5, y: to.y }];
    }
    const bend = Math.max(30, -across * 0.4);
    return [{ x: from.x + forward * bend, y: from.y }, { x: to.x - forward * bend, y: to.y }];
  },

  // A wire as an SVG path.
  wirePath(from, to, leaving = 1) {
    const [a, b] = Lines.bends(from, to, leaving);
    return `M${from.x},${from.y} C${a.x},${a.y} ${b.x},${b.y} ${to.x},${to.y}`;
  },

  // A dash pattern as SVG's stroke-dasharray.
  dashes(pattern) {
    return pattern.join(' ');
  },
};
