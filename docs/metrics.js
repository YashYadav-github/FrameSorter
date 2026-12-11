export function scoreFrame(pixels, metric) {
  let sum = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const red = pixels[i];
    const green = pixels[i + 1];
    const blue = pixels[i + 2];
    if (metric === 'blue') {
      sum += Math.max(blue - Math.max(red, green), 0);
    } else if (metric === 'yellow') {
      sum += Math.max(Math.min(red, green) - blue, 0);
    } else {
      sum += 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    }
  }
  return sum / (pixels.length / 4);
}
