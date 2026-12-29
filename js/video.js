// AG.video: chooses and describes official music videos. A video is only ever a link that opens YouTube, nothing is embedded or played here. Browser and Node.
//   AG.video.best(list): the artist's own video of the original recording, or null.   .link(video): its address on YouTube, or null.
//   .kind(video): what it is, "Official video".   .label(video): a limit worth knowing before opening it, or ''.
(root => {
  const AG = root.AG = root.AG || {}, ID = /^[\w-]{11}$/;
  // What YouTube's own information says about opening it there.
  function availability(v) { if (!v || !ID.test(v.videoId || '') || v.removed) return 'unavailable'; return v.availableInRegion === false ? 'region_restricted' : v.ageRestricted ? 'age_restricted' : 'available'; }
  const LABEL = { unavailable: 'Not available', region_restricted: 'Not available in your country', age_restricted: 'YouTube asks you to sign in', available: '' };
  const KIND = { official_video: 'Official video', official_audio: 'Official audio', visualizer: 'Visualizer', official_lyric_video: 'Lyric video', artist_upload: 'From the artist', live: 'Live', remix: 'Remix', acoustic: 'Acoustic', cover: 'Cover', karaoke: 'Karaoke', instrumental: 'Instrumental', sped_up: 'Sped up', slowed: 'Slowed' };
  const ORIGINAL = ['official_video', 'official_audio', 'visualizer', 'official_lyric_video', 'artist_upload'];
  // The original recording from the artist's own channel, and nothing else. Covers, karaoke, slowed or sped-up uploads never stand in for it.
  const OTHER = /\b(live|remix|acoustic|unplugged|sped[ -]?up|slowed|cover|karaoke|instrumental|teaser|snippet|behind the scenes)\b/i;
  const best = videos => (videos || []).find(v => v.fromArtistChannel && ORIGINAL.includes(v.version) && !(v.version === 'artist_upload' && OTHER.test(v.title || '')) && availability(v) !== 'unavailable' && availability(v) !== 'region_restricted') || null;
  function parseId(text) {
    const s = String(text ?? '').trim(); if (ID.test(s)) return s;
    try { const u = new URL(s), h = u.hostname.replace(/^(www|m|music)\./, ''), id = h === 'youtu.be' ? u.pathname.slice(1) : h === 'youtube.com' ? u.searchParams.get('v') || /^\/(?:shorts|live)\/([^/]+)/.exec(u.pathname)?.[1] : ''; return ID.test(id || '') ? id : null; } catch { return null; }
  }
  const link = v => { const id = parseId(typeof v === 'string' ? v : v?.videoId); return id && 'https://www.youtube.com/watch?v=' + id; };
  AG.video = { availability, best, parseId, link, kind: v => KIND[v?.version] || 'Video', label: v => LABEL[availability(v)] };
  if (typeof module !== 'undefined') module.exports = AG.video;
})(typeof window !== 'undefined' ? window : globalThis);
