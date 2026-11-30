// The food wheel: every recipe title on a drum, like the iOS picker. The row in the band
// faces the reader; the rows above and below turn away round a cylinder. It goes all the
// way round, so a spin can run on past the end of the list.
const recipes = JSON.parse(document.getElementById('recipe-data').textContent);
const dialog = document.querySelector('.wheel');
const drum = dialog.querySelector('.drum');
const go = dialog.querySelector('.go');
const still = matchMedia('(prefers-reduced-motion: reduce)');

const N = recipes.length;
const STEP = 20; // degrees between one row and the next
const EYE = 450; // px from the eye to the front of the drum; nearer makes the far rows smaller
const RAD = Math.PI / 180;
const mod = (n, m) => ((n % m) + m) % m;
const outCubic = (t) => 1 - (1 - t) ** 3;
const outQuart = (t) => 1 - (1 - t) ** 4;

// Ten rows fill the half of the drum that shows, so a shorter list is repeated.
// Only the first copy is read out; the repeats are for the eye.
const rows = [];
for (let i = 0; i < N * Math.ceil(10 / N); i++) {
  const row = document.createElement('div');
  row.className = 'row';
  if (i < N) {
    row.id = `wheel-${i}`;
    row.role = 'option';
  } else {
    row.ariaHidden = 'true';
  }
  ['en', 'zh'].forEach((key, k) => {
    const span = document.createElement('span');
    span.className = key;
    span.lang = k ? 'zh-Hant' : 'en';
    span.textContent = recipes[i % N].title[k];
    row.append(span);
  });
  rows.push(row);
}
drum.append(...rows);

// A spin never lands on the recipe it started from, so the drum starts on any of them.
let pos = Math.floor(Math.random() * N); // the row in the band; a fraction while the drum is between rows
let aim = pos; // the row the drum is heading for
let rowHeight = 0;
let radius = 0;
let raf = 0;

// How much smaller a row looks for being further away, and how far from the band it sits.
// Each row is shrunk whole, not drawn in true perspective, which would slant its letters.
const shrink = (angle) => EYE / (EYE + radius * (1 - Math.cos(angle * RAD)));
const drop = (off) => shrink(off * STEP) * radius * Math.sin(off * STEP * RAD);

function draw() {
  rows.forEach((row, i) => {
    let off = mod(i - pos, rows.length);
    if (off > rows.length / 2) off -= rows.length;
    const angle = off * STEP;
    if (Math.abs(angle) >= 90) {
      row.style.opacity = 0;
      return;
    }
    row.style.transform = `scale(${shrink(angle)}) rotateX(${-angle}deg) translateZ(${radius}px)`;
    // Dimmer the further round it has turned; only the row in the band is at full strength.
    row.style.opacity = Math.cos(angle * RAD) ** 1.2 * (0.5 + 0.5 * Math.max(0, 1 - Math.abs(off)));
  });
  go.href = `${recipes[mod(Math.round(pos), N)].slug}.html`;
}

// Tells a screen reader which recipe the drum came to rest on.
function settle() {
  const at = mod(Math.round(pos), N);
  drum.setAttribute('aria-activedescendant', rows[at].id);
  for (let i = 0; i < N; i++) rows[i].ariaSelected = String(i === at);
}

function glide(to, ms, ease = outCubic) {
  cancelAnimationFrame(raf);
  aim = to;
  const from = pos;
  const start = performance.now();
  const frame = (now) => {
    const t = still.matches ? 1 : Math.min(1, (now - start) / ms);
    pos = from + (to - from) * ease(t);
    draw();
    if (t < 1) raf = requestAnimationFrame(frame);
    else settle();
  };
  frame(start);
}

// On to a recipe other than the one showing, by at least twenty rows so it reads as a spin.
function spin() {
  const from = Math.round(pos);
  let travel = N > 1 ? 1 + Math.floor(Math.random() * (N - 1)) : 0;
  while (travel < 20) travel += N;
  glide(from + travel, 2600, outQuart);
}

document.querySelector('.wheel-open').addEventListener('click', () => {
  dialog.showModal();
  // One size for every row, small enough that the longest title fits the drum.
  drum.style.fontSize = '';
  const widest = Math.max(...rows.map((row) => row.scrollWidth));
  const size = parseFloat(getComputedStyle(drum).fontSize);
  const room = rows[0].clientWidth;
  if (widest > room) drum.style.fontSize = `${Math.max(12, (size * (room - 1)) / widest)}px`;
  rowHeight = rows[0].offsetHeight;
  radius = rowHeight / 2 / Math.tan((STEP / 2) * RAD);
  spin();
});
dialog.querySelector('.spin').addEventListener('click', spin);
dialog.querySelector('.wheel-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => cancelAnimationFrame(raf));

// A press that starts and ends outside the panel closes it. A drag that only ends there does not.
let pressedOutside = false;
dialog.addEventListener('pointerdown', (e) => (pressedOutside = e.target === dialog));
dialog.addEventListener('click', (e) => {
  if (e.target === dialog && pressedOutside) dialog.close();
});

// Finger or mouse: the drum follows the pointer, keeps its speed when let go, and stops on a row.
let drag = null;
drum.addEventListener('pointerdown', (e) => {
  cancelAnimationFrame(raf);
  drum.setPointerCapture(e.pointerId);
  drag = { y: e.clientY, time: e.timeStamp, speed: 0, moved: 0 };
});
drum.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dy = e.clientY - drag.y;
  const dt = e.timeStamp - drag.time;
  if (dt > 0) drag.speed = 0.7 * (-dy / rowHeight / dt) + 0.3 * drag.speed; // rows a millisecond
  drag.y = e.clientY;
  drag.time = e.timeStamp;
  drag.moved += Math.abs(dy);
  pos -= dy / rowHeight;
  draw();
});
drum.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const { time, speed, moved } = drag;
  drag = null;
  if (moved < 5) {
    // A tap on a row brings that row to the band.
    const box = drum.getBoundingClientRect();
    const y = e.clientY - box.top - box.height / 2;
    let off = 0;
    for (let i = -4; i <= 4; i++) if (Math.abs(drop(i) - y) < Math.abs(drop(off) - y)) off = i;
    glide(Math.round(pos) + off, 300);
    return;
  }
  // A finger that stopped before lifting throws nothing.
  const thrown = e.timeStamp - time < 80 && Math.abs(speed) > 0.002 ? speed : 0;
  glide(Math.round(pos + thrown * 300), thrown ? 900 : 250);
});
drum.addEventListener('pointercancel', () => {
  if (!drag) return;
  drag = null;
  glide(Math.round(pos), 250);
});

let wheelRest = 0;
drum.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    pos += e.deltaY / rowHeight;
    draw();
    clearTimeout(wheelRest);
    wheelRest = setTimeout(() => glide(Math.round(pos), 250), 120);
  },
  { passive: false },
);

drum.addEventListener('keydown', (e) => {
  const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (step) {
    e.preventDefault();
    glide(aim + step, 150);
  } else if (e.key === 'Enter') {
    go.click();
  }
});
