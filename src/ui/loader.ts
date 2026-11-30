/**
 * The loading screen from index.html. It shows before any script runs (while the bundle downloads); the
 * startup steps in main.ts then advance its bar. Their work is synchronous, so each step waits for the
 * browser to paint the bar before it starts.
 */
const root = document.getElementById('loader');
const bar = root?.querySelector<HTMLElement>('.ld-bar i');
const label = root?.querySelector<HTMLElement>('.ld-step');

/** How long each startup step took, in ms (`__app.loadTimes` in the console). */
export const loadTimes: Record<string, number> = {};
let step = '';
let stepStart = 0;

export function setLoadProgress(fraction: number) {
  if (!bar || !root) return;
  bar.style.animation = 'none'; // the creep that covers the download
  bar.style.transform = `scaleX(${fraction})`;
  root.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
}

/** Start a step: show its name and where the bar is (0–1), then wait for that to be painted. */
export async function loadStep(name: string, progress: number) {
  endStep();
  step = name;
  stepStart = performance.now();
  if (label) label.textContent = `${name}…`;
  setLoadProgress(progress);
  await nextPaint();
}

/** Fill the bar and fade the loading screen out. */
export function loadDone() {
  endStep();
  loadTimes.total = Math.round(performance.now());
  setLoadProgress(1);
  root?.classList.add('done');
  setTimeout(() => root?.remove(), 400);
}

function endStep() {
  if (step) loadTimes[step] = Math.round(performance.now() - stepStart);
  step = '';
}

/** Resolves once the browser has painted, or after 100 ms (a hidden tab paints nothing but should still load). */
function nextPaint() {
  return new Promise<void>((resolve) => {
    const fallback = setTimeout(resolve, 100);
    requestAnimationFrame(() =>
      setTimeout(() => {
        clearTimeout(fallback);
        resolve();
      }, 0),
    );
  });
}
