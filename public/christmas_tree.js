(() => {
  const canvas = document.getElementById("snow-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) return;

  const params = new URLSearchParams(location.search);
  if (params.get("snow") === "0") return;

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (prefersReducedMotion) return;

  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  // Expose minimal debug info (handy for verification / troubleshooting)
  const __snowDebug = (window.__snowDebug = {
    enabled: true,
    frames: 0,
    flakes: 0,
    wind: 0,
    dpr: 1,
    w: 0,
    h: 0,
  });

  const DPR_MAX = 2;

  /** @type {number} */
  let w = 0;
  /** @type {number} */
  let h = 0;
  /** @type {number} */
  let dpr = 1;

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (min, max) => min + Math.random() * (max - min);

  const qualityFactor = (() => {
    const cores = navigator.hardwareConcurrency || 4;
    if (cores >= 12) return 1.2;
    if (cores >= 8) return 1.0;
    if (cores >= 4) return 0.85;
    return 0.7;
  })();

  const SPRITES = {
    far: null,
    mid: null,
    near: null,
  };

  function createFlakeSprite(radiusPx, blurPx) {
    const size = Math.ceil((radiusPx + blurPx) * 2 + 2);
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const c = off.getContext("2d");
    if (!c) return off;

    const cx = size / 2;
    const cy = size / 2;

    const g = c.createRadialGradient(cx, cy, 0, cx, cy, radiusPx + blurPx);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(
      radiusPx / (radiusPx + blurPx + 1e-6),
      "rgba(255,255,255,0.72)"
    );
    g.addColorStop(1, "rgba(255,255,255,0)");

    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, radiusPx + blurPx, 0, Math.PI * 2);
    c.fill();

    // tiny highlight for "crystal" feel
    c.globalCompositeOperation = "lighter";
    c.fillStyle = "rgba(255,255,255,0.32)";
    c.beginPath();
    c.arc(cx - radiusPx * 0.25, cy - radiusPx * 0.25, radiusPx * 0.55, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = "source-over";

    return off;
  }

  function ensureSprites() {
    SPRITES.far = createFlakeSprite(1.1 * dpr, 1.6 * dpr);
    SPRITES.mid = createFlakeSprite(1.7 * dpr, 2.2 * dpr);
    SPRITES.near = createFlakeSprite(2.6 * dpr, 3.4 * dpr);
  }

  /**
   * @typedef {{
   *  x:number, y:number,
   *  r:number, z:number,
   *  vy:number, drift:number,
   *  phase:number, phaseSpeed:number,
   *  alpha:number,
   *  wobbleAmp:number,
   *  stretch:number,
   *  layer:"far"|"mid"|"near"
   * }} Flake
   */

  /** @type {Flake[]} */
  let flakes = [];

  function computeTargetCount() {
    // density per CSS pixel^2
    const baseDensity = 0.00018;
    const base = Math.round(w * h * baseDensity * qualityFactor);
    return clamp(base, 240, 1100);
  }

  function pickLayer(z) {
    if (z < 0.42) return "far";
    if (z < 0.75) return "mid";
    return "near";
  }

  function spawnFlake(initial = false) {
    // Bias toward far flakes for a believable scene depth
    const z = Math.pow(Math.random(), 1.8); // 0..1, more small values
    const layer = pickLayer(z);

    // size in CSS px (will be multiplied by dpr during draw)
    const r = lerp(0.9, 3.6, z) * rand(0.9, 1.18);

    // base fall speed in CSS px/s
    const vy = lerp(18, 140, z) * rand(0.85, 1.15);

    const alpha = lerp(0.35, 1.0, z) * rand(0.8, 1.08);

    const wobbleAmp = lerp(6, 28, z) * rand(0.7, 1.2);
    const phaseSpeed = lerp(0.8, 2.6, z) * rand(0.7, 1.3);

    // more stretch for near + fast flakes (motion blur-ish)
    const stretch = layer === "near" ? rand(1.05, 1.35) : rand(1.0, 1.15);

    const f = {
      x: rand(0, w),
      y: initial ? rand(0, h) : -r - rand(0, h * 0.15),
      r,
      z,
      vy,
      drift: rand(-1, 1),
      phase: rand(0, Math.PI * 2),
      phaseSpeed,
      alpha: clamp(alpha, 0.12, 1),
      wobbleAmp,
      stretch,
      layer,
    };

    return f;
  }

  function rebuildFlakes() {
    const target = computeTargetCount();
    const next = [];

    for (let i = 0; i < target; i++) next.push(spawnFlake(true));

    flakes = next;
  }

  function resize() {
    w = Math.max(1, window.innerWidth || 1);
    h = Math.max(1, window.innerHeight || 1);
    dpr = clamp(window.devicePixelRatio || 1, 1, DPR_MAX);

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);

    // draw in CSS pixels
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ensureSprites();
    __snowDebug.dpr = dpr;
    __snowDebug.w = w;
    __snowDebug.h = h;

    // keep count proportional to new area; preserve some continuity if possible
    const target = computeTargetCount();
    if (flakes.length === 0) {
      rebuildFlakes();
      __snowDebug.flakes = flakes.length;
      return;
    }

    if (flakes.length < target) {
      const add = target - flakes.length;
      for (let i = 0; i < add; i++) flakes.push(spawnFlake(true));
    } else if (flakes.length > target) {
      flakes.length = target;
    }

    // clamp positions
    for (const f of flakes) {
      f.x = ((f.x % w) + w) % w;
      f.y = clamp(f.y, -h, h + 50);
    }
    __snowDebug.flakes = flakes.length;
  }

  // Wind: smoothly varying + occasional gust
  let wind = 0;
  let windTarget = 0;
  let windVel = 0;

  function updateWind(t, dt) {
    // low-frequency base wind
    const base = 22 * Math.sin(t * 0.00022) + 14 * Math.sin(t * 0.00077);

    // gust target updates
    if (Math.random() < dt * 0.08) {
      windTarget = base + rand(-45, 55);
    }

    // critically damped-ish smoothing
    const stiffness = 2.8;
    const damping = 1.9;
    const accel = stiffness * (windTarget - wind) - damping * windVel;
    windVel += accel * dt;
    wind += windVel * dt;

    // clamp to keep it realistic
    wind = clamp(wind, -80, 80);
  }

  function drawFlake(f, t) {
    const sprite = SPRITES[f.layer];
    if (!sprite) return;

    const wobble = Math.sin(f.phase + t * 0.001 * f.phaseSpeed) * f.wobbleAmp;
    const x = f.x + wobble;
    const y = f.y;

    const size = f.r * 2;

    // subtle angle influenced by wind
    const angle = (wind * 0.008 + f.drift * 0.35) * 0.35;
    const stretch = f.layer === "near" ? f.stretch : 1.0;

    ctx.globalAlpha = f.alpha;

    if (stretch !== 1.0 || angle !== 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(1, stretch);
      ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
      ctx.restore();
    } else {
      ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
    }
  }

  let raf = 0;
  let last = 0;
  let running = true;

  function tick(now) {
    if (!running) return;

    if (!last) last = now;
    const dt = clamp((now - last) / 1000, 0, 0.033);
    last = now;

    updateWind(now, dt);
    __snowDebug.wind = wind;

    ctx.clearRect(0, 0, w, h);

    // Draw far -> near for natural depth
    // (3 passes avoid sorting cost)
    for (const layer of ["far", "mid", "near"]) {
      for (const f of flakes) {
        if (f.layer !== layer) continue;

        // Horizontal movement: wind + personal drift + tiny turbulence
        const turb = Math.sin(f.phase * 1.7 + now * 0.0013) * (1.2 + f.z * 2.2);
        const vx = wind * (0.18 + f.z * 0.55) + f.drift * (6 + f.z * 10) + turb;

        f.x += vx * dt;

        // Vertical movement: gravity + flutter
        const flutter = Math.cos(f.phase + now * 0.0011) * (1.5 + f.z * 2.5);
        f.y += (f.vy + flutter) * dt;

        // Wrap / respawn
        const pad = 40;
        if (f.x < -pad) f.x = w + pad;
        if (f.x > w + pad) f.x = -pad;

        if (f.y > h + pad) {
          // recycle from top with refreshed characteristics
          const fresh = spawnFlake(false);
          f.x = fresh.x;
          f.y = fresh.y;
          f.r = fresh.r;
          f.z = fresh.z;
          f.vy = fresh.vy;
          f.drift = fresh.drift;
          f.phase = fresh.phase;
          f.phaseSpeed = fresh.phaseSpeed;
          f.alpha = fresh.alpha;
          f.wobbleAmp = fresh.wobbleAmp;
          f.stretch = fresh.stretch;
          f.layer = fresh.layer;
        }

        drawFlake(f, now);
      }
    }

    ctx.globalAlpha = 1;
    __snowDebug.frames++;
    raf = window.requestAnimationFrame(tick);
  }

  function start() {
    if (running) return;
    running = true;
    last = 0;
    raf = window.requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (raf) window.cancelAnimationFrame(raf);
    raf = 0;
  }

  // Init
  resize();
  raf = window.requestAnimationFrame(tick);

  // Resize handling (avoid too-frequent layout thrash)
  let resizeTimer = 0;
  window.addEventListener(
    "resize",
    () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => resize(), 120);
    },
    { passive: true }
  );

  // Pause on hidden tab
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else {
      resize();
      start();
    }
  });
})();
