'use strict';

// A MAP'S VIEW, for the site's apps - the phone's side of Unity's MapView.View (the game repo's
// Assets/Scripts/Tools/Editor/MapView/MapViewPanZoom.cs): where the map is looked at from and how close, { x, y, s },
// moved by the fingers. One finger drags it; two pinch, zooming about the point between them; a mouse wheel zooms
// about the pointer, for trying it out on a computer. A press on something of the app's own - a card, a port, a
// corner - is the app's: it says so, and gets the drag or the tap instead.
//
// View.attach(element, {
//   view(), set(view)   the view now, and a new one - set redraws;
//   min, max            how far out and in it zooms;
//   press(event)        on a finger going down: null for the view's to pan, or what was pressed, an object the
//                       gesture keeps - with drag(dx, dy, first) and drop() if it moves something, else only tapped;
//                       false for neither's - a text field being written in, its caret placed by the browser. A
//                       drag a second finger interrupts is put back by its cancel(), or finished by drop() if it
//                       has none - never left moved and not kept;
//   pinch()             optional, as a second finger goes down: null for the view's zoom, or the app's own pinch -
//                       scale(k), k the fingers' distance against where they started, and done() when they lift;
//   tap(gesture)        a press that didn't move: the gesture, with what press gave;
//   done(viewOnly)      after a pan, pinch or drag - true when only the view changed;
// })
const View = {
  // A press moving less than this is a tap.
  SLOP: 8,

  attach(element, o) {
    const pointers = new Map();
    let gesture = null;
    const clamp = (s) => Math.min(o.max, Math.max(o.min, s));

    // A tap the app took is not also the browser's. The browser's own mousedown and click for a finger come after
    // pointerup, at whatever is under it by then - the sheet a tapped card just opened: its note taking the
    // keyboard, a button pressed, its words looked up by Chrome's Touch to Search, its banner over the tabs. Until
    // the next finger goes down, one landing outside the map is swallowed, and a click anywhere is called handled.
    let tapped = false;
    document.addEventListener('pointerdown', () => (tapped = false), true);
    const swallow = (e) => {
      if (!tapped)
        return;
      if (e.type === 'click') {
        tapped = false;
        e.preventDefault();
      }
      if (!element.contains(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('mousedown', swallow, true);
    document.addEventListener('click', swallow, true);

    element.addEventListener('pointerdown', (e) => {
      const pressed = pointers.size === 0 ? o.press(e) : null;
      if (pressed === false)
        return;
      element.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        if (gesture && gesture.kind === 'one' && gesture.moved && gesture.drag) {
          if (gesture.cancel)
            gesture.cancel();
          else if (gesture.drop)
            gesture.drop();
        }
        const [a, b] = [...pointers.values()];
        gesture = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), mid0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view0: { ...o.view() },
          own: o.pinch ? o.pinch() : null };
        return;
      }
      if (pointers.size > 2)
        return;
      gesture = Object.assign({ kind: 'one', x0: e.clientX, y0: e.clientY, moved: false, view0: { ...o.view() } }, pressed || {});
    });

    element.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId) || !gesture)
        return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const rect = element.getBoundingClientRect();
      if (gesture.kind === 'pinch') {
        if (pointers.size < 2)
          return;
        const [a, b] = [...pointers.values()];
        const { view0, mid0, d0 } = gesture;
        if (gesture.own) {
          gesture.own.scale(Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, d0));
          return;
        }
        const s = clamp((view0.s * Math.hypot(a.x - b.x, a.y - b.y)) / d0);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const wx = (mid0.x - rect.left - view0.x) / view0.s, wy = (mid0.y - rect.top - view0.y) / view0.s;
        o.set({ s, x: mid.x - rect.left - wx * s, y: mid.y - rect.top - wy * s });
        return;
      }
      if (gesture.kind !== 'one')
        return;
      const dx = e.clientX - gesture.x0, dy = e.clientY - gesture.y0;
      if (!gesture.moved && Math.hypot(dx, dy) < View.SLOP)
        return;
      const first = !gesture.moved;
      gesture.moved = true;
      if (gesture.drag)
        gesture.drag(dx, dy, first);
      else
        o.set({ ...o.view(), x: gesture.view0.x + dx, y: gesture.view0.y + dy });
    });

    const up = (e) => {
      if (!pointers.delete(e.pointerId) || !gesture)
        return;
      if (gesture.kind === 'pinch') {
        const own = gesture.own;
        gesture = pointers.size ? { kind: 'done' } : null;    // the finger still down doesn't pan
        if (own)
          own.done();
        else
          o.done(true);
        return;
      }
      if (gesture.kind === 'done') {
        if (!pointers.size)
          gesture = null;
        return;
      }
      const g = gesture;
      gesture = null;
      if (g.moved) {
        if (g.drop)
          g.drop();
        o.done(!g.drag);
        return;
      }
      tapped = e.pointerType !== 'mouse';    // a mouse's mousedown came before, and its click is on the map
      o.tap(g);
    };
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);

    element.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = element.getBoundingClientRect();
      const v = o.view();
      const s = clamp(v.s * Math.exp(-e.deltaY / 500));
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      o.set({ s, x: px - ((px - v.x) / v.s) * s, y: py - ((py - v.y) / v.s) * s });
    }, { passive: false });
  },
};
