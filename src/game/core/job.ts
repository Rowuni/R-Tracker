/** Travail long, découpé en étapes : entre deux, l'écran peut se redessiner. */
export type Job<T = void> = Generator<void, T, void>;

/** Tout d'un coup. */
export function finish<T>(job: Job<T>): T {
  for (;;) {
    const step = job.next();
    if (step.done) return step.value;
  }
}

/** Avance pendant `budget` millisecondes au plus ; vrai quand c'est terminé. */
export function advance(job: Job, budget: number): boolean {
  const until = performance.now() + budget;
  do if (job.next().done) return true;
  while (performance.now() < until);
  return false;
}

/** Rend la main à la page toutes les `slice` millisecondes ; `alive` faux : on abandonne. */
export async function spread(job: Job, alive: () => boolean, slice = 24): Promise<boolean> {
  while (alive()) {
    if (advance(job, slice)) return true;
    await new Promise((done) => setTimeout(done, 0));
  }
  return false;
}
