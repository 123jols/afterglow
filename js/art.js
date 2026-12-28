// Drawn parts of Afterglow: icons, the clock's digits and the words for the five demo songs.
window.AG = window.AG || {};
(() => {
const iconPaths={
 search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.4"/><path d="m4 18 5-5 3 3 4-5 5 6"/>',
 focus:'<path d="M3 9V6a3 3 0 0 1 3-3h3m6 0h3a3 3 0 0 1 3 3v3m0 6v3a3 3 0 0 1-3 3h-3m-6 0H6a3 3 0 0 1-3-3v-3"/><circle cx="12" cy="12" r="3"/>',
 full:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/>',
 shrink:'<path d="M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',down:'<path d="m6 9 6 6 6-6"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',
 heart:'<path d="M20.5 5.8C18 3.2 14.3 4 12 6.7 9.7 4 6 3.2 3.5 5.8.5 9.1 2.5 13.2 5 15.5L12 21l7-5.5c2.5-2.3 4.5-6.4 1.5-9.7Z"/>',
 shuffle:'<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3.3-1.4 4.6-3.1M14.4 9c1.1-1.8 2.5-3 4-3H21m-3-3 3 3-3 3"/>',
 repeat:'<path d="m16 2 3 3-3 3M19 5H7a4 4 0 0 0-4 4v3m5 10-3-3 3-3m-3 3h12a4 4 0 0 0 4-4v-3"/>',
 play:'<path fill="currentColor" d="M6.8 4.7q0-2 1.8-.9L20 11.1q1.5.9 0 1.8L8.6 20.2q-1.8 1.1-1.8-.9Z"/>',
 pause:'<path stroke-width="5" d="M8 5v14M16 5v14"/>',
 next:'<path fill="currentColor" d="M5 5v14l11-7Z"/><path stroke-width="3" d="M18 5v14"/>',
 mic:'<g transform="rotate(37 12 12)"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4"/></g>',
 queue:'<path d="M3 5h18M3 11h11M3 17h9"/><path fill="currentColor" d="m16 14 5 3-5 3Z"/>',
 sound:'<path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor"/><path d="M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>',
 more:'<path stroke-width="3" d="M5 12h.01M12 12h.01M19 12h.01"/>',
 pip:'<path d="M21 10V7a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h4"/><rect x="13" y="13" width="9" height="7" rx="2" fill="currentColor"/>',
 grip:'<path d="M5 9h14M5 15h14"/>',
 film:'<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor"/><path d="m16 10 5 5m0-5-5 5"/>'
};
iconPaths.prev='<g transform="translate(24 0) scale(-1 1)">'+iconPaths.next+'</g>';
const nums=[
'M32 4Q58 4 58 35V65Q58 96 32 96T6 65V35Q6 4 32 4Z',
'M12 23 34 5V95',
'M7 29C7 -5 58 -5 58 26C58 43 45 51 6 95H59',
'M7 25C9 -3 56 -3 56 24Q56 48 31 48H25M31 48C69 48 67 96 32 96Q8 96 5 74',
'M48 95V5H44L4 69H62',
'M55 5H13L9 48C24 32 60 35 59 66C59 103 11 105 5 76',
'M55 21C47 -6 6 -3 6 46V64C6 107 59 105 59 67C59 31 12 30 6 61',
'M4 5H59L20 95',
'M32 4C1 4 0 47 32 47C65 47 63 4 32 4ZM32 47C-4 47 -4 96 32 96C68 96 68 47 32 47Z',
'M10 79C19 106 59 103 59 53V36C59 -7 6 -5 6 33C6 69 53 70 59 39'];
const poems=[
['We took the long way home','Past the last open diner','Windows down on the climb','The city turned to embers','I let the engine go quiet','You traced the roads in gold','We stayed until the lights went out','Then took the long way home'],
['The water caught fire','A long gold line to the shore','I held my breath','And let the summer in','The tide took the rest'],
['A blue hush on the lake','Even the pines stood still','I watched the moon rise twice','Once above the ridge','Once beneath my feet'],
['One more stop before the dawn','A hum beneath the pink lights','An old map in the glovebox','No ink where we were going','So we drove'],
['Rain drew rivers on the glass','A hundred little races','Every town a passing glow','I missed my stop again','Just to hear the rain']
];
AG.art = { iconPaths, nums, poems };
})();
