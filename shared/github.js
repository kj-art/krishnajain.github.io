'use strict';

// THE SYNC REPO ON GITHUB, for every app of the site's: where it is and the token that reaches it, set once in
// Settings, and its contents API - a file read or written, a folder listed. The connection is kept where the mobile
// writer always kept it ('mw.settings' on this phone), so an app added later finds it set up already. Needs
// shared/app.js.
const GitHub = {
  settings: App.store('mw').get('settings', { owner: '', repo: '', branch: 'main', token: '' }),

  branch: () => GitHub.settings.branch || 'main',

  ready: () => !!(GitHub.settings.token && GitHub.settings.owner && GitHub.settings.repo),

  // A file or folder (null if there isn't one), or a write. options:
  //   raw: the file's text, not GitHub's description of it;
  //   blob: the file's bytes, a Blob - an image; over 1 MB, the only way GitHub sends a file's contents;
  //   ref: another branch than the settings' to read from (the mind map's phone-images), or a commit's sha - the
  //        file as it was there;
  //   method and body: a write (PUT, with the file's contents in base64 and its sha if it's there already).
  async call(path, options = {}) {
    const url = `contents/${path.split('/').map(encodeURIComponent).join('/')}`;   // a scene id has a # in it
    return GitHub.request(options.method ? url : `${url}?ref=${encodeURIComponent(options.ref || GitHub.branch())}`, options);
  },

  // THE BRANCH'S NEWEST COMMIT, its sha - null if there's no branch. Read before a file, so the file can be read as
  // it is at that commit, and the commit checked against one already had (compare).
  async head() {
    const ref = await GitHub.request(`git/ref/heads/${GitHub.branch().split('/').map(encodeURIComponent).join('/')}`);
    return ref?.object?.sha ?? null;
  },

  // A GITHUB COPY OLDER THAN THE ONE ALREADY HAD (his, 2026-12-28: "I'm pretty sure it's not holding everything I
  // write"): right after a write, GitHub can still give the branch as it was before it, and a map merged with that
  // takes the newer one's changes out again. Where commit `to` stands against `from`: 'ahead' (newer - it has all
  // of from), 'behind' (older - from has all of it), 'identical', 'diverged'; null if GitHub doesn't know one of
  // them, as it can for a commit just made. One commit listed, not all since.
  async compare(from, to) {
    const result = await GitHub.request(`compare/${from}...${to}?per_page=1`);
    return result?.status ?? null;
  },

  // The repo's API at `path` (contents/..., git/ref/..., compare/...): its answer, null if there's nothing there.
  async request(path, options = {}) {
    const s = GitHub.settings;
    if (!GitHub.ready())
      throw new Error('Set the repo and token in Settings first.');
    const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(s.owner)}/${encodeURIComponent(s.repo)}/${path}`, {
      method: options.method || 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${s.token}`,
        Accept: options.raw || options.blob ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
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
      const error = new Error(`GitHub said: ${message}`);
      error.status = response.status;    // 409: the file changed since its sha was read
      throw error;
    }
    return options.blob ? response.blob() : options.raw ? response.text() : response.json();
  },

  // Text as a write's contents want it: its UTF-8 bytes in base64 - or bytes given as they are, a picture's.
  base64(text) {
    let binary = '';
    for (const byte of typeof text === 'string' ? new TextEncoder().encode(text) : text)
      binary += String.fromCharCode(byte);
    return btoa(binary);
  },

  // A file's text from GitHub's description of it, its contents in base64.
  text(described) {
    const binary = atob((described.content || '').replace(/\s/g, ''));
    return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  },

  // The Settings dialog - made here, so each app's page needn't have it. Whether it was saved.
  async openSettings() {
    let dialog = App.$('#settings');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'settings';
      dialog.innerHTML = `<form method="dialog">
    <h2>Settings</h2>
    <p class="hint">The sync repo on GitHub, and a token that can read and write its contents. They're kept on this phone only, for every app here.</p>
    <label>Owner <input name="owner" autocapitalize="off" autocomplete="off" spellcheck="false"></label>
    <label>Repo <input name="repo" autocapitalize="off" autocomplete="off" spellcheck="false"></label>
    <label>Branch <input name="branch" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="main"></label>
    <label>Token <input name="token" type="password" autocomplete="off"></label>
    <menu><button value="cancel">Cancel</button><button value="save" class="primary">Save</button></menu>
  </form>`;
      document.body.appendChild(dialog);
    }
    const form = dialog.querySelector('form');
    const keys = ['owner', 'repo', 'branch', 'token'];
    for (const key of keys)
      form.elements[key].value = GitHub.settings[key] || '';
    if ((await App.ask(dialog)) !== 'save')
      return false;
    for (const key of keys)
      GitHub.settings[key] = form.elements[key].value.trim();
    App.store('mw').set('settings', GitHub.settings);
    return true;
  },
};
