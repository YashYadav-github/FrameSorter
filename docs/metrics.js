export function scoreFrame(pixels, metric) {
  let sum = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const red = pixels[i];
    const green = pixels[i + 1];
    const blue = pixels[i + 2];
    sum += metric === 'yellow'
      ? Math.max(Math.min(red, green) - blue, 0)
      : 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }
  return sum / (pixels.length / 4);
}
