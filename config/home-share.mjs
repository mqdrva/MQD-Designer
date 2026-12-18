const localCalendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});
const dayMs = 86_400_000;
const after = (date, days = 1) => date + days * dayMs;
const weekday = date => new Date(date).getUTCDay();

function nthWeekday(firstOfMonth, dayOfWeek, occurrence) {
  return after(firstOfMonth, (dayOfWeek - weekday(firstOfMonth) + 7) % 7 + (occurrence - 1) * 7);
}

// Gregorian computus (Meeus/Jones/Butcher), returns the civil date of Easter Sunday.
function easterSunday(year) {
  const goldenYear = year % 19;
  const century = Math.floor(year / 100);
  const centuryYear = year % 100;
  const leapCenturies = Math.floor(century / 4);
  const skippedCenturies = century % 4;
  const moonCorrection = Math.floor((century + 8) / 25);
  const solarCorrection = Math.floor((century - moonCorrection + 1) / 3);
  const epact = (19 * goldenYear + century - leapCenturies - solarCorrection + 15) % 30;
  const weekdayCorrection = (32 + 2 * skippedCenturies + 2 * Math.floor(centuryYear / 4) - epact - centuryYear % 4) % 7;
  const lateMoon = Math.floor((goldenYear + 11 * epact + 22 * weekdayCorrection) / 451);
  const date = epact + weekdayCorrection - 7 * lateMoon + 114;
  return Date.UTC(year, Math.floor(date / 31) - 1, date % 31 + 1);
}

function localDate(now) {
  const parts = Object.fromEntries(localCalendar.formatToParts(now)
    .filter(part => part.type !== 'literal')
    .map(part => [part.type, Number(part.value)]));
  return { year: parts.year, today: Date.UTC(parts.year, parts.month - 1, parts.day) };
}

const ornaments = {
  christmas: 'a velvet Santa hat and wrapped Christmas lights',
  'new-years': 'gold fireworks and confetti',
  'martin-luther-king-jr-day': 'a white dove and olive branch',
  'valentines-day': 'a red satin heart ribbon',
  'black-history-month': 'a green, black, and gold woven ribbon',
  'st-patricks-day': 'an emerald shamrock',
  easter: 'a decorated Easter egg',
  'spring-blossoms': 'a sprig of pink spring blossoms',
  'mothers-day': 'a red rose',
  'memorial-day': 'a scarlet poppy and navy ribbon',
  'fathers-day': 'a navy necktie',
  juneteenth: 'a white star and a radiating burst over a blue horizon',
  'independence-day': 'blue and white fireworks',
  summer: 'turquoise sunglasses',
  'back-to-school': 'a yellow pencil',
  'labor-day': 'a yellow hard hat',
  halloween: 'a glowing pumpkin and a spider web',
  'veterans-day': 'a blue ribbon with white stars',
  thanksgiving: 'amber leaves and a pumpkin',
  'black-friday': 'a black price tag with a gold eyelet',
};

export function homepageSeason(now = new Date()) {
  const { year, today } = localDate(now);
  const date = (month, day) => Date.UTC(year, month - 1, day);
  const mlk = nthWeekday(date(1, 1), 1, 3);
  const mothersDay = nthWeekday(date(5, 1), 0, 2);
  const memorialDay = after(date(5, 31), -((weekday(date(5, 31)) + 6) % 7));
  const fathersDay = nthWeekday(date(6, 1), 0, 3);
  const laborDay = nthWeekday(date(9, 1), 1, 1);
  const thanksgiving = nthWeekday(date(11, 1), 4, 4);
  const easter = easterSunday(year);

  // Keep both overlapping occasions visible in the annual rotation.
  if (today === date(6, 19)) return 'juneteenth';
  if (today >= Math.max(date(3, 18), after(easter, -6)) && today <= easter) return 'easter';

  const starts = [
    [date(1, 1), 'new-years'],
    [after(mlk, -6), 'martin-luther-king-jr-day'],
    [date(2, 1), 'black-history-month'],
    [date(2, 8), 'valentines-day'],
    [date(2, 15), 'black-history-month'],
    [date(3, 1), 'st-patricks-day'],
    [date(3, 18), 'spring-blossoms'],
    [date(5, 1), 'mothers-day'],
    [after(mothersDay), 'memorial-day'],
    [after(memorialDay), 'fathers-day'],
    [Math.max(date(6, 19), after(fathersDay)), 'juneteenth'],
    [date(6, 28), 'independence-day'],
    [date(7, 5), 'summer'],
    [date(8, 1), 'back-to-school'],
    [date(9, 1), 'labor-day'],
    [after(laborDay), 'summer'],
    [date(10, 1), 'halloween'],
    [date(11, 1), 'veterans-day'],
    [date(11, 12), 'thanksgiving'],
    [after(thanksgiving), 'black-friday'],
    [after(thanksgiving, 2), 'christmas'],
    [date(12, 26), 'new-years'],
  ];
  return starts.findLast(([start]) => start <= today)[1];
}

const defaultImage = '<meta property="og:image" content="https://mymerchnow.app/assets/brand-logo.png">';

export function homeShareHTML(html, now = new Date()) {
  // A future landing-page metadata change should never make the homepage unavailable.
  if (!html.includes(defaultImage) || html.includes('name="twitter:image"')) return html;
  const season = homepageSeason(now);
  const image = `https://mymerchnow.app/assets/seasonal-share/v1/${season}.jpg`;
  const alt = `Brushed red Morales M with ${ornaments[season]}`;
  const tags = [
    `<meta property="og:image" content="${image}">`,
    '<meta property="og:image:type" content="image/jpeg">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${alt}">`,
    `<meta name="twitter:image" content="${image}">`,
    `<meta name="twitter:image:alt" content="${alt}">`,
  ].join('\n');
  return html.replace(defaultImage, tags);
}
