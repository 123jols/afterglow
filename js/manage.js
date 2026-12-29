// The private page of the owner. The server serves it only after a sign-in; opened as a file it manages this browser's own library.
(async () => {
  'use strict';
  const place = document.getElementById('manage'), asked = /^#edit\/([\w-]{1,80})$/.exec(location.hash)?.[1];
  if (asked) { AG.studio.edit(asked); history.replaceState(null, '', location.pathname); }
  await AG.studio.mount(place);
  if (AG.library.mode === 'server') {
    const out = Object.assign(document.createElement('button'), { type: 'button', className: 'st-btn', textContent: 'Sign out' });
    out.onclick = async () => { out.disabled = true; try { await fetch('api/session', { method: 'DELETE', headers: { 'X-Afterglow': '1' } }); location.replace('./'); } catch { out.disabled = false; out.textContent = 'Try again'; } };
    place.querySelector('.st-top').append(out);
  }
})();
