/** The colour of a few pixels (red, green, blue, alpha, red...): strong colours count, greys and whites hardly do. */
export function mainColor(px: ArrayLike<number>): string {
  const sum = [0, 0, 0];
  let all = 0;
  for (let i = 0; i < px.length; i += 4) {
    const rgb = [px[i], px[i + 1], px[i + 2]], weight = 1 + (Math.max(...rgb) - Math.min(...rgb)) ** 2;
    rgb.forEach((x, k) => { sum[k] += x * weight; });
    all += weight;
  }
  return `#${sum.map((x) => Math.round(x / (all || 1)).toString(16).padStart(2, '0')).join('')}`;
}

/** The colour of the bottle in a photo (base64), which is in its middle. Null where there is no browser to read it. */
export async function photoColor(photo: string): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const img = document.createElement('img');
  img.src = `data:image/webp;base64,${photo}`;
  await img.decode();
  const ctx = Object.assign(document.createElement('canvas'), { width: 24, height: 24 }).getContext('2d');
  if (!ctx) return null;
  const { naturalWidth: w, naturalHeight: h } = img;
  ctx.drawImage(img, w * 0.35, h * 0.35, w * 0.3, h * 0.35, 0, 0, 24, 24);
  return mainColor(ctx.getImageData(0, 0, 24, 24).data);
}
