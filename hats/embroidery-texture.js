// Each decoded source owns a bounded cache. Placement, rotation and scale
// never invalidate the artwork mask or the Canvas stitch textures.
const cache = new WeakMap();
const clamp = (value, max) => Math.max(0, Math.min(max, value));

function canvasFor(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function embroideryArtwork(image, rawCrop = {}) {
  if (!image) return null;
  const crop = Object.fromEntries(['left', 'top', 'right', 'bottom'].map(key => [key, clamp(Number(rawCrop[key]) || 0, .45)]));
  const key = Object.values(crop).join(',');
  let entry = cache.get(image);
  if (!entry) {
    entry = {};
    cache.set(image, entry);
  }
  if (entry.key === key) return entry.artwork;
  const imageWidth = image.naturalWidth || image.width, imageHeight = image.naturalHeight || image.height;
  if (!imageWidth || !imageHeight) return null;
  const ratio = Math.min(1, 400 / Math.max(imageWidth, imageHeight));
  const width = Math.max(1, Math.round(imageWidth * ratio)), height = Math.max(1, Math.round(imageHeight * ratio));
  const canvas = canvasFor(width, height), context = canvas.getContext('2d', {willReadFrequently: true});
  context.drawImage(image, 0, 0, width, height);
  let pixels;
  try {
    pixels = context.getImageData(0, 0, width, height);
  } catch {
    return null;
  }
  const rgba = pixels.data, alpha = new Uint8Array(width * height), distances = new Float32Array(alpha.length);
  const left = Math.round(crop.left * width), right = Math.round((1 - crop.right) * width);
  const top = Math.round(crop.top * height), bottom = Math.round((1 - crop.bottom) * height);
  let count = 0, mass = 0, soft = 0, transparent = 0;
  let minX = right, minY = bottom, maxX = -1, maxY = -1;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const i = y * width + x, value = rgba[i * 4 + 3];
      alpha[i] = value;
      if (value <= 18) transparent++;
      if (value <= 24) continue;
      count++;
      mass += value / 255;
      if (value < 220) soft++;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  const cropArea = (right - left) * (bottom - top);
  // Fully opaque art may be a rectangular logo or a logo on a solid
  // background. Leave it intact and route the stitch count to artwork review.
  const ambiguous = !count || transparent / cropArea < .01;
  const bounds = count ? {left: minX / width, top: minY / height, right: (maxX + 1) / width, bottom: (maxY + 1) / height} : null;
  const coverage = bounds ? mass / ((maxX - minX + 1) * (maxY - minY + 1)) : 0;
  measureEdges(alpha, distances, width, height);
  let thinPixels = 0;
  let colorEdges = 0, opaqueNeighbors = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const pixel = y * width + x;
      if (alpha[pixel] < 128) continue;
      if (distances[pixel] <= 2) thinPixels++;
      for (const neighbor of [x + 1 < right ? pixel + 1 : -1, y + 1 < bottom ? pixel + width : -1]) {
        if (alpha[neighbor] < 220 || neighbor < 0 || alpha[pixel] < 220) continue;
        const i = pixel * 4, n = neighbor * 4;
        const delta = Math.abs(rgba[i] - rgba[n]) + Math.abs(rgba[i + 1] - rgba[n + 1]) +
          Math.abs(rgba[i + 2] - rgba[n + 2]);
        opaqueNeighbors++;
        if (delta > 80) colorEdges++;
      }
    }
  }
  const detailWidth = bounds ? shortInkRun(alpha, left, right, top, bottom, 1, width) / (maxX - minX + 1) : 0;
  const detailHeight = bounds ? shortInkRun(alpha, top, bottom, left, right, width, 1) / (maxY - minY + 1) : 0;
  const fineDetail = thinPixels / Math.max(1, count);
  const colorEdgeShare = colorEdges / Math.max(1, opaqueNeighbors);
  const complexity = Math.min(1, Math.max(fineDetail / .14, colorEdgeShare / .12));
  let visibleEdges;
  entry.key = key;
  entry.artwork = {
    analysis: {imageWidth, imageHeight, crop, bounds, coverage, ambiguous, fineDetail, softDetail: soft / Math.max(1, count) > .28 || colorEdgeShare > .12, complexity, detailWidth, detailHeight},
    texture(mode) {
      if (!count || (mode !== 'flat' && mode !== 'puff')) return image;
      if (!this[mode]) {
        visibleEdges ??= threadEdges(pixels, alpha, distances);
        this[mode] = shade(pixels, visibleEdges, mode === 'puff');
      }
      return this[mode];
    }
  };
  return entry.artwork;
}

function threadEdges({width, height, data}, alpha, outer) {
  const boundary = alpha.slice();
  const neighbors = [-4, 4, -width * 4, width * 4];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const pixel = y * width + x;
      if (alpha[pixel] < 128) continue;
      const i = pixel * 4;
      for (const offset of neighbors) {
        const j = i + offset;
        if (data[j + 3] < 128) continue;
        const change = Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]);
        if (change >= 135) {boundary[pixel] = 0; break;}
      }
    }
  }
  const edges = new Float32Array(alpha.length);
  measureEdges(boundary, edges, width, height);
  for (let i = 0; i < edges.length; i++) edges[i] = Math.min(outer[i], edges[i] + .8);
  return edges;
}

function shortInkRun(alpha, start, end, rowStart, rowEnd, step, rowStep) {
  const runs = new Uint32Array(end - start + 1);
  let count = 0;
  for (let row = rowStart; row < rowEnd; row++) {
    let run = 0;
    for (let column = start; column <= end; column++) {
      if (column < end && alpha[row * rowStep + column * step] >= 128) run++;
      else if (run) {
        runs[run]++;
        count++;
        run = 0;
      }
    }
  }
  let cumulative = 0;
  for (let run = 1; run < runs.length; run++) {
    cumulative += runs[run];
    if (cumulative > count * .1) return run;
  }
  return 0;
}

function measureEdges(alpha, distances, width, height) {
  for (let i = 0; i < alpha.length; i++) distances[i] = alpha[i] >= 128 ? 24 : 0;
  for (const step of [1, -1]) {
    for (let row = 0; row < height; row++) {
      const y = step === 1 ? row : height - 1 - row;
      for (let column = 0; column < width; column++) {
        const x = step === 1 ? column : width - 1 - column, i = y * width + x;
        const horizontal = x - step, vertical = y - step;
        const side = horizontal >= 0 && horizontal < width ? distances[i - step] : 0;
        const end = vertical >= 0 && vertical < height ? distances[i - step * width] : 0;
        const cross = vertical >= 0 && vertical < height;
        const lower = cross && x > 0 ? distances[vertical * width + x - 1] : 0;
        const upper = cross && x + 1 < width ? distances[vertical * width + x + 1] : 0;
        distances[i] = Math.min(distances[i], 1 + Math.min(side, end), 1.414 + Math.min(lower, upper));
      }
    }
  }
}

function shade(source, distance, puff) {
  const {width, height, data} = source;
  const canvas = canvasFor(width, height), context = canvas.getContext('2d'), output = context.createImageData(width, height);
  const out = output.data;
  const radius = Math.max(puff ? 4 : 2, Math.min(width, height) * (puff ? .046 : .011));
  const relief = d => Math.sin(Math.min(1, d / radius) * Math.PI / 2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x, i = p * 4;
      out[i + 3] = data[i + 3];
      if (!out[i + 3]) continue;
      const h = relief(distance[p]);
      const dx = relief(distance[y * width + Math.min(width - 1, x + 1)]) -
        relief(distance[y * width + Math.max(0, x - 1)]);
      const dy = relief(distance[Math.min(height - 1, y + 1) * width + x]) -
        relief(distance[Math.max(0, y - 1) * width + x]);
      const across = x * .86 + y * .50, along = x * -.50 + y * .86;
      const spacing = puff ? 4.8 : 4.1;
      const row = Math.floor(across / spacing);
      const thread = Math.cos(across * 2 * Math.PI / spacing);
      const fiber = Math.sin(along * 1.7 + thread * .3);
      const join = Math.cos(along * .52 + (row % 2) * Math.PI);
      const light = thread * (puff ? .19 : .25) + fiber * .05 + join * .042 +
        (dx + dy) * (puff ? 1.05 : .35) + (puff ? h * .14 - (1 - h) * .43 : -.10 * (1 - h));
      for (let channel = 0; channel < 3; channel++) {
        const base = data[i + channel];
        out[i + channel] = light >= 0 ? base + (255 - base) * Math.min(.72, light) : base * Math.max(.16, 1 + light);
      }
    }
  }
  context.putImageData(output, 0, 0);
  return canvas;
}
