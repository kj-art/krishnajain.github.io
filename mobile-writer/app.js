'use strict';

// THE MOBILE WRITER (the game repo's Notes/Guides/MOBILE_WRITER.md): scenes written on the phone - line cards,
// speakers, branches, and placeholders for whatever's written properly in Unity - sent to the sync repo's inbox/,
// where Unity finds them. What the phone starts from (who can speak, the sequences) is export/story.json, which
// Unity keeps current itself; a scene already in Unity is export/scenes/<id>.json, and goes back with the version it
// was opened from ("based"), for Unity to merge. Everything here is kept on this phone (localStorage) until it's sent.

const $ = (selector) => document.querySelector(selector);

const store = {
  get(key, fallback) {
    try {
      const value = localStorage.getItem('mw.' + key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    localStorage.setItem('mw.' + key, JSON.stringify(value));
  },
};

let settings = store.get('settings', { owner: '', repo: '', branch: 'main', token: '' });
let story = store.get('story', null);       // export/story.json, as last fetched
let scenes = store.get('scenes', {});       // this phone's scenes, by id
let states = store.get('states', {});       // a scene's id -> 'sent' (in inbox/) or 'in' (brought into Unity)
// Quests and sequences made on this phone, until Unity has them: { quests: [{ id, name }], sequences: [{ id, name, quest }] }.
// Each gets its id here, as cards do, so several scenes can go in a new sequence before Unity has seen any.
let made = store.get('made', { quests: [], sequences: [] });

const DEFAULT_SIZES = { width: 175, lineHeight: 150, optionHeight: 175, placeholderHeight: 75, noteHeight: 100, hubSize: 50, frameWidth: 100, frameHeight: 50, grid: 25 };
const sizes = () => Object.assign({}, DEFAULT_SIZES, story && story.sizes);

// An id as Unity makes them: 32 hex digits.
function newId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function saveScenes() {
  store.set('scenes', scenes);
}

let toastTimer = 0;
function toast(text) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 4000);
}

// ---- GitHub ---------------------------------------------------------------------------------------

const branch = () => settings.branch || 'main';

// The sync repo's contents API: a file or folder (null if there isn't one), or a write.
async function gh(path, options = {}) {
  if (!settings.token || !settings.owner || !settings.repo)
    throw new Error('Set the repo and token in Settings first.');
  const url = `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;   // a scene id has a # in it
  const response = await fetch(options.method ? url : `${url}?ref=${encodeURIComponent(branch())}`, {
    method: options.method || 'GET',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${settings.token}`,
      Accept: options.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (response.status === 404)
    return null;
  if (!response.ok) {
    let message = String(response.status);
    try {
      message = (await response.json()).message || message;
    } catch {}
    throw new Error(`GitHub said: ${message}`);
  }
  return options.raw ? response.text() : response.json();
}

function base64(text) {
  let binary = '';
  for (const byte of new TextEncoder().encode(text))
    binary += String.fromCharCode(byte);
  return btoa(binary);
}

// The latest from Unity, and which of this phone's scenes it has brought in.
async function refresh() {
  homeStatus('Getting the latest from Unity...');
  try {
    const text = await gh('export/story.json', { raw: true });
    if (text == null)
      throw new Error("Unity hasn't exported yet - turn syncing on in its Mobile Writer window.");
    story = JSON.parse(text);
    store.set('story', story);
    const [inbox, imported] = await Promise.all([gh('inbox'), gh('imported')]);
    states = {};
    for (const file of imported || [])
      states[file.name.replace(/\.json$/, '')] = 'in';
    for (const file of inbox || [])
      states[file.name.replace(/\.json$/, '')] = 'sent';    // sent again since
    store.set('states', states);
    tidyMade();
    homeStatus(`Up to date with Unity's save of ${when(story.exported)}.`);
  } catch (e) {
    homeStatus(navigator.onLine === false || e instanceof TypeError
      ? `Offline - working from Unity's save of ${story ? when(story.exported) : 'nothing yet'}. Refresh when you're back online.`
      : e.message);
  }
  renderHome();
}

function when(iso) {
  const date = new Date(iso);
  return isNaN(date) ? 'unknown' : date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

// ---- The story, from Unity -------------------------------------------------------------------------

// Unity's quests and sequences, with this phone's new ones among them.
function quests() {
  const list = (story?.quests || []).map((q) => ({ id: q.id, name: q.name, sequences: (q.sequences || []).map((s) => ({ ...s })) }));
  for (const q of made.quests)
    if (!list.some((x) => x.id === q.id))
      list.push({ id: q.id, name: q.name, sequences: [], made: true });
  for (const s of made.sequences) {
    const quest = list.find((q) => q.id === s.quest);
    if (quest && !quest.sequences.some((x) => x.id === s.id))
      quest.sequences.push({ id: s.id, name: s.name, scenes: [], made: true });
  }
  return list;
}

function sequences() {
  return quests().flatMap((quest) => quest.sequences.map((sequence) => ({ quest, sequence })));
}

// A new quest or sequence stays only while a scene not yet in Unity goes in it, and until Unity has it.
function tidyMade() {
  const inUnity = new Set((story?.quests || []).flatMap((q) => [q.id, ...(q.sequences || []).map((s) => s.id)]));
  const used = new Set(Object.values(scenes).filter((s) => states[s.id] !== 'in').map((s) => s.sequence));
  made.sequences = made.sequences.filter((s) => !inUnity.has(s.id) && used.has(s.id));
  made.quests = made.quests.filter((q) => !inUnity.has(q.id) && made.sequences.some((s) => s.quest === q.id));
  store.set('made', made);
}

function sequenceName(id) {
  const found = sequences().find((s) => s.sequence.id === id);
  return found ? `${found.quest.name} / ${found.sequence.name}` : 'no sequence chosen';
}

function speakers() {
  const list = [{ id: '', name: 'No speaker', color: '#9a9a9a' }];
  for (const c of story?.characters || []) {
    list.push({ id: c.id, name: c.name, color: c.color });
    if (c.player)
      list.push({ id: 'self', name: story.selfName || 'Self', color: story.selfColor || c.color });
  }
  return list;
}

// The story's note types, as the Note Types window has them - the editor's own two until Unity has said.
function noteTypes() {
  return story?.noteTypes?.length ? story.noteTypes : [
    { id: 'note', name: 'Note', inScreenplay: true, fill: '#6b6333', line: '#d9c766' },
    { id: 'internal', name: 'Internal', inScreenplay: false, fill: '#3d4d6b', line: '#7a9ad9' },
  ];
}

// A note's type - the first, for one naming none or one since removed, as in the editor.
function noteType(card) {
  const types = noteTypes();
  return types.find((t) => t.id === card.noteType) || types[0];
}

// A new note's type: the last one picked here; to start with, Internal - notes to self, never in the screenplay.
function defaultNoteType() {
  const types = noteTypes(), last = localStorage.getItem('mw.lastNoteType');
  return (types.find((t) => t.id === last) || types.find((t) => t.id === 'internal') || types.find((t) => !t.inScreenplay) || types[0]).id;
}

function speaker(id) {
  return speakers().find((s) => s.id === id) || { id, name: 'Unknown speaker', color: '#9a9a9a' };
}

// ---- Home ------------------------------------------------------------------------------------------

function homeStatus(text) {
  $('#home-status').textContent = text;
}

function show(view) {
  $('#home').hidden = view !== 'home';
  $('#editor').hidden = view !== 'editor';
}

function renderHome() {
  const list = $('#scene-list');
  list.textContent = '';
  const all = Object.values(scenes).sort((a, b) => (b.saved || '').localeCompare(a.saved || ''));
  if (all.length === 0) {
    const li = document.createElement('li');
    li.className = 'hint';
    li.textContent = 'No scenes on this phone yet.';
    list.appendChild(li);
  }
  for (const scene of all) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = scene.name || '(no name)';
    const small = document.createElement('small');
    small.textContent = sequenceName(scene.sequence) + (scene.based || scene.sentAs ? ' - in Unity' : '');
    name.appendChild(small);
    const state = document.createElement('span');
    const s = states[scene.id];
    state.className = 'state ' + (s || '');
    state.textContent = s === 'in' ? 'In Unity' : s === 'sent' ? 'Sent' : 'Draft';
    const remove = document.createElement('button');
    remove.textContent = '×';
    remove.title = 'Delete from this phone';
    remove.addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm(`Delete "${scene.name}" from this phone?` + (s === 'sent' ? ' (What was sent stays in Unity\'s inbox.)' : ''))) {
        delete scenes[scene.id];
        saveScenes();
        tidyMade();
        renderHome();
      }
    });
    li.append(name, state, remove);
    li.addEventListener('click', () => (scene.based || scene.sentAs ? openExisting(scene.id) : openScene(scene.id)));
    list.appendChild(li);
  }
}

// ---- Dialogs ---------------------------------------------------------------------------------------

function ask(dialog) {
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
    dialog.returnValue = '';
    dialog.showModal();
  });
}

async function openSettings() {
  const dialog = $('#settings');
  const form = dialog.querySelector('form');
  for (const key of ['owner', 'repo', 'branch', 'token'])
    form.elements[key].value = settings[key] || '';
  if ((await ask(dialog)) !== 'save')
    return;
  for (const key of ['owner', 'repo', 'branch', 'token'])
    settings[key] = form.elements[key].value.trim();
  store.set('settings', settings);
  refresh();
}

// A new scene's place and name, or an open one's: a quest, then that quest's sequences, then that sequence's scenes -
// each with a new one at the end (his: "I'm looking through a specific quest first, then the sequence dropdown is
// updated with that quest's sequences, etc"). The scenes there are listed but can't be picked, until a scene in
// Unity can be changed from the phone.
async function sceneDialog(scene) {
  const dialog = $('#scene-dialog');
  const form = dialog.querySelector('form');
  const { quest: questList, sequence: sequenceList, scene: sceneList, questName, sequenceName, name } = form.elements;
  $('#scene-dialog-title').textContent = scene ? 'Scene' : 'Open or start a scene';
  const option = (select, value, text, disabled) => {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = text;
    o.disabled = !!disabled;
    select.appendChild(o);
  };
  const all = quests();

  const fillSequences = (pick) => {
    sequenceList.textContent = '';
    const quest = all.find((q) => q.id === questList.value);
    for (const sequence of quest?.sequences || [])
      option(sequenceList, sequence.id, sequence.name + (sequence.made ? ' (new)' : ''));
    option(sequenceList, 'new', 'New sequence');
    sequenceList.value = quest?.sequences.some((s) => s.id === pick) ? pick : quest?.sequences[0]?.id || 'new';
    fillScenes();
  };
  const fillScenes = () => {
    sceneList.textContent = '';
    const sequence = all.find((q) => q.id === questList.value)?.sequences.find((s) => s.id === sequenceList.value);
    // the scenes in it - Unity's, and this phone's not in Unity yet
    const unity = sequence?.scenes || [];
    // picking one opens it - unless this is an open scene's own dialog, which can't become another
    for (const s of unity)
      option(sceneList, s.id, s.name, !!scene);
    for (const s of Object.values(scenes))
      if (sequence && s.sequence === sequence.id && s !== scene && !unity.some((u) => u.id === s.id))
        option(sceneList, s.id, s.name + ' (on this phone)', !!scene);
    option(sceneList, 'new', scene ? 'This scene' : 'New scene');
    sceneList.value = 'new';
    shown();
  };
  const shown = () => {
    const opening = sceneList.value !== 'new';
    $('#scene-name-row').hidden = $('#description-row').hidden = opening;
    name.required = !opening;
    $('#scene-dialog-ok').textContent = opening ? 'Open' : 'OK';
    const newQuest = questList.value === 'new', newSequence = sequenceList.value === 'new';
    $('#new-quest-row').hidden = !newQuest;
    $('#new-sequence-row').hidden = !newSequence;
    questName.required = newQuest;
    sequenceName.required = newSequence;
    const taken = [...sceneList.options].some((o) => o.disabled && o.textContent.replace(/ \(on this phone\)$/, '').toLowerCase() === name.value.trim().toLowerCase());
    $('#scenes-there').textContent = taken ? 'There\'s already a scene with that name in this sequence.' : '';
  };

  questList.textContent = '';
  for (const quest of all)
    option(questList, quest.id, quest.name + (quest.made ? ' (new)' : ''));
  option(questList, 'new', 'New quest');
  questName.value = sequenceName.value = '';
  name.value = scene?.name || '';
  form.elements.description.value = scene?.description || '';
  // start where this scene is, or where the last one went
  const last = localStorage.getItem('mw.lastSequence');
  const start = sequences().find((s) => s.sequence.id === scene?.sequence) || sequences().find((s) => s.sequence.id === last) || sequences()[0];
  questList.value = start ? start.quest.id : 'new';
  fillSequences(start?.sequence.id);
  questList.onchange = () => fillSequences(null);
  sequenceList.onchange = fillScenes;
  sceneList.onchange = shown;
  name.oninput = shown;
  // a scene that's in Unity stays where it is
  const fixed = !!(scene && (scene.based || scene.sentAs));
  questList.disabled = sequenceList.disabled = sceneList.disabled = fixed;
  if (!story)
    $('#scenes-there').textContent = 'Refresh first, to see the quests and sequences in Unity.';

  if ((await ask(dialog)) !== 'ok')
    return null;
  if (sceneList.value !== 'new')
    return { open: sceneList.value };
  let quest = questList.value, sequence = sequenceList.value;
  if (quest === 'new') {
    quest = newId();
    made.quests.push({ id: quest, name: questName.value.trim() });
  }
  if (sequence === 'new') {
    sequence = newId();
    made.sequences.push({ id: sequence, name: sequenceName.value.trim(), quest });
  }
  store.set('made', made);
  localStorage.setItem('mw.lastSequence', sequence);
  return { name: name.value.trim(), sequence, description: form.elements.description.value };
}

async function newScene() {
  const answer = await sceneDialog(null);
  if (!answer)
    return;
  if (answer.open)
    return openExisting(answer.open);
  const scene = {
    format: 1, id: newId(), ...answer, saved: new Date().toISOString(), cards: [], wires: [],
    startMoved: false, startX: 0, startY: 0, outputs: 1, ends: [], view: { x: 180, y: 40, s: 1 },
  };
  scenes[scene.id] = scene;
  saveScenes();
  openScene(scene.id);
}

// ---- The open scene --------------------------------------------------------------------------------

let scene = null;
let chosen = null;          // { card: id } or { wire: index }
let wiringFrom = null;      // { from: id ('' for Start), port }
let pointingFrom = null;    // a note's id, while taps choose the cards it points at
let options = new Set();    // the lines that are a choice's options
let undoStack = [];

// A SCENE THAT'S IN UNITY, OPENED (export/scenes/<id>.json): this phone's copy, if it has changes not yet sent;
// otherwise Unity's latest. The scene as it came is kept beside it (`based`), so Unity can tell the phone's changes
// from its own when it comes back.
async function openExisting(id) {
  const mine = scenes[id];
  const edited = mine && mine.saved > (mine.sentAt || mine.fetchedAt || '');
  if (mine && (edited || states[id] === 'sent'))
    return openScene(id);
  homeStatus('Opening...');
  try {
    const text = await gh(`export/scenes/${id}.json`, { raw: true });
    if (text == null)
      throw new Error('Unity hasn\'t exported that scene yet - save in Unity, or Export now in its Mobile Writer window.');
    const from = JSON.parse(text);
    const based = JSON.parse(text);
    delete based.format; delete based.id; delete based.sequence; delete based.saved;
    scenes[id] = {
      format: 1, id, name: from.name, description: from.description || '', sequence: from.sequence, saved: from.saved || new Date().toISOString(),
      cards: from.cards || [], wires: from.wires || [], startMoved: !!from.startMoved, startX: from.startX || 0, startY: from.startY || 0,
      outputs: from.outputs || 1, ends: from.ends || [], based, view: mine?.view, fetchedAt: from.saved || '',
    };
    delete states[id];
    store.set('states', states);
    saveScenes();
    homeStatus('');
    openScene(id);
  } catch (e) {
    homeStatus(navigator.onLine === false || e instanceof TypeError ? 'Opening a scene from Unity needs a connection.' : e.message);
  }
}

function openScene(id) {
  scene = scenes[id];
  // the first app's one End
  if (!scene.ends) {
    scene.ends = scene.endMoved ? [{ port: 0, x: scene.endX, y: scene.endY }] : [];
    scene.outputs = 1;
  }
  scene.outputs ||= 1;
  scene.view ||= { x: 180, y: 40, s: 1 };
  chosen = null;
  wiringFrom = pointingFrom = null;
  undoStack = [];
  show('editor');
  render();
}

function closeScene() {
  scene = null;
  show('home');
  renderHome();
}

// A change to the scene - or, for a pan or zoom, only to where it's looked at from.
let saveTimer = 0;
function changed(viewOnly) {
  if (!viewOnly)
    scene.saved = new Date().toISOString();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveScenes, 300);
}

function snapshot() {
  undoStack.push(JSON.stringify({ cards: scene.cards, wires: scene.wires, ends: scene.ends, f: [scene.startMoved, scene.startX, scene.startY] }));
  if (undoStack.length > 100)
    undoStack.shift();
}

function undo() {
  const last = undoStack.pop();
  if (!last)
    return toast('Nothing to undo.');
  const was = JSON.parse(last);
  scene.cards = was.cards;
  scene.wires = was.wires;
  scene.ends = was.ends;
  [scene.startMoved, scene.startX, scene.startY] = was.f;
  chosen = null;
  changed();
  render();
}

// ---- Cards: where they are, how big, their ports ---------------------------------------------------

// The frame's Start and its Ends - one per way out of the scene - as cards: where they were put, or where the
// dialogue editor would put them (FrameIn, FrameOut).
function frame(which, port = 0) {
  const z = sizes();
  const cards = scene.cards;
  const top = cards.length ? Math.min(...cards.map((c) => c.y)) : 0;
  if (which === 'start')
    return {
      id: '@start', kind: 'start',
      x: scene.startMoved ? scene.startX : (cards.length ? Math.min(...cards.map((c) => c.x)) : 0) - z.frameWidth - 2 * z.grid,
      y: scene.startMoved ? scene.startY : top,
    };
  const moved = (scene.ends || []).find((e) => e.port === port);
  return {
    id: '@end' + port, kind: 'end', port,
    x: moved ? moved.x : (cards.length ? Math.max(...cards.map((c) => c.x + size(c).w)) : 0) + 2 * z.grid,
    y: moved ? moved.y : top + port * (z.frameHeight + z.grid),
  };
}

const endPorts = () => [...Array(scene.outputs || 1).keys()];

function item(id) {
  if (id === '@start' || id === '')
    return frame('start');
  if (id.startsWith('@end'))
    return frame('end', Number(id.slice(4)) || 0);
  return scene.cards.find((c) => c.id === id);
}

function size(card) {
  const z = sizes();
  if (card.locked && card.w && card.h)
    return { w: card.w, h: card.h };    // written in Unity: its size there
  switch (card.kind) {
    case 'line': return { w: z.width, h: options.has(card.id) ? z.optionHeight : z.lineHeight };
    case 'condition': case 'beat': return { w: z.width, h: z.placeholderHeight };
    case 'note': return { w: card.width || z.width, h: card.height || z.noteHeight };
    case 'hub': return { w: z.hubSize, h: z.hubSize };
    default: return { w: z.frameWidth, h: z.frameHeight };
  }
}

const portCount = (card) => card.kind === 'start' ? 1 : card.kind === 'end' || card.kind === 'note' ? 0
  : 'outputs' in card ? card.outputs : card.kind === 'condition' ? 2 : 1;
const hasPin = (card) => card.kind !== 'note' && card.kind !== 'start';

function portAt(card, port) {
  const { w, h } = size(card);
  return { x: card.x + w, y: card.y + (h * (port + 1)) / (portCount(card) + 1) };
}

function pinAt(card) {
  return { x: card.x, y: card.y + size(card).h / 2 };
}

// A condition's and a switch's ways out, as in the dialogue editor (CardColors.Port): the last red, the others
// green, blue, violet, teal, pink in turn.
const KINDS = {
  line: 'Line', condition: 'Condition', beat: 'Beat', note: 'Note', hub: 'Hub',
  instruction: 'Instruction', switch: 'Switch', jump: 'Jump', container: 'Container',
};

const PORT_CYCLE = ['var(--true)', '#73a6ff', '#b885ff', '#4dd1c7', '#ff80c7'];
function portColor(card, port) {
  if (card.kind !== 'condition' && card.kind !== 'switch')
    return null;
  return port >= portCount(card) - 1 ? 'var(--false)' : PORT_CYCLE[port % PORT_CYCLE.length];
}

// The lines that are a choice's options - as the dialogue editor works it out: every line a hub's way out leads
// to, or a way out with more than one wire, looking through conditions.
function optionsIn() {
  const kinds = Object.fromEntries(scene.cards.map((c) => [c.id, c.kind]));
  const wires = scene.wires.filter((w) => w.from && w.to);
  const offered = (to, looked) => {
    if (!(to in kinds) || looked.has(to))
      return [];
    looked.add(to);
    if (kinds[to] === 'line')
      return [to];
    return kinds[to] === 'condition' ? wires.filter((w) => w.from === to).flatMap((w) => offered(w.to, looked)) : [];
  };
  const ports = new Map();
  for (const wire of wires) {
    const key = wire.from + '|' + wire.port;
    if (!ports.has(key))
      ports.set(key, []);
    ports.get(key).push(wire);
  }
  const found = new Set();
  for (const port of ports.values())
    if (kinds[port[0].from] === 'hub' || port.length > 1)
      for (const wire of port)
        offered(wire.to, new Set()).forEach((id) => found.add(id));
  return found;
}

// ---- Drawing ---------------------------------------------------------------------------------------

function render() {
  $('#scene-title').textContent = scene.name || '(no name)';
  renderMap();
  renderSheet();
}

function renderMap() {
  options = optionsIn();
  const holder = $('#cards');
  holder.textContent = '';
  for (const card of scene.cards)
    holder.appendChild(cardElement(card));
  holder.appendChild(cardElement(frame('start')));
  for (const port of endPorts())
    holder.appendChild(cardElement(frame('end', port)));
  renderWires();
  applyView();
  const banner = $('#wiring');
  banner.hidden = !wiringFrom && !pointingFrom;
  banner.textContent = pointingFrom ? 'Tap the cards this note is about - tap one again to stop pointing at it. Tap empty space when done.'
    : 'Tap a card or End to wire to. Tap empty space to stop.';
}

function cardElement(card) {
  const { w, h } = size(card);
  const el = document.createElement('div');
  el.className = `card ${card.kind}`;
  el.dataset.id = card.id;
  Object.assign(el.style, { left: card.x + 'px', top: card.y + 'px', width: w + 'px', height: h + 'px' });
  if (chosen?.card === card.id)
    el.classList.add('chosen');
  if (card.kind === 'start' || card.kind === 'end') {
    el.classList.add('frame');
    el.textContent = card.kind === 'start' ? 'Start' : (scene.outputs || 1) > 1 ? `End ${card.port + 1}` : 'End';
  } else if (card.locked) {
    // written in Unity: what it is and what it says, to wire around but not change
    el.classList.add('locked');
    const head = document.createElement('div');
    head.className = 'head';
    head.textContent = KINDS[card.kind] + (card.name ? ` - ${card.name}` : '');
    const body = document.createElement('div');
    body.className = 'body';
    body.textContent = card.summary || '';
    body.style.height = (h - 26) + 'px';
    el.append(head, body);
  } else if (card.kind !== 'hub') {
    const head = document.createElement('div');
    head.className = 'head';
    const body = document.createElement('div');
    body.className = 'body';
    body.textContent = card.text || '';
    if (!card.text) {
      body.textContent = card.kind === 'line' ? 'Empty line' : 'Say what should happen';
      body.classList.add('empty-text');
    }
    if (card.kind === 'line') {
      const who = speaker(card.speaker);
      head.textContent = (card.speaker || !card.summary ? who.name : card.summary)
        + (card.beats ? '  \u266a' : '') + (card.colors ? '  \u25cf' : '');    // a note for its beats, a dot for colored words
      head.style.color = who.color;
      el.style.borderColor = who.color;
    } else if (card.kind === 'note') {
      const type = noteType(card);
      head.textContent = type.name;
      head.style.background = type.fill;
      el.style.background = type.fill;
      el.style.borderColor = type.line;
      if (!card.text)
        body.textContent = 'Empty note';
      const grip = document.createElement('div');
      grip.className = 'resize';
      el.appendChild(grip);
      if (pointingFrom === card.id)
        el.classList.add('pointing');
    } else {
      head.textContent = { condition: 'Condition', beat: 'Beat' }[card.kind];
      el.classList.add('todo');
    }
    if (pointingFrom && item(pointingFrom)?.pointsAt?.includes(card.id))
      el.classList.add('target');
    body.style.height = (h - 22 - (options.has(card.id) ? 24 : 0) - 4) + 'px';
    el.append(head, body);
    if (card.kind === 'line' && options.has(card.id)) {
      const choice = document.createElement('div');
      choice.className = 'choice';
      choice.textContent = card.choice ? `[${card.choice}]` : '[choice text]';
      el.appendChild(choice);
    }
  }
  for (let port = 0; port < portCount(card); port++) {
    const dot = document.createElement('div');
    dot.className = 'port';
    dot.dataset.port = port;
    dot.style.left = w + 'px';
    dot.style.top = (h * (port + 1)) / (portCount(card) + 1) + 'px';
    const color = portColor(card, port);
    if (color)
      dot.style.setProperty('--c', color);
    if (wiringFrom && (wiringFrom.from || '@start') === card.id && wiringFrom.port === port)
      dot.classList.add('from');
    el.appendChild(dot);
  }
  if (hasPin(card)) {
    const pin = document.createElement('div');
    pin.className = 'pin';
    pin.style.left = '0px';
    pin.style.top = h / 2 + 'px';
    el.appendChild(pin);
  }
  return el;
}

function renderWires() {
  const svg = $('#wires');
  svg.textContent = '';
  const NS = 'http://www.w3.org/2000/svg';
  // a note's dotted lines, to the cards it points at, in its type's color
  for (const note of scene.cards.filter((c) => c.kind === 'note'))
    for (const id of note.pointsAt || []) {
      const target = id.startsWith('@') ? null : item(id);
      if (!target)
        continue;
      const a = size(note), b = size(target);
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', note.x + a.w / 2);
      line.setAttribute('y1', note.y + a.h / 2);
      line.setAttribute('x2', target.x + b.w / 2);
      line.setAttribute('y2', target.y + b.h / 2);
      line.classList.add('pointer');
      line.style.stroke = noteType(note).line;
      line.style.strokeDasharray = Lines.dashes(Lines.POINTER_DASH);    // Unity's own (shared/lines.js)
      svg.appendChild(line);
    }
  scene.wires.forEach((wire, index) => {
    const source = item(wire.from), target = wire.to ? item(wire.to) : frame('end', wire.toPort || 0);
    if (!source || !target)
      return;
    const a = portAt(source, wire.port), b = pinAt(target);
    const d = Lines.wirePath(a, b);    // bent as Unity bends them (shared/lines.js)
    const line = document.createElementNS(NS, 'path');
    line.setAttribute('d', d);
    line.style.stroke = portColor(source, wire.port) || 'var(--wire)';
    if (chosen?.wire === index)
      line.classList.add('chosen');
    const hit = document.createElementNS(NS, 'path');
    hit.setAttribute('d', d);
    hit.classList.add('hit');
    hit.dataset.wire = index;
    svg.append(line, hit);
  });
}

// ---- The sheet: what's chosen, to write in -------------------------------------------------------

function renderSheet() {
  const sheet = $('#sheet');
  sheet.textContent = '';
  const card = chosen?.card ? item(chosen.card) : null;
  if (!card && chosen?.wire == null) {
    sheet.hidden = true;
    return;
  }
  sheet.hidden = false;
  const buttons = document.createElement('div');
  buttons.className = 'row';
  const button = (label, action, className) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (className)
      b.className = className;
    b.addEventListener('click', action);
    buttons.appendChild(b);
  };

  if (chosen.wire != null) {
    button('Delete wire', () => {
      snapshot();
      scene.wires.splice(chosen.wire, 1);
      chosen = null;
      changed();
      render();
    }, 'danger');
    sheet.appendChild(buttons);
    return;
  }

  if (card.locked) {
    const what = document.createElement('p');
    what.className = 'hint';
    what.textContent = `${KINDS[card.kind]}, written in Unity - change it there. Here it can be moved and wired.`;
    const says = document.createElement('p');
    says.textContent = card.summary || '';
    says.style.whiteSpace = 'pre-wrap';
    sheet.append(what, says);
    for (let port = 0; port < portCount(card); port++)
      button(portCount(card) === 1 ? 'Wire from here' : `Wire way out ${port + 1}`, () => startWiring(card.id, port));
    sheet.appendChild(buttons);
    return;
  }

  if (card.kind === 'line') {
    const label = document.createElement('label');
    label.textContent = 'Speaker';
    const select = document.createElement('select');
    for (const s of speakers()) {
      const option = document.createElement('option');
      option.value = s.id;
      option.textContent = s.name;
      option.style.color = s.color;
      select.appendChild(option);
    }
    if (!speakers().some((s) => s.id === card.speaker)) {
      const option = document.createElement('option');
      option.value = card.speaker;
      option.textContent = card.summary || (card.speaker ? 'Unknown speaker' : 'No speaker');    // summary: an articy name
      select.appendChild(option);
    }
    select.value = card.speaker || '';
    select.addEventListener('change', () => {
      snapshot();
      card.speaker = select.value;
      changed();
      renderMap();
    });
    label.appendChild(select);
    sheet.appendChild(label);
  }

  if (card.kind !== 'hub' && card.kind !== 'start' && card.kind !== 'end') {
    const prompt = {
      line: 'Line',
      condition: 'What it checks, in words - written properly in Unity',
      beat: 'What happens, in words - written properly in Unity',
      note: 'Note',
    }[card.kind];
    if (card.kind === 'note') {
      const label = document.createElement('label');
      label.textContent = 'Type';
      const select = document.createElement('select');
      for (const type of noteTypes()) {
        const option = document.createElement('option');
        option.value = type.id;
        option.textContent = type.name + (type.inScreenplay ? ' - in the screenplay' : '');
        select.appendChild(option);
      }
      select.value = noteType(card).id;
      select.addEventListener('change', () => {
        snapshot();
        card.noteType = select.value;
        localStorage.setItem('mw.lastNoteType', select.value);
        changed();
        renderMap();
      });
      label.appendChild(select);
      sheet.appendChild(label);
    }
    sheet.appendChild(textField(prompt, card, 'text', true));
    if (card.kind === 'line' && options.has(card.id))
      sheet.appendChild(textField('Choice text - what the player picks', card, 'choice', false));
  }

  if (card.kind === 'note')
    button(pointingFrom === card.id ? 'Done pointing' : 'Point at cards', () => {
      pointingFrom = pointingFrom === card.id ? null : card.id;
      wiringFrom = null;
      render();
    });
  if (card.kind === 'condition' && portCount(card) === 2) {
    button('Wire true', () => startWiring(card.id, 0));
    button('Wire false', () => startWiring(card.id, 1));
  } else if (portCount(card) > 1)
    for (let port = 0; port < portCount(card); port++)
      button(`Wire way out ${port + 1}`, () => startWiring(card.id, port));
  else if (portCount(card) > 0)
    button('Wire from here', () => startWiring(card.id === '@start' ? '' : card.id, 0));
  if (card.kind !== 'start' && card.kind !== 'end')
    button('Delete', () => {
      snapshot();
      scene.cards = scene.cards.filter((c) => c !== card);
      scene.wires = scene.wires.filter((w) => w.from !== card.id && w.to !== card.id);
      for (const note of scene.cards.filter((c) => c.pointsAt))
        note.pointsAt = note.pointsAt.filter((id) => id !== card.id);
      if (pointingFrom === card.id)
        pointingFrom = null;
      chosen = null;
      changed();
      render();
    }, 'danger');
  if (buttons.childElementCount)
    sheet.appendChild(buttons);
  sheet.hidden = !sheet.childElementCount;
}

// A text box writing straight into the card - one undo step for each time it's gone into.
function textField(prompt, card, key, multiline) {
  const label = document.createElement('label');
  label.textContent = prompt;
  const field = document.createElement(multiline ? 'textarea' : 'input');
  if (multiline)
    field.rows = 4;
  field.value = card[key] || '';
  let typed = false;
  field.addEventListener('focus', () => (typed = false));
  field.addEventListener('input', () => {
    if (!typed)
      snapshot();
    typed = true;
    card[key] = field.value;
    changed();
    renderMap();
  });
  label.appendChild(field);
  return label;
}

function focusText() {
  $('#sheet textarea')?.focus();
}

// ---- Adding and wiring -----------------------------------------------------------------------------

// A new card: after the chosen one, wired from its first free way out - or, with none chosen, after Start if
// nothing leaves it yet - so a conversation is written by tapping + Line and typing. Otherwise mid-screen.
function add(kind) {
  snapshot();
  const z = sizes();
  const card = { id: newId(), kind, x: 0, y: 0, speaker: '', text: '', choice: '' };
  let from = null;
  const source = chosen?.card ? item(chosen.card) : null;
  if (kind !== 'note') {
    if (source && portCount(source) > 0)
      from = { id: source.kind === 'start' ? '' : source.id, port: freePort(source) };
    else if (!source && !scene.wires.some((w) => w.from === ''))
      from = { id: '', port: 0 };
  }
  if (kind === 'note') {
    card.noteType = defaultNoteType();
    card.pointsAt = [];
  }
  if (kind === 'note' && source && !source.id.startsWith('@')) {
    // a note about the chosen card: above it, pointing at it
    card.pointsAt.push(source.id);
    card.x = source.x;
    card.y = source.y - z.noteHeight - z.grid;
  } else if (from) {
    const behind = item(from.id);
    card.x = behind.x + size(behind).w + 2 * z.grid;
    card.y = behind.y + (from.port > 0 ? size(behind).h : 0);
  } else {
    const rect = $('#map').getBoundingClientRect();
    card.x = (rect.width / 2 - scene.view.x) / scene.view.s - z.width / 2;
    card.y = (rect.height / 3 - scene.view.y) / scene.view.s;
  }
  card.x = Math.round(card.x / z.grid) * z.grid;
  card.y = Math.round(card.y / z.grid) * z.grid;
  if (kind === 'line')
    card.speaker = guessSpeaker(from);
  scene.cards.push(card);
  while (overlapping(card))
    card.y += card.pointsAt?.length ? -z.grid : z.grid;    // a note above its card makes room upward
  if (from)
    scene.wires.push({ from: from.id, port: from.port, to: card.id });
  chosen = { card: card.id };
  wiringFrom = pointingFrom = null;
  changed();
  render();
  bringIntoView(card);
  focusText();
}

function freePort(card) {
  for (let port = 0; port < portCount(card); port++)
    if (!scene.wires.some((w) => (w.from || '@start') === card.id && w.port === port))
      return port;
  return 0;
}

function overlapping(card) {
  const a = size(card);
  return scene.cards.some((other) => {
    if (other === card)
      return false;
    const b = size(other);
    return card.x < other.x + b.w && other.x < card.x + a.w && card.y < other.y + b.h && other.y < card.y + a.h;
  });
}

// Conversations go back and forth: a new line's speaker is the one before the line it follows, if that's
// someone else. Otherwise none - chosen from the list.
function guessSpeaker(from) {
  if (!from || !from.id)
    return '';
  const last = item(from.id);
  if (last?.kind !== 'line')
    return '';
  const before = scene.wires.filter((w) => w.to === last.id).map((w) => item(w.from)).find((c) => c?.kind === 'line');
  return before && before.speaker !== last.speaker ? before.speaker : '';
}

function startWiring(from, port) {
  wiringFrom = { from, port };
  renderMap();
}

function wireTo(id) {
  const to = id.startsWith('@end') ? '' : id, toPort = to ? 0 : Number(id.slice(4)) || 0;
  const target = item(id);
  const { from, port } = wiringFrom;
  wiringFrom = null;
  if (!target || !hasPin(target) || (to && to === from)) {
    renderMap();
    return;
  }
  if (!scene.wires.some((w) => w.from === from && w.port === port && w.to === to && (to || (w.toPort || 0) === toPort))) {
    snapshot();
    scene.wires.push({ from, port, to, toPort });
    changed();
  }
  render();
}

// ---- The map: panning, zooming, dragging, tapping ---------------------------------------------------

function applyView() {
  const { x, y, s } = scene.view;
  $('#world').style.transform = `translate(${x}px, ${y}px) scale(${s})`;
}

function bringIntoView(card) {
  const rect = $('#map').getBoundingClientRect();
  const { w, h } = size(card);
  const v = scene.view;
  const left = card.x * v.s + v.x, top = card.y * v.s + v.y;
  if (left < 0 || left + w * v.s > rect.width)
    v.x = rect.width / 2 - (card.x + w / 2) * v.s;
  if (top < 0 || top + h * v.s > rect.height * 0.45)
    v.y = rect.height * 0.15 - card.y * v.s;
  applyView();
}

const pointers = new Map();
let gesture = null;

function onDown(e) {
  const map = $('#map');
  map.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    gesture = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), mid0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view0: { ...scene.view } };
    return;
  }
  if (pointers.size > 2)
    return;
  const target = e.target;
  const cardEl = target.closest('.card');
  gesture = {
    kind: 'one', x0: e.clientX, y0: e.clientY, moved: false, view0: { ...scene.view },
    port: target.closest('.port'), cardEl, wire: target.closest('path.hit'),
  };
  if (target.closest('.resize')) {
    const note = item(cardEl.dataset.id), { w, h } = size(note);
    gesture.resize = note;
    gesture.at = { w, h };
  } else if (cardEl && !gesture.port) {
    const card = item(cardEl.dataset.id);
    gesture.card = card;
    gesture.at = { x: card.x, y: card.y };
  }
}

function onMove(e) {
  if (!pointers.has(e.pointerId) || !gesture)
    return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const rect = $('#map').getBoundingClientRect();
  if (gesture.kind === 'pinch') {
    if (pointers.size < 2)
      return;
    const [a, b] = [...pointers.values()];
    const { view0, mid0, d0 } = gesture;
    const s = Math.min(3, Math.max(0.2, (view0.s * Math.hypot(a.x - b.x, a.y - b.y)) / d0));
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const wx = (mid0.x - rect.left - view0.x) / view0.s, wy = (mid0.y - rect.top - view0.y) / view0.s;
    scene.view = { s, x: mid.x - rect.left - wx * s, y: mid.y - rect.top - wy * s };
    applyView();
    return;
  }
  if (gesture.kind !== 'one')
    return;
  const dx = e.clientX - gesture.x0, dy = e.clientY - gesture.y0;
  if (!gesture.moved && Math.hypot(dx, dy) < 8)
    return;
  if (!gesture.moved && (gesture.card || gesture.resize))
    snapshot();
  gesture.moved = true;
  if (gesture.resize) {
    const z = sizes();
    gesture.resize.width = Math.max(z.noteMinWidth || 6 * z.grid, gesture.at.w + dx / scene.view.s);
    gesture.resize.height = Math.max(z.noteMinHeight || 3 * z.grid, gesture.at.h + dy / scene.view.s);
    renderMap();
  } else if (gesture.card)
    moveCard(gesture.card, gesture.at.x + dx / scene.view.s, gesture.at.y + dy / scene.view.s, false);
  else {
    scene.view.x = gesture.view0.x + dx;
    scene.view.y = gesture.view0.y + dy;
    applyView();
  }
}

function onUp(e) {
  if (!pointers.delete(e.pointerId) || !gesture)
    return;
  if (gesture.kind === 'pinch') {
    gesture = pointers.size ? { kind: 'done' } : null;
    changed(true);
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
    if (g.resize) {
      const grid = sizes().grid;
      g.resize.width = Math.round(g.resize.width / grid) * grid;
      g.resize.height = Math.round(g.resize.height / grid) * grid;
      renderMap();
    }
    if (g.card) {
      const grid = sizes().grid;
      moveCard(g.card, Math.round(g.card.x / grid) * grid, Math.round(g.card.y / grid) * grid, true);
    }
    changed(!g.card && !g.resize);
    return;
  }
  tap(g);
}

// A card where it's dragged; the frame's Start and End stay where they're put from then on.
function moveCard(card, x, y, done) {
  if (card.kind === 'start') {
    scene.startMoved = true;
    scene.startX = x;
    scene.startY = y;
  } else if (card.kind === 'end') {
    scene.ends = (scene.ends || []).filter((e) => e.port !== card.port).concat([{ port: card.port, x, y }]);
  } else {
    card.x = x;
    card.y = y;
  }
  if (done)
    renderMap();
  else {
    // only what moved, while it moves - the Start and End follow cards they haven't been moved away from
    const el = document.querySelector(`.card[data-id="${card.id}"]`);
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    for (const f of [frame('start'), ...endPorts().map((port) => frame('end', port))]) {
      const fe = document.querySelector(`.card[data-id="${f.id}"]`);
      fe.style.left = f.x + 'px';
      fe.style.top = f.y + 'px';
    }
    renderWires();
  }
}

function tap(g) {
  if (pointingFrom) {
    const note = item(pointingFrom), id = g.cardEl?.dataset.id;
    if (!id) {
      pointingFrom = null;
      render();
    } else if (note && id !== note.id && !id.startsWith('@')) {
      snapshot();
      note.pointsAt = note.pointsAt || [];
      note.pointsAt = note.pointsAt.includes(id) ? note.pointsAt.filter((p) => p !== id) : [...note.pointsAt, id];
      changed();
      renderMap();
    }
    return;
  }
  if (wiringFrom) {
    if (g.cardEl)
      wireTo(g.cardEl.dataset.id);
    else {
      wiringFrom = null;
      renderMap();
    }
    return;
  }
  if (g.port) {
    const id = g.cardEl.dataset.id;
    chosen = { card: id };
    startWiring(id === '@start' ? '' : id, Number(g.port.dataset.port));
    renderSheet();
    return;
  }
  if (g.wire)
    chosen = { wire: Number(g.wire.dataset.wire) };
  else if (g.cardEl)
    chosen = { card: g.cardEl.dataset.id };
  else
    chosen = null;
  render();
}

// A mouse wheel zooms, for trying it out on a computer.
function onWheel(e) {
  e.preventDefault();
  const rect = $('#map').getBoundingClientRect();
  const v = scene.view;
  const s = Math.min(3, Math.max(0.2, v.s * Math.exp(-e.deltaY / 500)));
  const px = e.clientX - rect.left, py = e.clientY - rect.top;
  scene.view = { s, x: px - ((px - v.x) / v.s) * s, y: py - ((py - v.y) / v.s) * s };
  applyView();
}

// ---- Sending ---------------------------------------------------------------------------------------

// What Unity reads (MobileWriterData.cs, PhoneScene) - a choice text only on a line that's an option.
function forUnity(s) {
  return {
    format: 1, id: s.id, name: s.name, description: s.description || '', sequence: s.sequence, saved: s.saved || new Date().toISOString(),    // last changed - which side is newer
    cards: s.cards.map((c) => ({
      // what came from Unity goes back as it came (a choice text, a note's type, a locked card's summary), so only
      // what was changed here reads as changed
      ...c,
      speaker: c.speaker || '', text: c.text || '', choice: c.choice || '',
      noteType: c.kind === 'note' ? c.noteType || '' : '',    // empty: the first type, as in Unity
      pointsAt: c.kind === 'note' ? (c.pointsAt || []).filter((id) => s.cards.some((o) => o.id === id)) : [],
      width: c.kind === 'note' ? c.width || 0 : 0, height: c.kind === 'note' ? c.height || 0 : 0,
      outputs: portCount(c),
    })),
    wires: s.wires.map((w) => ({ from: w.from || '', port: w.port || 0, to: w.to || '', toPort: w.toPort || 0 })),
    startMoved: !!s.startMoved, startX: s.startX || 0, startY: s.startY || 0, outputs: s.outputs || 1, ends: s.ends || [],
    newSequence: part(made.sequences.find((m) => m.id === s.sequence)),
    newQuest: part(made.quests.find((q) => q.id === made.sequences.find((m) => m.id === s.sequence)?.quest)),
  };
}

// A quest or sequence made on this phone, for Unity to make if it hasn't yet - or empty.
function part(p) {
  return { id: p?.id || '', name: p?.name || '', quest: p?.quest || '' };
}

// Sent: a new scene, or - for one opened from Unity, or brought in since it was sent - the scene with what it was
// when the phone started from it, for Unity to merge (MobileWriterMerge.cs).
async function send() {
  if (!scene.based && !scene.sentAs && !sequences().some((s) => s.sequence.id === scene.sequence)
      && !confirm('Its sequence isn\'t in the story as this phone last saw it - Unity will ask where it goes. Send anyway?'))
    return;
  const button = $('#send');
  button.disabled = true;
  button.textContent = 'Sending...';
  try {
    const path = `inbox/${scene.id}.json`;
    const there = await gh(path);
    const content = forUnity(scene);
    const based = scene.based || (scene.sentAs && (states[scene.id] === 'in' || await gh(`imported/${scene.id}.json`)) ? scene.sentAs : null);
    if (based) {
      content.existing = true;
      content.based = based;
    }
    await gh(path, {
      method: 'PUT',
      body: { message: `From the phone: ${scene.name}`, content: base64(JSON.stringify(content, null, 2)), branch: branch(), ...(there ? { sha: there.sha } : {}) },
    });
    if (!based) {
      // a new scene: what Unity will make of it is what was sent - the version to start from next time
      const sentAs = { ...content };
      for (const key of ['format', 'id', 'sequence', 'saved', 'existing', 'based', 'newSequence', 'newQuest'])
        delete sentAs[key];
      scene.sentAs = sentAs;
    }
    scene.sentAt = new Date().toISOString();
    saveScenes();
    states[scene.id] = 'sent';
    store.set('states', states);
    toast('Sent. Unity shows it in its Mobile Writer window within a couple of minutes.');
  } catch (e) {
    alert(navigator.onLine === false || e instanceof TypeError
      ? 'You\'re offline. The scene is saved on the phone - send it when you\'re back online.'
      : e.message);
  } finally {
    button.disabled = false;
    button.textContent = 'Send';
  }
}

// ---- Starting up -----------------------------------------------------------------------------------

$('#refresh').addEventListener('click', refresh);
$('#open-settings').addEventListener('click', openSettings);
$('#new-scene').addEventListener('click', newScene);
$('#back').addEventListener('click', closeScene);
$('#undo').addEventListener('click', undo);
$('#send').addEventListener('click', send);
$('#scene-title').addEventListener('click', async () => {
  const answer = await sceneDialog(scene);
  if (!answer || answer.open)
    return;
  Object.assign(scene, answer);
  changed();
  saveScenes();
  tidyMade();
  render();
});
for (const b of document.querySelectorAll('#add button'))
  b.addEventListener('click', () => add(b.dataset.kind));
const map = $('#map');
map.addEventListener('pointerdown', onDown);
map.addEventListener('pointermove', onMove);
map.addEventListener('pointerup', onUp);
map.addEventListener('pointercancel', onUp);
map.addEventListener('wheel', onWheel, { passive: false });
window.addEventListener('pagehide', saveScenes);

// Installable: kept on the phone (sw.js), so it opens full screen from the home screen, with or without a signal.
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('sw.js').catch(() => {});

// AN INSTALL BUTTON (his: "I can't get the app install prompt to consistently pop up on my chrome app"): shown until
// it's opened from the home screen. Chrome's own prompt, kept for when it's tapped, where Chrome offers one; where it
// doesn't, how to do it by hand.
let installPrompt = null;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
$('#install').hidden = installed();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  $('#install').hidden = true;
});
$('#install').addEventListener('click', async () => {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    return;
  }
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent);
  alert(apple
    ? 'In Safari, tap the Share button (the square with an arrow), then Add to Home Screen.'
    : 'In Chrome, tap the three dots at the top right, then Add to Home screen (or Install app). If it\'s already installed, open it from its icon.');
});

show('home');
renderHome();
if (!settings.token)
  homeStatus('Open Settings to connect to the sync repo.');
else
  refresh();
