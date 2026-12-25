// Every role and omen, described for the person holding the phone.

export const ROLES = {
  warden: { name: 'Warden', side: 'vigil', about: 'You know nobody’s secret. Remember who was on guard when a window breaks.' },
  glazier: { name: 'The Glazier', side: 'vigil', about: 'You cut every pane in this chapel, and you see through people too. Steer the others quietly, because the Breaker is looking for you.' },
  apprentice: { name: 'The Apprentice', side: 'vigil', about: 'You know your master’s handiwork when you see it.' },
  thorn: { name: 'Thorn', side: 'thorns', about: 'Smile, get yourself sent on guard, and break the glass.' },
  breaker: { name: 'The Breaker', side: 'thorns', about: 'If three windows hold, you get one swing of the hammer. Name the Glazier and the Thorns still win.' },
  forger: { name: 'The Forger', side: 'thorns', about: 'Your copies are perfect. The Apprentice can’t tell your work from the Glazier’s.' },
  shroud: { name: 'The Shroud', side: 'thorns', about: 'Nobody sees through the veil. The Glazier doesn’t know about you.' },
  splinter: { name: 'The Splinter', side: 'thorns', about: 'You broke off alone. You don’t know the other Thorns and they don’t know you, but the Glazier can see you.' },
};
export const SIDES = { vigil: 'The Vigil', thorns: 'The Thorns' };

export const SETUP = [
  ['apprentice', 'The Apprentice', 'A loyal player who knows who the Glazier is.'],
  ['forger', 'The Forger', 'A Thorn who looks like the Glazier to the Apprentice.'],
  ['shroud', 'The Shroud', 'A Thorn the Glazier can’t see.'],
  ['splinter', 'The Splinter', 'A Thorn who doesn’t know the other Thorns. Helps the Vigil.'],
  ['lantern', 'The lantern', 'Lets one player at a time check whose side someone is on. Best with 7 or more.'],
  ['omens', 'Omens', 'From the second window on, each night can bend one rule.'],
];

export const OMENS = {
  quiet: ['A quiet night', 'Nothing strange tonight.'],
  incense: ['Thick incense', 'You’ll see how many voted each way, but not who.'],
  longNight: ['A long night', 'The guard is one person bigger tonight.'],
  thickGlass: ['Thick glass', 'It takes two blows to break this window.'],
  fewCandles: ['Few candles', 'Only three candles tonight.'],
  leaderStays: ['The leader stays behind', 'Whoever picks the guard can’t be in it.'],
};

export const ENDINGS = {
  glazierSafe: { side: 'vigil', title: 'The Vigil wins', name: 'Dawn', how: 'Three windows hold and the Glazier stays hidden.' },
  glazierFound: { side: 'thorns', title: 'The Thorns win', name: 'The hammer', how: 'Three windows hold, but the Breaker finds the Glazier.' },
  threeBroken: { side: 'thorns', title: 'The Thorns win', name: 'The briars', how: 'Three windows are broken.' },
  noCandles: { side: 'thorns', title: 'The Thorns win', name: 'The last candle', how: 'Every candle goes out before anyone agrees on a guard.' },
};

export const RULES = `
  <p>You’re guarding a chapel through its longest nights. Five stained-glass windows keep the dark out, and some of you are Thorns in disguise.</p>
  <h3>How to win</h3>
  <p><b>The Vigil</b> wins when three windows hold and the Glazier stays hidden.</p>
  <p><b>The Thorns</b> win by breaking three windows, by letting the candles run out, or by naming the Glazier at the end.</p>
  <h3>Each night</h3>
  <ul>
    <li>The leader picks a guard for the next window. The number under it is how many go.</li>
    <li>Everyone votes. More than half must agree. A tie means no.</li>
    <li>If the guard is turned down, a candle goes out and the next player leads. When all five are out, the Thorns win.</li>
    <li>If the guard goes, each person in it secretly guards or breaks the window. The Vigil can only guard. One blow breaks it.</li>
    <li>With seven or more players, the fourth window takes two blows to break.</li>
  </ul>
  <h3>The last blow</h3>
  <p>Once three windows hold, the Thorns show themselves. They talk it over, then the Breaker names one person as the Glazier. If that’s right, the Thorns steal the win.</p>
  <h3>The lantern, if it’s switched on</h3>
  <p>One player starts with it. After the second, third and fourth windows, whoever holds it picks someone and secretly sees whether they’re with the Vigil or the Thorns.</p>
  <p>Everyone sees who was picked, but not the answer. The holder can tell the truth or lie about it. The lantern then passes to the person who was checked, and nobody can be checked once they’ve held it.</p>
  <h3>Talk</h3>
  <p>Say anything you like, true or not. Never show anyone your card.</p>`;
