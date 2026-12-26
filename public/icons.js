// The signs on the dock. Solid shapes with one cut-out each, so they still read
// at arm's length and in a dark room.
const icon = (d, extra = '') => `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${d}"/>${extra}</svg>`;
const line = (d) => `<path class="l" d="${d}"/>`;

export const ICONS = {
  // a window with its shutters ajar
  card: icon('M16 2.6c5.6 3.6 9 8 9 13.4v13H7V16C7 10.6 10.4 6.2 16 2.6Zm-1.3 5.3C11.7 10.3 10 13 10 16v10h4.7Zm2.6 0V26H22V16c0-3-1.7-5.7-4.7-8.1Z'),
  // a tally of votes
  votes: icon('M7.5 3.5h17a2 2 0 0 1 2 2v21a2 2 0 0 1-2 2h-17a2 2 0 0 1-2-2v-21a2 2 0 0 1 2-2Zm6.9 5.3-3.1 3.1-1.3-1.3-1.7 1.7 3 3 4.8-4.8Zm3.1 1.5v2.6h6v-2.6Zm-3.1 7.5-3.1 3.1-1.3-1.3-1.7 1.7 3 3 4.8-4.8Zm3.1 1.5v2.6h6v-2.6Z'),
  // an open book
  rules: icon('M3 6.2c4.7-1.5 8.9-1 12 1.3v19c-3.1-2-7.3-2.4-12-1.2ZM29 6.2c-4.7-1.5-8.9-1-12 1.3v19c3.1-2 7.3-2.4 12-1.2Z'),
  sound: icon('M5 12.3v7.4h4.6L16 25.4V6.6L9.6 12.3Z', line('M20 11.7a6 6 0 0 1 0 8.6M23.6 8a11.3 11.3 0 0 1 0 16')),
  mute: icon('M5 12.3v7.4h4.6L16 25.4V6.6L9.6 12.3Z', line('m20.5 12.5 7 7m0-7-7 7')),
  // three sliders
  settings: icon('M10 5.3a3.7 3.7 0 1 1 0 7.4 3.7 3.7 0 0 1 0-7.4Zm12 7a3.7 3.7 0 1 1 0 7.4 3.7 3.7 0 0 1 0-7.4Zm-9 7a3.7 3.7 0 1 1 0 7.4 3.7 3.7 0 0 1 0-7.4Z', line('M4.5 9h23M4.5 16h23M4.5 23h23')),
  lantern: icon('M14.5 2h3a3.5 3.5 0 0 1 3.3 4.7L24 11H8l3.2-4.3A3.5 3.5 0 0 1 14.5 2Zm0 2.5a1 1 0 0 0-.95 1.3h4.900a1 1 0 0 0-.95-1.3ZM9 12.5h14v12H9Zm7 2.5c-1.6 2-2.4 3.3-2.4 4.6a2.4 2.4 0 0 0 4.8 0c0-1.3-.8-2.6-2.4-4.6ZM7.5 26h17v3h-17Z'),
  // two people, one of them arriving
  people: icon('M11.5 4.5a5.2 5.2 0 1 1 0 10.4 5.2 5.2 0 0 1 0-10.4ZM2 27.5c0-6.2 3.9-10.2 9.5-10.2S21 21.3 21 27.5Z', line('M25 9.5v9M20.5 14h9')),
  // the sun coming up
  endings: icon('M8.6 21.4a7.4 7.4 0 0 1 14.8 0Z', line('M16 4.6v5M6.1 9l3.3 3.3M25.9 9l-3.3 3.3M4 26.5h24')),
  leave: icon('M5 4h13v5h-3V7H8v18h7v-2h3v5H5Z', line('M13 16h13m-5-5.5 5.5 5.5-5.5 5.5')),
  screen: icon('M4 5h24a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 28 23H18.5v2.5H23V28H9v-2.5h4.5V23H4a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 4 5Zm1.5 3v12h21V8Z'),
  full: icon('M4 4h9v3.2H7.2V13H4Zm15 0h9v9h-3.2V7.2H19ZM4 19h3.2v5.8H13V28H4Zm20.8 0H28v9h-9v-3.2h5.8Z'),
  small: icon('M9.8 4H13v9H4V9.8h5.8Zm9.2 0h3.2v5.8H28V13h-9ZM4 19h9v9H9.8v-5.8H4Zm15 0h9v3.2h-5.8V28H19Z'),
  // the round table and its candle
  hall: icon('M16 3c2 2.6 3 4.300 3 6a3 3 0 0 1-6 0c0-1.700 1-3.400 3-6Zm-1.500 10h3v5h-3ZM16 19.500c7.200 0 13 1.900 13 4.250S23.200 28 16 28 3 26.100 3 23.750s5.800-4.250 13-4.250Z'),
  plain: icon('M4 5h24v5H4Zm0 8h11v14H4Zm14 0h10v3.500H18Zm0 5.250h10v3.500H18Zm0 5.250h10V27H18Z'),
  skip: icon('M5 6.5 16 16 5 25.5Zm11 0L27 16l-11 9.5Z'),
  invite: icon('M4 4h10v10H4Zm3 3v4h4V7Zm11-3h10v10H18Zm3 3v4h4V7ZM4 18h10v10H4Zm3 3v4h4v-4Zm11-3h4v4h-4Zm6 0h4v4h-4Zm-6 6h4v4h-4Zm6 0h4v4h-4Z'),
};
