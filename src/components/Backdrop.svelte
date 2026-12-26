<script lang="ts">
  // Decorative night sky: deterministic stars (same sky on every load) and four real constellations,
  // drawn at their true proportions (never stretched with the window).
  function mulberry32(seed: number) {
    return () => {
      seed |= 0
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  const random = mulberry32(20261218)
  const stars = Array.from({ length: 120 }, () => ({
    x: random() * 100,
    y: random() * 100,
    r: 0.45 + random() * 0.95, // px: circles stay round whatever the window shape
    o: 0.25 + random() * 0.55,
    twinkle: random() < 0.2,
    delay: random() * 6,
  }))

  interface Point {
    x: number
    y: number
    /** Brightness class: radius of the dot in px. */
    r: number
  }
  interface Constellation {
    name: string
    width: number
    height: number
    points: Point[]
    links: [number, number][]
    /** CSS placement, in the viewport. */
    place: string
  }

  const constellations: Constellation[] = [
    {
      // Big Dipper
      name: 'Grande Ourse',
      width: 190,
      height: 110,
      points: [
        { x: 8, y: 34, r: 1.9 }, // Alkaid
        { x: 44, y: 50, r: 1.7 }, // Mizar
        { x: 80, y: 40, r: 2.1 }, // Alioth
        { x: 112, y: 48, r: 1.5 }, // Megrez
        { x: 120, y: 86, r: 1.9 }, // Phecda
        { x: 168, y: 94, r: 2 }, // Merak
        { x: 174, y: 56, r: 2.4 }, // Dubhe
      ],
      links: [[0, 1], [1, 2], [2, 3], [3, 6], [6, 5], [5, 4], [4, 3]],
      place: 'right: 5vw; top: 70px; transform: rotate(-7deg);',
    },
    {
      // Cassiopeia, the "W"
      name: 'Cassiopée',
      width: 150,
      height: 78,
      points: [
        { x: 6, y: 20, r: 2 }, // Caph
        { x: 38, y: 58, r: 2.4 }, // Schedar
        { x: 72, y: 32, r: 2.1 }, // Gamma
        { x: 108, y: 66, r: 1.7 }, // Ruchbah
        { x: 144, y: 28, r: 1.6 }, // Segin
      ],
      links: [[0, 1], [1, 2], [2, 3], [3, 4]],
      place: 'left: 4vw; bottom: 9vh; transform: rotate(6deg);',
    },
    {
      // Northern Cross
      name: 'Cygne',
      width: 120,
      height: 140,
      points: [
        { x: 64, y: 8, r: 2.5 }, // Deneb
        { x: 62, y: 62, r: 2 }, // Sadr
        { x: 60, y: 128, r: 2 }, // Albireo
        { x: 16, y: 50, r: 1.5 }, // Gienah
        { x: 108, y: 74, r: 1.6 }, // Delta
      ],
      links: [[0, 1], [1, 2], [3, 1], [1, 4]],
      place: 'right: 3vw; bottom: 8vh; transform: rotate(10deg);',
    },
    {
      // Lyra
      name: 'Lyre',
      width: 90,
      height: 100,
      points: [
        { x: 36, y: 8, r: 2.8 }, // Vega
        { x: 22, y: 36, r: 1.5 }, // Zeta
        { x: 54, y: 42, r: 1.5 }, // Delta
        { x: 26, y: 88, r: 1.6 }, // Beta
        { x: 60, y: 82, r: 1.7 }, // Gamma
      ],
      links: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4]],
      place: 'left: 3vw; top: 38vh; transform: rotate(-12deg);',
    },
  ]

  /** A link stops short of its two dots so lines never touch them. */
  function segment(c: Constellation, [a, b]: [number, number]) {
    const p = c.points[a]
    const q = c.points[b]
    const length = Math.hypot(q.x - p.x, q.y - p.y)
    const ux = (q.x - p.x) / length
    const uy = (q.y - p.y) / length
    const gapP = p.r + 3.5
    const gapQ = q.r + 3.5
    return { x1: p.x + ux * gapP, y1: p.y + uy * gapP, x2: q.x - ux * gapQ, y2: q.y - uy * gapQ }
  }
</script>

<div class="backdrop" aria-hidden="true">
  <div class="glow glow-a"></div>
  <div class="glow glow-b"></div>

  <svg class="stars" width="100%" height="100%">
    {#each stars as s}
      <circle cx="{s.x}%" cy="{s.y}%" r={s.r} opacity={s.o} class:twinkle={s.twinkle} style:animation-delay="{s.delay}s" />
    {/each}
  </svg>

  {#each constellations as c (c.name)}
    <svg class="constellation" viewBox="0 0 {c.width} {c.height}" style="width: clamp({c.width * 0.6}px, {c.width / 9}vw, {c.width * 1.15}px); {c.place}">
      {#each c.links as link}
        {@const s = segment(c, link)}
        <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} />
      {/each}
      {#each c.points as p}
        <circle class="halo" cx={p.x} cy={p.y} r={p.r * 3.4} />
        <circle class="dot" cx={p.x} cy={p.y} r={p.r} />
      {/each}
    </svg>
  {/each}
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
    background: linear-gradient(180deg, var(--bg-0) 0%, var(--bg-1) 60%, #0b1026 100%);
  }
  .glow {
    position: absolute;
    border-radius: 50%;
    filter: blur(70px);
  }
  .glow-a {
    width: 60vw;
    height: 50vh;
    right: -12vw;
    top: -14vh;
    background: rgba(70, 82, 190, 0.34);
  }
  .glow-b {
    width: 52vw;
    height: 46vh;
    left: -14vw;
    bottom: -16vh;
    background: rgba(120, 78, 170, 0.22);
  }
  .stars {
    position: absolute;
    inset: 0;
  }
  .stars circle {
    fill: #fff;
  }
  .constellation {
    position: absolute;
    height: auto;
    overflow: visible;
    opacity: 0.8;
  }
  .constellation line {
    stroke: rgba(190, 204, 255, 0.2);
    stroke-width: 1;
    stroke-linecap: round;
  }
  .dot {
    fill: #f3ecd8;
  }
  .halo {
    fill: rgba(255, 226, 160, 0.07);
  }
  .twinkle {
    animation: twinkle 5s ease-in-out infinite;
  }
  @keyframes twinkle {
    0%,
    100% {
      opacity: 0.2;
    }
    50% {
      opacity: 0.95;
    }
  }
  @media (max-width: 720px) {
    .constellation {
      opacity: 0.55;
    }
  }
</style>
