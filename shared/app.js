'use strict';

// WHAT EVERY APP OF THE SITE'S HAS - the mobile writer, the mind map: what it keeps on the phone, a message that comes
// and goes, its dialogs, how it says when, and being installed - kept on the phone so it opens from the home screen,
// full screen, with or without a signal (its own sw.js, through shared/offline.js).
const App = {
  $: (selector) => document.querySelector(selector),

  // What an app keeps on this phone (localStorage), under its own prefix - the mobile writer's is 'mw'.
  store(prefix) {
    return {
      get(key, fallback) {
        try {
          const value = localStorage.getItem(prefix + '.' + key);
          return value ? JSON.parse(value) : fallback;
        } catch {
          return fallback;
        }
      },
      set(key, value) {
        localStorage.setItem(prefix + '.' + key, JSON.stringify(value));
      },
    };
  },

  // A message at the bottom for a few seconds.
  toast(text) {
    let el = App.$('#toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.hidden = false;
    clearTimeout(App.toastTimer);
    App.toastTimer = setTimeout(() => (el.hidden = true), 4000);
  },
  toastTimer: 0,

  // A <dialog> shown until it's closed: the value of the button that closed it ('' for none).
  ask(dialog) {
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
      dialog.returnValue = '';
      dialog.showModal();
    });
  },

  // A time as the apps say it: Dec 25, 7:35 PM.
  when(iso) {
    const date = new Date(iso);
    return isNaN(date) ? 'unknown' : date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  },

  // Kept on the phone (the app's own sw.js, beside its page), and its Install button. AN INSTALL BUTTON (his: "I
  // can't get the app install prompt to consistently pop up on my chrome app"): shown until it's opened from the home
  // screen. Chrome's own prompt, kept for when it's tapped, where Chrome offers one; where it doesn't, how to do it by
  // hand.
  installable(button) {
    if ('serviceWorker' in navigator)
      navigator.serviceWorker.register('sw.js').catch(() => {});
    let prompt = null;
    const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    button.hidden = installed();
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      prompt = e;
    });
    window.addEventListener('appinstalled', () => {
      prompt = null;
      button.hidden = true;
    });
    button.addEventListener('click', async () => {
      if (prompt) {
        prompt.prompt();
        await prompt.userChoice;
        prompt = null;
        return;
      }
      const apple = /iPhone|iPad|iPod/.test(navigator.userAgent);
      alert(apple
        ? 'In Safari, tap the Share button (the square with an arrow), then Add to Home Screen.'
        : 'In Chrome, tap the three dots at the top right, then Add to Home screen (or Install app). If it\'s already installed, open it from its icon.');
    });
  },
};
