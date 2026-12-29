<script lang="ts">
  // What the answer frame shows while there is nothing to answer: the compass of the results, unlit, with the star of the site.
  // On one column a small star is enough: the settings must stay close.
  const RAYS = Array.from({ length: 48 }, (_, i) => {
    const size = i % 12 === 0 ? 3 : i % 6 === 0 ? 2 : i % 3 === 0 ? 1 : 0
    return { angle: (i * 360) / 48, tip: [58, 48, 36, 14][size], half: [2, 2.8, 3.8, 6][size] }
  })
  const beads = Array.from({ length: 8 }, (_, i) => i * 45 + 22.5)
</script>

<div class="emblem" aria-hidden="true">
  <svg viewBox="0 0 400 400">
    <circle class="ring" cx="200" cy="200" r="186" />
    <circle class="ring" cx="200" cy="200" r="176" />
    {#each beads as angle (angle)}
      <circle class="gold" transform="rotate({angle} 200 200)" cx="200" cy="19" r="3.4" />
    {/each}
    {#each RAYS as ray (ray.angle)}
      <path class="ray" transform="rotate({ray.angle} 200 200)" d="M200 {ray.tip} L{200 + ray.half} 70 L200 74 L{200 - ray.half} 70Z" />
    {/each}
    <circle class="disc" cx="200" cy="200" r="122" />
    <circle class="ring" cx="200" cy="200" r="104" />
    <path class="gold" d="M200 134 L212.5 187.5 L266 200 L212.5 212.5 L200 266 L187.5 212.5 L134 200 L187.5 187.500Z" />
  </svg>
  <span class="spark">✦</span>
</div>

<style>
  svg {
    display: block;
    width: 206px;
    margin: 0 auto 10px;
  }
  .ring {
    fill: none;
    stroke: var(--line-strong);
  }
  .gold {
    fill: var(--gold);
  }
  .ray {
    fill: var(--unlit);
  }
  .disc {
    fill: var(--well);
  }
  .spark {
    display: none;
  }
  @media (max-width: 1080px) {
    svg {
      display: none;
    }
    .spark {
      display: inline;
    }
  }
</style>
