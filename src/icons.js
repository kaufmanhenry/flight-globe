// One icon set: 12×12 viewBox, drawn in currentColor, sized by CSS (.ic). Drawn
// rather than ▾/▴/⏸/▶ glyphs, which differ in size between characters and
// fonts (and render as emoji on some platforms).
export const ICON = {
  chevron:
    '<svg class="ic ic-chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pause:
    '<svg class="ic" viewBox="0 0 12 12" aria-hidden="true"><rect x="2.5" y="2" width="2.4" height="8" rx="0.6" fill="currentColor"/><rect x="7.1" y="2" width="2.4" height="8" rx="0.6" fill="currentColor"/></svg>',
  play: '<svg class="ic" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 2.2v7.6a.6.6 0 0 0 .9.5l6-3.8a.6.6 0 0 0 0-1l-6-3.8a.6.6 0 0 0-.9.5Z" fill="currentColor"/></svg>',
};
