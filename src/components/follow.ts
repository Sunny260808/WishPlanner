/** Gives the element its own height as --tall, so the .follow rule can keep it on screen without hiding its end. */
export function follow(node: HTMLElement) {
  const observer = new ResizeObserver(() => node.style.setProperty('--tall', `${node.offsetHeight}px`))
  observer.observe(node)
  return { destroy: () => observer.disconnect() }
}
