const patchColors = {
  black: {field: 12, rim: 7, highlight: 46, side: [7, 7, 9]},
  white: {field: 253, rim: 224, highlight: 31, side: [219, 219, 222]},
};

const rectangleGuideFit = .94;
const rectangleArtworkFit = .90;

export function rectanglePatchLayout(logo, guide, scale) {
  return {
    width: logo.width * rectangleGuideFit * rectangleArtworkFit,
    height: logo.height * rectangleGuideFit * rectangleArtworkFit,
    backing: {
      width: guide.width * scale * rectangleGuideFit,
      height: guide.height * scale * rectangleGuideFit
    }
  };
}

function canvas(width, height) {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  return surface;
}

function distances(mask, width, seed) {
  const values = Float32Array.from(mask, value => value === seed ? 0 : Infinity);
  for (const step of [1, -1]) {
    for (let i = step === 1 ? 0 : values.length - 1; i >= 0 && i < values.length; i += step) {
      const column = i % width;
      const row = i - step * width;
      if (column - step >= 0 && column - step < width) values[i] = Math.min(values[i], values[i - step] + 1);
      if (row < 0 || row >= values.length) continue;
      values[i] = Math.min(values[i], values[row] + 1);
      if (column > 0) values[i] = Math.min(values[i], values[row - 1] + Math.SQRT2);
      if (column + 1 < width) values[i] = Math.min(values[i], values[row + 1] + Math.SQRT2);
    }
  }
  return values;
}

function flood(mask, width, start) {
  const visited = new Uint8Array(mask.length);
  const queue = new Uint32Array(mask.length);
  let read = 0, count = 0;
  const value = mask[start];
  function add(index) {
    if (mask[index] !== value || visited[index]) return;
    visited[index] = 1;
    queue[count++] = index;
  }
  add(start);
  while (read < count) {
    const index = queue[read++], x = index % width;
    if (x > 0) add(index - 1);
    if (x + 1 < width) add(index + 1);
    add(index - width);
    add(index + width);
  }
  return visited;
}

function connectRows(mask, width) {
  let previous;
  for (let y = 0; y < mask.length / width; y++) {
    const start = y * width;
    const row = mask.subarray(start, start + width);
    const left = row.indexOf(1), right = row.lastIndexOf(1);
    if (left < 0) continue;
    // Keep the outside of every occupied row, joining separate letters and
    // interpolating the backing between groups such as a mark and a tagline.
    if (previous) {
      for (let rowY = previous.y + 1; rowY < y; rowY++) {
        const mix = (rowY - previous.y) / (y - previous.y);
        const first = Math.round(previous.left + (left - previous.left) * mix);
        const last = Math.round(previous.right + (right - previous.right) * mix);
        mask.fill(1, rowY * width + first, rowY * width + last + 1);
      }
      const above = mask.subarray(start - width, start);
      row.fill(1, Math.min(left, above.lastIndexOf(1)), Math.max(right, above.indexOf(1)) + 1);
    }
    row.fill(1, left, right + 1);
    previous = {y, left, right};
  }
}

function logoMask(art, width, height, pad, reach) {
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < art.artHeight; y++) {
    for (let x = 0; x < art.artWidth; x++) {
      mask[(y + pad) * width + x + pad] = Number(art.data[((y + art.top) * art.width + x + art.left) * 4 + 3] >= 32);
    }
  }
  const expanded = Uint8Array.from(distances(mask, width, 1), distance => Number(distance <= reach));
  const joined = Uint8Array.from(distances(expanded, width, 0), (distance, i) => Number(mask[i] || distance > reach));
  const first = joined.indexOf(1);
  const connected = flood(joined, width, first);
  if (joined.some((value, i) => value && !connected[i])) connectRows(joined, width);
  return Uint8Array.from(flood(joined, width, 0), value => 1 - value);
}

function rectangleMask(width, height, pad) {
  const mask = new Uint8Array(width * height);
  for (let y = pad; y < height - pad; y++) {
    mask.fill(1, y * width + pad, (y + 1) * width - pad);
  }
  return mask;
}

export function makePrintedPatch(art, shape = 'logo', guide) {
  const rectangle = shape === 'rectangle';
  const fieldWidth = rectangle ? 400 : art.artWidth;
  const fieldHeight = rectangle ? Math.round(fieldWidth * guide.height / guide.width) : art.artHeight;
  const longest = Math.max(fieldWidth, fieldHeight);
  const reach = Math.max(2, longest * .054);
  const margin = Math.max(3, longest * .04);
  const pad = Math.ceil(reach + margin) + 3;
  const width = fieldWidth + pad * 2;
  const height = fieldHeight + pad * 2;
  const filled = rectangle ? rectangleMask(width, height, pad) : logoMask(art, width, height, pad, reach);
  const outward = distances(filled, width, 1);
  const silhouette = Uint8Array.from(outward, distance => Number(distance <= margin));
  const inward = distances(silhouette, width, 0);
  const textures = {face: canvas(width, height), side: canvas(width, height)};
  const sideContext = textures.side.getContext('2d');
  const sidePixels = sideContext.createImageData(width, height);
  const faceContext = textures.face.getContext('2d');
  const facePixels = faceContext.createImageData(width, height);
  for (let i = 0; i < outward.length; i++) {
    const alpha = Math.round(255 * Math.min(1, Math.max(0, margin + .55 - outward[i])));
    const offset = i * 4;
    sidePixels.data[offset + 3] = alpha;
    facePixels.data[offset + 3] = alpha;
  }

  const rim = Math.max(2, longest * .023);
  const transparentInset = rectangle ? pad - Math.ceil(margin + .55) : 0;
  let faceColor;
  return {
    shape, width, height,
    crop: [transparentInset, transparentInset, width - 2 * transparentInset, height - 2 * transparentInset],
    textures(color) {
      if (faceColor === color) return textures;
      const palette = patchColors[color];
      for (let i = 0; i < inward.length; i++) {
        const offset = i * 4;
        if (!facePixels.data[offset + 3]) continue;
        const distance = inward[i];
        const dx = inward[i + 1] - inward[i - 1];
        const dy = inward[i + width] - inward[i - width];
        const highlight = Math.max(0, Math.min(1, (dx + dy) * .29 + .44));
        const bevel = (distance - rim * .51) / (rim * .37);
        const rimTone = palette.rim + palette.highlight * highlight * Math.exp(-bevel * bevel);
        const blend = Math.max(0, Math.min(1, distance - rim + .55));
        const tone = rimTone + (palette.field - rimTone) * blend;
        for (let channel = 0; channel < 3; channel++) {
          facePixels.data[offset + channel] = tone;
          sidePixels.data[offset + channel] = palette.side[channel];
        }
      }
      faceContext.putImageData(facePixels, 0, 0);
      sideContext.putImageData(sidePixels, 0, 0);
      faceColor = color;
      return textures;
    },
  };
}

function drawDepth(ctx, source, crop, rect, depth) {
  const {x, y, width, height} = rect;
  const layers = 6;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = depth * 1.25;
  ctx.shadowOffsetY = depth * .45;
  for (let layer = layers; layer >= 1; layer--) {
    const offset = depth * layer / layers;
    ctx.drawImage(source, ...crop, x + offset * .27, y + offset, width, height);
    ctx.shadowColor = 'transparent';
  }
  ctx.restore();
}

export function makePrintEdge({width, height, data}) {
  const edge = canvas(width, height);
  const ctx = edge.getContext('2d');
  const shading = ctx.createImageData(width, height);
  shading.data.set(data);
  for (let i = 0; i < data.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) shading.data[i + channel] = 24 + data[i + channel] * .43;
  }
  ctx.putImageData(shading, 0, 0);
  return edge;
}

export function drawPrintedPatch(ctx, {image, edge, art, patch}, rect, {background, depth, raised, rectangle}) {
  const scale = rect.width / art.artWidth;
  const width = rectangle?.width ?? patch.width * scale;
  const height = rectangle?.height ?? patch.height * scale;
  const backing = {x: rect.x + (rect.width - width) / 2, y: rect.y + (rect.height - height) / 2, width, height};
  const {face, side} = patch.textures(background);
  drawDepth(ctx, side, patch.crop, backing, depth);
  ctx.drawImage(face, ...patch.crop, backing.x, backing.y, backing.width, backing.height);
  const crop = [art.left, art.top, art.artWidth, art.artHeight];
  if (raised) drawDepth(ctx, edge, crop, rect, depth * .52);
  ctx.drawImage(image, ...crop, rect.x, rect.y, rect.width, rect.height);
}
