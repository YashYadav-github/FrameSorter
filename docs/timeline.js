export function makeTimeline(scores, seconds, fps, speed) {
  const count = Math.max(1, Math.round(seconds / speed * fps));
  if (!Number.isFinite(count) || count > 0xffffffff) {
    throw new Error('This FPS and speed would produce too many frames. Use a lower FPS or higher speed.');
  }
  const order = scores.map((_, index) => index);
  order.sort((a, b) => scores[a] - scores[b] || a - b);
  if (count === 1) return order.slice(-1);
  return Array.from({ length: count }, (_, index) => (
    order[Math.round(index * (order.length - 1) / (count - 1))]
  ));
}
