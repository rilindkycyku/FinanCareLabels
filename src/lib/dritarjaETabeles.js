// Tabela e virtualizuar me rreshta me lartësi të ndryshme (emrat e gjatë thyhen në disa rreshta).

/** Pozita e çdo rreshti: pozitat[i] = fillimi i rreshtit i, pozitat[n] = lartësia e plotë. */
export const pozitatERreshtave = (rreshtat, matur, baza) => {
  const pozitat = [0];
  for (let i = 0; i < rreshtat.length; i++) pozitat.push(pozitat[i] + (matur.get(rreshtat[i].nr) ?? baza));
  return pozitat;
};

/** Rreshtat [fillimi, fundi) që duken mes "lart" dhe "lart + lartesia", me "shtese" rreshta sipër e poshtë. */
export const dritarjaERreshtave = (pozitat, lart, lartesia, shtese) => {
  const n = pozitat.length - 1;
  // Rreshti i fundit që nis në ose para y.
  const rreshtiTe = (y) => {
    let a = 0;
    let b = Math.max(0, n - 1);
    while (a < b) {
      const m = Math.ceil((a + b) / 2);
      if (pozitat[m] <= y) a = m;
      else b = m - 1;
    }
    return a;
  };
  return { fillimi: Math.max(0, rreshtiTe(lart) - shtese), fundi: Math.min(n, rreshtiTe(lart + lartesia) + 1 + shtese) };
};
