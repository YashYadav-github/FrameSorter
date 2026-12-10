export function makeTimeline(scores, seconds, fps, speed) {
  const order = scores.map((_, index) => index);
  order.sort((a, b) => scores[a] - scores[b] || a - b);
  const count = Math.max(1, Math.round(seconds / speed * fps));
  if (count === 1) return order.slice(-1);
  return Array.from({ length: count }, (_, index) => (
    order[Math.round(index * (order.length - 1) / (count - 1))]
  ));
}
