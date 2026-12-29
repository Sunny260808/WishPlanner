<script lang="ts">
  // The chance as a star compass: the more likely, the more rays are lit. Same drawing on every page.
  import { formatPercent } from '../lib/format'

  interface Props {
    /** What is drawn right now (may be mid-animation), 0..1. */
    shown: number
    color: string
    /** Read by screen readers. */
    label: string
    dim?: boolean
  }
  let { shown, color, label, dim = false }: Props = $props()

  const R = 118
  const CIRC = 2 * Math.PI * R
  const RAYS = 48
  const rays = Array.from({ length: RAYS }, (_, i) => {
    const size = i % 12 === 0 ? 3 : i % 6 === 0 ? 2 : i % 3 === 0 ? 1 : 0
    // A ray needs its share of the chance to light up: at « < 0,1 % » none does.
    return { angle: (i * 360) / RAYS, at: (i + 0.9) / RAYS, tip: [58, 48, 36, 14][size], half: [2, 2.8, 3.8, 6][size] }
  })
  const beads = Array.from({ length: 8 }, (_, i) => i * 45 + 22.5)
  const text = $derived(formatPercent(shown))
</script>

<div class="dial" class:dim style:--c={color} style:--light={0.1 + 0.9 * shown} role="img" aria-label={label}>
  <div class="light"></div>
  <svg viewBox="0 0 400 400" aria-hidden="true">
    <g class="rings">
      <circle cx="200" cy="200" r="186" />
      <circle cx="200" cy="200" r="176" />
      {#each beads as angle (angle)}
        <circle class="bead" transform="rotate({angle} 200 200)" cx="200" cy="19" r="3.4" />
      {/each}
    </g>
    {#each rays as ray (ray.angle)}
      <path class="ray" class:lit={shown > ray.at} transform="rotate({ray.angle} 200 200)" d="M200 {ray.tip} L{200 + ray.half} 70 L200 74 L{200 - ray.half} 70Z" />
    {/each}
    <circle class="disc" cx="200" cy="200" r="122" />
    <circle class="track" cx="200" cy="200" r={R} />
    <circle class="arc" cx="200" cy="200" r={R} stroke-dasharray={CIRC} stroke-dashoffset={CIRC * (1 - shown)} transform="rotate(-90 200 200)" />
    <circle class="inner" cx="200" cy="200" r="104" />
  </svg>
  <!-- data-answer: the pages watch it, to show the floating reminder as soon as the figure leaves the screen -->
  <span class="num" class:long={text.length > 6} data-answer>{text}</span>
</div>

<style>
  .dial {
    position: relative;
    width: 248px;
    max-width: 100%;
    aspect-ratio: 1;
    margin: 0 auto;
  }
  .light {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: radial-gradient(closest-side, var(--halo) 45%, transparent);
    opacity: var(--light);
  }
  svg {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    transition: opacity 0.2s var(--ease);
  }
  .dim svg {
    opacity: 0.75;
  }
  circle {
    fill: none;
  }
  .rings {
    stroke: var(--line-strong);
  }
  .bead {
    fill: var(--gold);
    stroke: none;
  }
  .ray {
    fill: var(--unlit);
    transition: fill 0.3s var(--ease);
  }
  .ray.lit {
    fill: var(--gold);
  }
  .disc {
    fill: var(--well);
  }
  .track {
    stroke: var(--track);
    stroke-width: 9;
  }
  .arc {
    stroke: var(--c);
    stroke-width: 9;
    transition: stroke 0.4s var(--ease);
  }
  .inner {
    stroke: var(--line-strong);
  }
  .num {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: var(--font-display);
    font-size: 38px;
    font-weight: 600;
    letter-spacing: -0.5px;
    white-space: nowrap;
    color: var(--text);
  }
  .num.long {
    font-size: 30px;
  }
  @media (max-width: 720px) {
    .dial {
      width: 176px;
    }
    .num {
      font-size: 28px;
    }
    .num.long {
      font-size: 21px;
    }
  }
  /* A laptop is not tall: a smaller dial keeps the whole answer on screen. */
  @media (min-width: 1081px) and (max-height: 860px) {
    .dial {
      width: 206px;
    }
    .num {
      font-size: 32px;
    }
    .num.long {
      font-size: 25px;
    }
  }
</style>
