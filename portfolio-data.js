// Shared portfolio content. Edit this file; index.html + title-card.jsx read from it.
// No JSX, no React; just data + small helper functions.

// On the live site, media paths are used exactly as written.
// Anywhere else (e.g. a claude.ai artifact, which blocks requests to outside
// addresses), media loads from copies stored next to this file: assets/ stays
// relative, and GIFs hosted in the kj-art/public GitHub repo load from assets/gh/.
window.LIVE_SITE = 'https://krishnajain.com/';
window.mediaUrl = (p) => {
  if (typeof p !== 'string') return p;
  const live = new URL(window.LIVE_SITE).hostname.replace(/^www\./, '');
  const here = window.location.hostname.replace(/^www\./, '');
  if (here === live) return p;
  const gh = p.match(/^https:\/\/github\.com\/kj-art\/public\/blob\/main\/([^?]+)\?raw=true$/);
  if (gh) return 'assets/gh/' + gh[1];
  return p;
};

// Shape of a media file, from media-dims.js (written automatically on each
// deploy), as a CSS aspect-ratio. Lets the page reserve space before the file
// loads. Undefined for files it doesn't list, which then size as they load.
window.mediaRatio = (src) => {
  const d = (window.MEDIA_DIMS || {})[String(src || '').split('?')[0].split('/').pop()];
  return d ? `${d[0]} / ${d[1]}` : undefined;
};

window.PORTFOLIO = {

  // ─── IDENTITY ────────────────────────────────────────────────────
  name: 'Krishna Ramos Jain',
  role: 'Pipeline Developer & Animator',
  email: 'krishna@krishnajain.com',
  yearStarted: 2006,

  // Hero blurb. Plain string, but use [b]...[/b] to mark words that should
  // render bold/highlighted in the design. Each page renders these its own way.
  heroBlurb:
    "18 years animating and [b]automating 2D pipelines[/b] at studios such as [b]Powerhouse Animation[/b]. "
    + "I've written the scripts that made the pipelines for productions such as "
    + "[b]Netflix's Castlevania, Blood of Zeus, and Masters of the Universe[/b] faster. "
    + "My tools cover the entire pipeline, from preproduction through delivery.",

  // ─── NAV ─────────────────────────────────────────────────────────
  navSections: [
    { id: 'reel',     label: 'Reel' },
    { id: 'credits',  label: 'Credits' },
    { id: 'pipeline', label: 'Pipeline' },
    { id: 'art',      label: 'Art' },
    { id: 'devlog',   label: 'Devlog' },
    { id: 'about',    label: 'About' },
  ],

  resume: {
    pdf:  'Krishna Ramos Jain Resume - full.pdf',
    docx: 'Krishna Ramos Jain Resume - full.docx',
  },

  // ─── SOCIAL ──────────────────────────────────────────────────────
  socials: [
    { id: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/krishna-jain-938b7222/' },
    { id: 'github',   label: 'GitHub',   href: 'https://github.com/kj-art/developer-portfolio' },
    { id: 'itch',     label: 'itch.io',  href: 'https://itch.io/profile/bluebeezle' },
  ],

  // ─── REEL ────────────────────────────────────────────────────────
  reel: {
    ytId: '5wvPKSvf6ps',
    caption: 'Eighteen Years of Animation & Pipeline Work',
  },

  // ─── CREDITS ─────────────────────────────────────────────────────
  employers: [
    { studio: 'Powerhouse Animation Studios', role: 'Lead Technical Artist', tenure: '2014 to 2025', andMore: true,
      projects: [
        { client: 'Netflix', title: 'Castlevania', poster: 'assets/credits/castlevania.png' },
        { client: 'Netflix', title: 'Castlevania: Nocturne', poster: 'assets/credits/castlevania_nocturne.jpg' },
        { client: 'Netflix', title: 'Tomb Raider', poster: 'assets/credits/tomb_raider.jpg' },
        { client: 'Netflix', title: 'Masters of the Universe: Revelation', poster: 'assets/credits/MOTU_revelation.jpg' },
        { client: 'Netflix', title: 'Blood of Zeus', poster: 'assets/credits/blood_of_zeus.jpg' },
        { client: 'Stoic Studio', title: 'The Banner Saga', poster: 'assets/credits/banner_saga.png' },
        { client: 'Platform / Square Enix', title: "Final Fantasy XV: A King's Tale", poster: 'assets/credits/FFXV_kings_tale.jpg' },
        { client: 'Platform / Deep Silver', title: 'Dead Island: Retro Revenge', poster: 'assets/credits/deadIsland_retroRevenge.jpg' },
    ]},
    { studio: 'Zynga', role: 'Senior Artist', tenure: '2010 to 2012',
      projects: [
        { client: 'Facebook', title: 'Kingdoms and Quests', poster: 'assets/credits/zynga_kingdoms.png', posterFit: 'contain', posterBg: '#fff' },
        { client: 'Facebook', title: 'The Ville' },
    ]},
    { studio: 'Team Chaos LLC', role: 'Freelance Animator', tenure: '2012 to 2013',
      projects: [
        { client: 'iOS', title: 'Dragon Academy', poster: 'assets/credits/dragon_academy.jpg' },
        { client: 'iOS', title: 'Elements: Broken Lands' },
    ]},
    { studio: 'Powerhouse Animation Studios', role: 'Lead Flash Developer', tenure: '2006 to 2010', andMore: true,
      projects: [
        { client: 'Sony Online Entertainment', title: 'Free Realms' },
        { client: 'Hothead Games', title: 'Penny Arcade Adventures', poster: 'assets/credits/pennyArcade.jpg' },
    ]},
  ],

  // ─── PIPELINE WORK ───────────────────────────────────────────────
  pipelineWork: [
    { tag: 'Adobe After Effects scripting', title: 'Keylighting Database', selfInitiated: true,
      body: "Retrieves preset character compositions from a database and applies them based on scene and character. Also enables bulk saving of new, location-specific comps. Eliminated manual searching and setup across hundreds of shots.",
      tools: ['ExtendScript', 'Adobe After Effects', 'JSON Database'] },
    { tag: 'Toon Boom Harmony + Adobe After Effects scripting', title: 'Auto Tone Map System', selfInitiated: true,
      body: "Bakes tone colors in After Effects from tone masks exported out of Harmony, so lighting can be its own pass without worrying about tone colors. Artists animate flat base colors and tones on separate layers instead of painting baked tones frame by frame.",
      tools: ['Qt Script', 'ExtendScript', 'Toon Boom Harmony', 'Adobe After Effects'] },
    { tag: 'Adobe Animate scripting', title: 'Chain Animation Tool', selfInitiated: true,
      body: "Assigned to draw final art for Castlevania's chain animations, I built a JSFL tool that places chain links along a drawn path, with controls for scaling and twisting. A tedious manual process became a one-click workflow.",
      tools: ['JSFL', 'Adobe Animate'] },
    { tag: 'Toon Boom + Python', title: 'Import/Export Scripts', selfInitiated: false,
      body: "A suite of scripts built across productions to move assets and scene data between software without losing information. The largest example exports Storyboard Pro scenes to Photoshop and Clip Studio Paint with camera movements intact, with render farm network integration. Many others handle similar cross-software handoffs throughout the pipeline.",
      tools: ['Qt Script', 'Python', 'Toon Boom Storyboard Pro', 'Adobe Photoshop', 'Clip Studio Paint'] },
    { tag: 'Google Apps Script', title: 'Production Tracking Dashboard', selfInitiated: false,
      body: "Task-tracking tools built in Google Sheets and Apps Script, giving managers real-time visibility into deadlines and tasks across departments. No additional software licenses required.",
      tools: ['Google Apps Script', 'Google Sheets', 'ftrack API'] },
    { tag: 'ActionScript / Adobe AIR', title: 'Sprite Sheet Export Tool', selfInitiated: true,
      body: "An Adobe AIR application that automated sprite sheet exports for a Zynga game team, reducing manual asset prep and accelerating delivery cycles for live social games.",
      tools: ['ActionScript 3', 'Adobe AIR'] },
  ],
  pipelineIntro:
    "When I spot a repetitive task, I [b]build a tool[/b], often without being asked. "
    + "When I'm assigned a problem, I look for the solution that helps the whole pipeline, "
    + "not just the immediate task. The scripts below are a sample of that work across "
    + "eighteen years of production.",

  // ─── SKILLS ──────────────────────────────────────────────────────
  skillGroups: [
    { title: 'Animation Software', section: 'about', skills: [
      { name: 'Adobe Animate' },
      { name: 'Adobe Photoshop' },
      { name: 'Aseprite / Pixquare' },
      { name: 'Adobe After Effects' },
    ]},
    { title: 'Animation Specialties', section: 'about', skills: [
      { name: 'Character animation' },
      { name: 'Effects animation' },
      { name: 'Puppet / rigging' },
      { name: 'Pixel / 8-bit animation' },
      { name: 'Motion comic styles' },
      { name: 'Traditional frame-by-frame' },
    ]},
    { title: 'Scripting Languages', section: 'about', skills: [
      { name: 'ExtendScript (AE, Photoshop)' },
      { name: 'JSFL (Animate)' },
      { name: 'Qt Script (Toon Boom suite)' },
      { name: 'Python 3' },
      { name: 'Google Apps Script' },
      { name: 'ActionScript 2 / 3' },
    ]},
  ],

  // ─── ART GALLERY ─────────────────────────────────────────────────
  // type: 'video' for .mp4, omit for images.
  // Grouped item: { label, items: [{src, label}, ...] } — shows as one tile
  // with a fanned photo-stack thumbnail; clicking it opens a scrubbable viewer.
  galleryItems: [
    { src: 'assets/StrikeThereAndBackAgain_fb.mp4', type: 'video', label: 'Strike! There and Back Again, D&D animation' },
    { src: 'assets/bear_morning_final.png', label: "Bear Morning, children's book illustration" },
    { label: "Children's book mood thumbnails", items: [
      { src: 'assets/moon_slice.png',  label: 'Moon slice' },
      { src: 'assets/night_final.png', label: 'Night scene' },
    ]},
    { src: 'assets/leaf.png',               label: 'Leaf, illustration' },
    { label: 'D&D dice tray portraits', items: [
      { src: 'assets/scorch.jpg',    label: 'Scorch' },
      { src: 'assets/nhi.jpg',       label: 'Nhi' },
      { src: 'assets/selim.jpg',     label: 'Selim' },
      { src: 'assets/morlo.jpg',     label: 'Morlo' },
      { src: 'assets/friedrich.jpg', label: 'Friedrich' },
    ]},
    { src: 'assets/leaf2_color.png',        label: 'Leaf and the Twisted Root, illustration' },
    { label: 'Miya, RPG dialogue portrait', items: [
      { src: 'assets/miya_portrait_pixel.gif',     label: 'Pixquare' },
      { src: 'assets/miya_portrait_animation.gif', label: 'After Effects' },
      { src: 'assets/miya_spine.gif',              label: 'Spine' },
      { src: 'assets/miya_spine_bones.gif',        label: 'Spine skeleton view' },
    ]},
    { src: 'assets/kaz_adjust.png',         label: 'Kaz, character illustration' },
    { src: 'assets/scorch_and_kavos.png',   label: 'Scorch and Kavos, D&D characters' },
    { src: 'assets/dragon_character.jpg',   label: 'Dragon, character illustration' },
    { src: 'assets/LunaAndZoey.png',        label: 'Luna and Zoey' },
    { src: 'assets/Zoey.png',               label: 'Zoey, character illustration' },
    { src: 'assets/Irene.png',              label: 'Irene, character illustration' },
    { src: 'assets/EmmaAndSophie2025.png',  label: 'Portrait studies' },
    { src: 'assets/kavos_design_sheet.png', label: 'Kavos, character design sheet' },
    { src: 'assets/roppu_kun.jpg',          label: "Roppu-kun, inspired by Yoh Yoshinari's Tezuka tribute" },
    { src: 'assets/ghost_character_rig.jpg',          label: "Yokai, character illustration" },
  ],

  // ─── DEVLOG ──────────────────────────────────────────────────────
  // Most recent first. To add a post, prepend a new entry.
  // Optional: tag: 'Text' or tag: ['A', 'B'] shows tag chips on the card and post.
  // Optional: mediaLabel: 'Text' captions the lead image inside the open post (never on the card).
  devlogEntries: [
    { date: 'Dec 16, 2026', title: 'The Dialogue Editor: Emotional Storytelling',
      desc: "Portrait animations (\"moods\") and isometric map animations (\"emotes\") now have per-character lists that track how often each is used and flag promised animations that don't have art yet. The new angry mood needed hair that rises without physics, so I added animatable push, point, and stiffness controls. On dialogue choices, the thinking animation borrows the facial expression of whichever option is hovered, and manpu (anime's popping veins and sweat drops) overlay the isometric character so it reacts along with the portrait.",
      media: 'assets/hair_angry.gif', mediaType: 'gif', mediaLabel: 'The angry mood, with hair raised by the new push controls',
      extraMedia: [{ src: 'assets/think_choice.gif', label: "Thinking on a choice, borrowing the hovered option's expression" }],
      itchUrl: 'https://bluebeezle.itch.io/mitama-ji/devlog/1855978/the-dialogue-editor-emotional-storytelling' },
    { date: 'Dec 9, 2026', title: 'Replacing Articy: The Dialogue Editor',
      desc: "Writing in Articy meant too much friction to communicate stage direction to Unity, so I designed an integrated dialogue editor in Unity, instead. Dialogue appears directly in the dialogue box, and I attach stage direction (represented in units I call \"beats\") directly to letters in the dialogue and curate settings with UI instead of cryptic inline markup text. I've added quality of life improvements like spellcheck, custom dictionaries, and automatic soft hyphens.",
      media: 'assets/beat_bank.gif', mediaType: 'gif', mediaLabel: "The beat bank: a deleted letter's beat waiting to be reassigned",
      extraMedia: [{ src: 'assets/split_line.gif', label: 'Splitting and joining lines, with beats preserved' }],
      itchUrl: 'https://bluebeezle.itch.io/mitama-ji/devlog/1815732/replacing-articy-the-dialogue-editor' },
    { date: 'Dec 2, 2026', title: 'Custom Player in Isometric',
      desc: "A customizable player means every design option in every view of every frame of every animation, so I adapted Aarthificial's lookup map technique: each spot on the body has a color assigned, like an ID, and clothes are painted once on a texture map that swaps in live for every drawing. Plus a few other techniques for any option that couldn't be painted on.",
      media: 'assets/custom_iso_walks.gif', mediaType: 'gif', pinned: true,
      extraMedia: [{ src: 'assets/bangs_shapes.gif', label: 'Bangs shape control, from sphere to card' }],
      itchUrl: 'https://bluebeezle.itch.io/mitama-ji/devlog/1818504/custom-player-in-isometric' },
    { date: 'Oct 15, 2026', title: 'Customizable Pixel Art Player Dialogue Portrait',
      desc: "A fully customizable player portrait built from as few hand-drawn assets as possible. Pixel-safe transforms turn the head around a virtual spheroid while keeping outlines clean, and face shapes tween for fine-grained customization. Layered hair parallaxes and casts shadows, the portrait reacts to scene lighting, and follow-through physics adds secondary motion. Plus lip sync for dialogue.",
      media: 'https://img.youtube.com/vi/Z0XUB54bRD0/hqdefault.jpg', mediaType: 'img', youtube: 'Z0XUB54bRD0', pinned: true,
      extraMedia: [
        { src: 'https://github.com/kj-art/public/blob/main/techDemo02_lipSync.gif?raw=true', label: 'Lip sync and blinks' },
        { src: 'https://github.com/kj-art/public/blob/main/techDemo02_move.gif?raw=true', label: 'Head turns from a single asset' },
        { src: 'https://github.com/kj-art/public/blob/main/techDemo02_customize.gif?raw=true', label: 'Layer swaps, hair depth, and color controls' },
        { src: 'https://github.com/kj-art/public/blob/main/techDemo02_eyeGap.gif?raw=true', label: 'Eye gap adjustment' },
        { src: 'https://github.com/kj-art/public/blob/main/techDemo02_faceTween.gif?raw=true', label: 'Face shape tweening' },
        { src: 'https://github.com/kj-art/public/blob/main/techDemo02_lighting.gif?raw=true', label: 'Responding to scene lighting' },
        { src: 'https://github.com/kj-art/public/blob/main/techDemo02_physics.gif?raw=true', label: 'Secondary motion and follow-through' },
      ],
      itchUrl: 'https://bluebeezle.itch.io/mitama-ji/devlog/1709823/customizable-pixel-art-player-dialogue-portrait' },
    { date: 'Sep 27, 2026', title: 'Restarting in 3D',
      desc: "2D lighting was too limiting for a ghost story's mood, so I rebuilt in 3D. Billboarded sprites sit in front of the geometry, with X-ray silhouettes when she's behind scenery. A day/night cycle drives the lighting, and her dialogue portrait samples the light her map sprite is catching. New Python tools auto-export portraits, tiles, and character sprites.",
      media: 'https://img.youtube.com/vi/ZJX6GF89hhw/hqdefault.jpg', mediaType: 'img', youtube: 'ZJX6GF89hhw',
      extraMedia: [{ src: 'assets/python_exporter_tools.png', label: 'Python export tools: iso characters, tiles, dialogue portraits' }],
      itchUrl: 'https://bluebeezle.itch.io/mitama-ji/devlog/1679720/restarting-in-3d-and-some-thoughts-on-ai' },
    { date: 'Jun 20, 2026', title: 'Miya traditional pixel animation in Pixquare',
      desc: "Sometimes the old ways are the best. I created a speed line script in Aseprite to make that part of the process easier. As much as possible, I've kept different lighting on different layers in case I want to use dynamic lighting. This is particularly important with the rim lighting, which is actively destructive to the art underneath it.",
      media: 'assets/miya_portrait_pixel.gif', mediaType: 'gif',
      extraMedia: [
        { src: 'assets/Miya_angry_pixel_timelapse.mp4', label: 'Timelapse' },
        { src: 'assets/speed_lines_script.png', label: 'Speed line script in Aseprite' },
      ]
    },
    { date: 'Apr 17, 2026', title: 'Miya rig in Spine',
      desc: "Rigged Miya in Spine as a proof-of-concept for a side-by-side comparison with the original After Effects version. Spine opens up the potential for smooth transitions between animations that frame-by-frame can't do as cleanly.",
      media: 'assets/miya_spine.gif', mediaType: 'gif',
      extraMedia: [{ src: 'assets/miya_spine_bones.gif', label: 'Spine skeleton view' }] },
    { date: 'Apr 13, 2026', title: 'Sprite stacking for isometric character animation',
      desc: "Investigated sprite stacking as a way to get isometric character rotations for free. Large shapes looked great and moved convincingly in 3D, with precise rotation at any angle. Even experimented with building poses in MagicaVoxel. The catch: fine details flickered badly on export. The idea is probably shelved for now, but the large-form results were genuinely impressive.",
      media: 'assets/sprite_stacking_test.gif', mediaType: 'gif',
      itchUrl: 'https://bluebeezle.itch.io/mitama-ji/devlog/1488963/sprite-stacking' },
    { date: 'Nov 29, 2025', title: 'Dynamic lighting and shadows in Unity',
      desc: "Ghost story games require ghost story lighting. Isometric pixel game with a dynamic shadow and lighting system. Normal maps work for front-lighting, but when the player walks in front of a light, a naive setup lights her up as if the light is shining through her body. The fix: an auto-generated backlit rimlight normal map, with a shader that blends between the two based on the player's position relative to each light.",
      media: 'assets/dynamic_lighting_test.gif', mediaType: 'gif',
      itchUrl: 'https://bluebeezle.itch.io/mitama-ji/devlog/1129446/lighting-shaders-and-normal-maps' },
    { date: 'Nov 27, 2025', title: 'Auto-generated normal maps from layer data',
      desc: "Updated my Python Aseprite sprite sheet exporter to automatically generate normal maps by detecting edges on each layer's silhouette and creating gradients that approximate surface normals. It won't be perfect since the script doesn't know the actual geometry, but it's a solid starting point. Since every body part is already on its own layer, the top of the arm reads as north-facing even when it's halfway down the sprite.",
      media: 'assets/Miya_walk.png', mediaType: 'img',
      extraMedia: [
        { src: 'assets/Miya_walk_nm_Backlit.png',  label: 'Back-lit normal map' },
        { src: 'assets/Miya_walk_nm_Frontlit.png', label: 'Front-lit normal map' },
      ],
      itchUrl: 'https://bluebeezle.itch.io/mitama-ji/devlog/1129446/lighting-shaders-and-normal-maps' },
    { date: 'Sep 27, 2025', title: 'Self-colored outline script',
      desc: "A script for Aseprite that automatically adds self-colored outlines across all frames, based on a palette layer that maps each color to its outline equivalent. Outlines are added on a separate layer, so you can erase selectively where they don't work. The character above looks fine without outlines because of his thin design, but since the outlines are added as a separate layer, removing them where I see fit is trivial.",
      media: 'assets/self_colored_outline_before.jpg', mediaType: 'img',
      extraMedia: [{ src: 'assets/self_colored_outline_after.jpg', label: 'After, Self-Colored Outline layer active' }] },
    { date: 'Feb 19, 2024', title: 'Walk cycle consistency checker',
      desc: "A Photoshop script that pulls the same frame of animation from all directional walk cycle PSDs and puts them side by side, so inconsistencies between views are immediately visible. The before/after above shows exactly the kind of discrepancies it surfaces.",
      media: 'assets/before.gif', mediaType: 'gif',
      extraMedia: [{ src: 'assets/after.gif', label: 'After edit pass' }] },
    { date: 'Jan 31, 2022', title: 'Ghost character, night and day',
      desc: "Character design for a ghost fairy NPC. I was playing with an idea where the day version of ghosts would appear weaker with less detail. Considering the extra work that entailed, I dropped the idea pretty quickly.",
      media: 'assets/ghost_character_rig.jpg', mediaType: 'img' },
    { date: 'Feb 8, 2021', title: 'RPG portrait animation, Miya (angry)',
      desc: "A looping RPG-style dialogue portrait built entirely in After Effects. Angry blink, wind-driven hair, anime speed lines in fore and background, broom held menacingly, subtle head rotation. Illustrated and animated from scratch.",
      media: 'assets/miya_portrait_animation.gif', mediaType: 'gif' },
  ],

  // ─── ABOUT ───────────────────────────────────────────────────────
  // Each entry is one paragraph. [b]...[/b] marks bold/emphasis.
  aboutParagraphs: [
    "I graduated from [b]SCAD with a BFA in Animation[/b] and spent the early part of my career building a programming department at Powerhouse Animation from scratch, first by making games in Actionscript, and then by creating tools and automating pipelines throughout the production process.",
    "Over 18 years I grew into a genuinely rare combination: someone who can [b]animate at a professional level and write production scripts that change how a studio operates.[/b] I've done both across major streaming, console, and indie game productions at Powerhouse Animation.",
    "I'm looking for roles where that combination matters. [b]2D pipeline developer, pipeline TD, or character and effects animation work.[/b] If your studio has a list of \"we really should fix this someday\" tasks, I've probably already built something for it.",
  ],

  // ─── STATS ───────────────────────────────────────────────────────
  // Used by hero strip, about block, RPG HUD, etc.
  stats: [
    { n: '18',   label: 'Years in production' },
    { n: '9+',   label: 'Productions credited' },
    { n: '6',    label: 'Scripting languages' },
    { n: '40+',  label: 'Pipeline tools written' },
  ],
};

// ─── HELPER: parse [b]…[/b] markers into React children ──────────────
// Each page can render plain text, but most want bold inline. Use this
// helper from a JSX file as:  parseEmphasis(PORTFOLIO.heroBlurb)
// which returns an array of strings and React <b> elements.
window.parseEmphasis = function(text) {
  if (!text) return [];
  // Lazy: only import React if it's there; otherwise return plain strings.
  const R = window.React;
  const out = [];
  const re = /\[b\]([\s\S]*?)\[\/b\]/g;
  let last = 0, m;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (R) out.push(R.createElement('b', { key: key++ }, m[1]));
    else   out.push(m[1]);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
};

// Rewrite local media paths to the live site when not running on it.
(function fixMedia(o) {
  for (const k in o) {
    const v = o[k];
    if (typeof v === 'string') { if (/^assets\/|\.(pdf|docx)$|^https:\/\/github\.com\/kj-art\/public\//i.test(v)) o[k] = window.mediaUrl(v); }
    else if (v && typeof v === 'object') fixMedia(v);
  }
})(window.PORTFOLIO);
