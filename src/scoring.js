// src/scoring.js
// Pure functions (no database) for matching driver names and scoring picks,
// following Superbru's F1 predictor rules.

export const POINTS = {
  finisher   : 1,    // picked driver finishes in the top 10, any position
  podiumExact: 1,    // extra: exactly the right position, 1st-3rd
  otherExact : 0.5,  // extra: exactly the right position, 4th-10th
  podiumBonus: 2,    // all three podium finishers picked, any order
  pole       : 1,    // driver who starts at the front of the grid
  fastestLap : 1,
  sprintTeam : 3,    // team scoring the most points in the sprint
  earlyBru   : 2,    // picks in before qualifying, unchanged afterwards
};

const normalise = name => String(name || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')  // Hülkenberg → Hulkenberg
  .toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

// Driver number for a name written by the model, or null. Tries the full name,
// then a surname that only one driver has.
export function matchDriver(name, drivers) {
  const wanted = normalise(name);
  if (!wanted) return null;

  const full = drivers.find(d => normalise(`${d.first_name} ${d.last_name}`) === wanted);
  if (full) return full.driver_number;

  const bySurname = drivers.filter(d => {
    const last = normalise(d.last_name);
    return last && (wanted === last || wanted.endsWith(` ${last}`));
  });
  return bySurname.length === 1 ? bySurname[0].driver_number : null;
}

// The team name from `teams` that the model meant, or null.
export function matchTeam(name, teams) {
  const wanted = normalise(name);
  if (!wanted) return null;
  return teams.find(t => normalise(t) === wanted)
    ?? teams.find(t => normalise(t).includes(wanted) || wanted.includes(normalise(t)))
    ?? null;
}

const single = (pick, actual, value) => {
  if (actual == null) return { pick, actual: null, status: 'pending', points: 0 };
  const hit = pick === actual;
  return { pick, actual, status: hit ? 'exact' : 'miss', points: hit ? value : 0 };
};

export const scoreSprint = (pick, winner) => single(pick, winner, POINTS.sprintTeam);

// picks:  { pole, top10: [driver numbers], fastestLap }
// actual: same shape; null / empty where that result hasn't been imported yet.
// early:  true if the picks were locked before qualifying started.
export function scoreRace(picks, actual, early) {
  const known = actual.top10.length > 0;

  const top10 = picks.top10.map((pick, i) => {
    const position = i + 1;
    if (!known) return { position, pick, actual: null, status: 'pending', points: 0 };

    const exact = actual.top10[i] === pick;
    const scored = actual.top10.includes(pick);
    const points = !scored ? 0
      : POINTS.finisher + (exact ? (position <= 3 ? POINTS.podiumExact : POINTS.otherExact) : 0);
    const status = exact ? 'exact' : scored ? 'close' : 'miss';
    return { position, pick, actual: actual.top10[i] ?? null, status, points };
  });

  const podium = actual.top10.slice(0, 3);
  const gotPodium = podium.length === 3 && podium.every(d => picks.top10.slice(0, 3).includes(d));
  const podiumBonus = {
    status: !known ? 'pending' : gotPodium ? 'exact' : 'miss',
    points: gotPodium ? POINTS.podiumBonus : 0,
  };

  const pole = single(picks.pole, actual.pole, POINTS.pole);
  const fastestLap = single(picks.fastestLap, actual.fastestLap, POINTS.fastestLap);
  const earlyBru = { status: early ? 'exact' : 'miss', points: early ? POINTS.earlyBru : 0 };
  const all = [earlyBru, pole, ...top10, podiumBonus, fastestLap];

  return {
    earlyBru,
    pole,
    top10,
    podiumBonus,
    fastestLap,
    points  : all.reduce((sum, e) => sum + e.points, 0),
    complete: all.every(e => e.status !== 'pending'),
  };
}
