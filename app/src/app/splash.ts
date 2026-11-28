// Removes the splash from index.html once the app is ready,
// but not before the intro animation has had time to play.
const MIN_MS = 1700;
let done = false;

export function hideSplash() {
  if (done) return;
  done = true;
  const el = document.getElementById("splash");
  if (!el) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = reduced ? 0 : Math.max(0, MIN_MS - performance.now());
  setTimeout(() => {
    el.classList.add("hide");
    setTimeout(() => el.remove(), 500);
  }, wait);
}
