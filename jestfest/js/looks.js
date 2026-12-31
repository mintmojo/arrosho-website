// Which cat and which mouth each player has.
//
// Players may pick one on their phone; the relay keeps the pick on the player
// (`p.looks`) and makes sure no two people hold the same one. Everybody else
// gets their usual one. Worked out the same way on every screen, so the TV
// and the phones always agree.

/**
 * @param {any[]} players  in seat order
 * @param {string} kind    'cat' or 'mouth'
 * @param {string[]} ids   every choice there is
 * @param {(seat: number) => number} usual  the choice a seat gets without picking
 * @returns {number[]} one index into `ids` per seat
 */
export function deal(players, kind, ids, usual) {
  const out = players.map((p) => ids.indexOf(p.looks && p.looks[kind]));
  const picked = new Set(out.filter((n) => n >= 0));
  const used = ids.map(() => 0);
  const moved = [];
  out.forEach((n, seat) => {
    if (n < 0) {
      n = usual(seat);
      if (picked.has(n)) { moved.push(seat); return; } // somebody picked theirs
      out[seat] = n;
    }
    used[n] += 1;
  });
  for (const seat of moved) {
    let best = usual(seat);
    for (let k = 0; k < ids.length; k++) {
      const n = usual(seat + k + players.length);
      if (used[n] < used[best]) best = n;
    }
    out[seat] = best;
    used[best] += 1;
  }
  return out;
}

/** Who has already picked each choice: id -> player. */
export function pickedBy(players, kind) {
  return new Map(players.filter((p) => p.looks && p.looks[kind]).map((p) => [p.looks[kind], p]));
}
