// Date labels. Dates are 'YYYY-MM-DD'; noon avoids timezone day-slips.
const at = (d) => new Date(`${d}T12:00`);

export const shortDate = (d) => at(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export const longDate = (d) =>
  at(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

// "Mar 26 ’25", for the flight list.
export const listDate = (d) => `${shortDate(d)} ’${d.slice(2, 4)}`;
