// Removes the splash from index.html once the app is ready AND the intro
// animation has fully played (timed from when it actually started, so slow
// phones still see the whole thing), then holds briefly before fading out.
const HOLD_MS = 350; // pause on the finished logo
const MAX_WAIT_MS = 4000; // never keep people waiting longer than this
let done = false;

export function hideSplash() {
  if (done) return;
  done = true;
  const el = document.getElementById("splash");
  if (!el) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // every intro animation that has an end (the looping loading bar is ignored)
  const intro = reduced
    ? []
    : el.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations !== Infinity);
  const played = Promise.all(intro.map((a) => a.finished.catch(() => undefined)));
  const cap = new Promise((r) => setTimeout(r, MAX_WAIT_MS));

  void Promise.race([played, cap]).then(() =>
    setTimeout(
      () => {
        el.classList.add("hide");
        setTimeout(() => el.remove(), 350);
      },
      reduced ? 0 : HOLD_MS,
    ),
  );
}
