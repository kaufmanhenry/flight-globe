// Every element the app touches, looked up once.
const $ = (id) => document.getElementById(id);

export const appEl = $('app');
export const starsEl = $('stars');
export const hudEl = $('hud');
export const canvas = $('globe');
export const plannedCanvas = $('planned-arcs'); // 2D overlay: pulses, home halo, dashed arcs
export const tooltip = $('airport-info');

// HUD
export const statsEl = $('stats');
export const heroMilesEl = $('hero-miles');
export const insightsBtn = $('insights-toggle');
export const listBtn = $('list-toggle');
export const insightsEl = $('insights');
export const listEl = $('flight-list');

// Controls
export const controlsEl = $('controls');
export const colorModesEl = $('color-modes');
export const colorKeyEl = $('color-key');
export const yearsEl = $('years');
export const airlinesEl = $('airlines');
export const showAllBtn = $('show-all');
export const spinBtn = $('spin-toggle');
export const upcomingBtn = $('upcoming-toggle');

// Mobile filters sheet
export const filtersToggle = $('filters-toggle');
export const sheetBackdrop = $('sheet-backdrop');
