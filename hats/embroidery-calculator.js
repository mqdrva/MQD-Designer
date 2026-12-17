const TIERS = [1, 12, 24];
export const HAT_LOGO_BOX = Object.freeze({width: 4, height: 2.25});
export const HAT_MIN_LOGO_PERCENT = 10;
export const HAT_MAX_QUANTITY = 9999;
export const isEmbroideredFinish = finish => finish === 'flat' || finish === 'puff';
export const isHatQuantity = quantity => Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= HAT_MAX_QUANTITY;
const finite = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const whole = (value, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max;
const rangeOK = pair => Array.isArray(pair) && pair.length === 2 && pair.every(x => finite(x, 0, 25000)) && pair[0] <= pair[1];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const rounding = pair => [Math.floor(pair[0] / 100) * 100, Math.ceil(pair[1] / 100) * 100];
const sameColor = (data, a, b, tolerance = 48) => {
  const i = a * 4, j = b * 4;
  return Math.max(Math.abs(data[i] - data[j]), Math.abs(data[i + 1] - data[j + 1]), Math.abs(data[i + 2] - data[j + 2])) <= tolerance;
};

export function placedHatArtwork(art, scale) {
  if (!(art?.artWidth > 0 && art.artHeight > 0) || !finite(scale, HAT_MIN_LOGO_PERCENT / 100, 1)) return null;
  const fit = scale * Math.min(HAT_LOGO_BOX.width / art.artWidth, HAT_LOGO_BOX.height / art.artHeight);
  return {
    width: Math.min(art.artWidth * fit, HAT_LOGO_BOX.width),
    height: Math.min(art.artHeight * fit, HAT_LOGO_BOX.height),
  };
}

export function matchesEmbroideryPlacement(file, placement) {
  const toleranceInches = .05;
  return Boolean(file?.stitches && placement &&
    finite(file.width, .01, HAT_LOGO_BOX.width + toleranceInches) &&
    finite(file.height, .01, HAT_LOGO_BOX.height + toleranceInches) &&
    Math.abs(file.width - placement.width) <= toleranceInches &&
    Math.abs(file.height - placement.height) <= toleranceInches);
}

export function fitEmbroideryFile(art, file) {
  const full = placedHatArtwork(art, 1);
  if (!full || !file) return null;
  const scale = (full.width * file.width + full.height * file.height) /
    (full.width * full.width + full.height * full.height);
  const percent = clamp(Math.round(scale * 100), HAT_MIN_LOGO_PERCENT, 100);
  return matchesEmbroideryPlacement(file, placedHatArtwork(art, percent / 100)) ? percent / 100 : null;
}

export function validCalculatorSettings(settings) {
  if (![1, 2].includes(settings?.schema) || !finite(settings.narrowInches, .06, .49) ||
      !finite(settings.minFeatureInches, .01, settings.narrowInches / 2)) return false;
  if (!['flat', 'puff'].every(finish => ['narrow', 'fill', 'underlay'].every(part => rangeOK(settings.density?.[finish]?.[part])))) return false;
  const printRates = settings.printCents;
  if (printRates && !['dtf', 'flatPatch', 'raisedPatch'].every(key => whole(printRates[key], 0, 100000))) return false;
  return Array.isArray(settings.prices) && settings.prices.length === TIERS.length &&
    settings.prices.every((tier, i) => tier?.min === TIERS[i] && whole(tier.baseCents, 0, 100000) &&
      whole(tier.included, 0, 1000000) && whole(tier.extraCents, 0, 100000)) &&
    ['richardsonCents', 'puffCents', 'digitizingCents'].every(key => whole(settings[key], 0, 100000));
}

export function prepareArtwork(image, background = 'review') {
  const {width, height} = image, data = new Uint8ClampedArray(image.data);
  const edge = [];
  for (let x = 0; x < width; x++) edge.push(x, (height - 1) * width + x);
  for (let y = 1; y < height - 1; y++) edge.push(y * width, y * width + width - 1);
  const opaque = edge.filter(i => data[i * 4 + 3] >= 230);
  const possibleBackground = opaque.length >= edge.length * .78;
  let backgroundUnclear = possibleBackground && background === 'review';
  if (possibleBackground && background === 'exclude') {
    const corners = [0, width - 1, width * (height - 1), width * height - 1];
    const reference = corners.find(index => data[index * 4 + 3] >= 230 &&
      opaque.filter(pixel => sameColor(data, index, pixel, 32)).length >= edge.length * .70);
    if (reference === undefined) backgroundUnclear = true;
    else {
      const queue = new Int32Array(width * height);
      let head = 0, tail = 0;
      const push = index => {
        if (!data[index * 4 + 3] || !sameColor(data, index, reference, 32)) return;
        data[index * 4 + 3] = 0;
        queue[tail++] = index;
      };
      edge.forEach(push);
      while (head < tail) {
        const i = queue[head++], x = i % width, y = (i / width) | 0;
        if (x) push(i - 1);
        if (x + 1 < width) push(i + 1);
        if (y) push(i - width);
        if (y + 1 < height) push(i + width);
      }
    }
  }
  let left = width, right = -1, top = height, bottom = -1;
  for (let pixel = 0; pixel < width * height; pixel++) {
    if (data[pixel * 4 + 3] < 32) continue;
    const x = pixel % width, y = (pixel / width) | 0;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return {data, width, height, left, top, artWidth: right - left + 1, artHeight: bottom - top + 1, backgroundUnclear, possibleBackground};
}

function distancePass(values, art, dx, dy, toEdge) {
  const {width, height, data} = art;
  const diagonal = Math.hypot(dx, dy);
  // Propagate in physical units. Keep each distinct color region separate so
  // a contrasting narrow outline does not become part of the adjacent fill.
  for (const step of [1, -1]) {
    const offsets = [-step, -step * width, -step * width - 1, -step * width + 1];
    for (let i = step > 0 ? 0 : values.length - 1; i >= 0 && i < values.length; i += step) {
      if (!values[i] || data[i * 4 + 3] < 96) continue;
      const x = i % width, y = (i / width) | 0;
      const insideRow = y - step >= 0 && y - step < height;
      const valid = [x - step >= 0 && x - step < width, insideRow, insideRow && x > 0, insideRow && x + 1 < width];
      const costs = [dx, dy, diagonal, diagonal];
      for (let n = 0; n < offsets.length; n++) {
        const j = i + offsets[n];
        const sameRegion = valid[n] && data[j * 4 + 3] >= 96 && sameColor(data, i, j);
        if (sameRegion) values[i] = Math.min(values[i], values[j] + costs[n]);
        else if (toEdge) values[i] = Math.min(values[i], costs[n]);
      }
    }
  }
  return values;
}

export function estimatePlacedStitches(art, widthInches, heightInches, finish, settings) {
  if (art.backgroundUnclear) return {status: 'review', reason: 'The background needs to be separated before estimating.'};
  if (!(art.artWidth > 0 && art.artHeight > 0)) return {status: 'review', reason: 'There is no visible artwork left to stitch.'};
  const density = settings.density?.[finish];
  if (!density || !finite(widthInches, .05, HAT_LOGO_BOX.width) || !finite(heightInches, .05, HAT_LOGO_BOX.height)) {
    return {status: 'review', reason: 'Choose a placed size and an embroidery finish.'};
  }
  const dx = widthInches / art.artWidth, dy = heightInches / art.artHeight;
  const distances = new Float32Array(art.width * art.height);
  for (let i = 0; i < distances.length; i++) if (art.data[i * 4 + 3] >= 96) distances[i] = Infinity;
  distancePass(distances, art, dx, dy, true);

  const reachFromCore = radius => {
    const reach = new Float32Array(distances.length);
    for (let i = 0; i < reach.length; i++) reach[i] = distances[i] >= radius ? 0 : Infinity;
    return distancePass(reach, art, dx, dy, false);
  };
  const radius = settings.narrowInches / 2;
  const minimumRadius = settings.minFeatureInches / 2;
  const broad = reachFromCore(radius);
  const safeDetail = reachFromCore(minimumRadius);
  const pixelAllowance = Math.min(dx, dy) * .5;

  let fillPixels = 0, narrowPixels = 0, finePixels = 0, softPixels = 0, colorTransitions = 0;
  for (let i = 0; i < distances.length; i++) {
    const alpha = art.data[i * 4 + 3];
    if (alpha < 32) continue;
    const weight = alpha / 255;
    const isFill = broad[i] <= radius + pixelAllowance;
    if (isFill) fillPixels += weight;
    else {
      narrowPixels += weight;
      // A stitchable column has both an interior and edges. Only runs
      // with no connected core thick enough count toward the fine-detail flag.
      if (safeDetail[i] > minimumRadius + pixelAllowance) finePixels += weight;
    }
    if (alpha < 185) softPixels += weight;
    if (alpha >= 220) {
      if (i % art.width && art.data[(i - 1) * 4 + 3] >= 220 && !sameColor(art.data, i, i - 1)) colorTransitions++;
      if (i >= art.width && art.data[(i - art.width) * 4 + 3] >= 220 && !sameColor(art.data, i, i - art.width)) colorTransitions++;
    }
  }
  const inkPixels = fillPixels + narrowPixels;
  const fill = fillPixels * dx * dy, narrow = narrowPixels * dx * dy;
  const covered = fill + narrow;
  if (covered < .005) return {status: 'review', reason: 'The mark is too small for a useful estimate.'};
  const fineShare = finePixels / inkPixels;
  const softShare = softPixels / inkPixels;
  const detail = clamp(colorTransitions / inkPixels * 2, 0, .25);
  const multiplier = 1 + detail;
  const breakdown = {
    narrow: density.narrow.map(value => value * narrow * multiplier),
    fill: density.fill.map(value => value * fill * multiplier),
    underlay: density.underlay.map(value => value * covered)
  };
  const total = rounding([0, 1].map(i => breakdown.narrow[i] + breakdown.fill[i] + breakdown.underlay[i]));
  total[0] = Math.max(1, total[0]);
  const review = fineShare > .18 || softShare > .25 || detail >= .20;
  return {
    status: review ? 'review' : 'estimate', range: total, breakdown, fill, narrow, covered, fineShare, detail,
    coverage: covered / (widthInches * heightInches),
    reason: review ? 'Very fine features, soft edges, or dense color boundaries need a digitizer’s review. The range is indicative.' : ''
  };
}

export function hatPriceTier(quantity, settings) {
  return settings.prices.findLast(row => row.min <= quantity);
}

export function pricePrintedHat({quantity, finish, style, patchPrint}, settings) {
  if (!isHatQuantity(quantity) || !validCalculatorSettings(settings) ||
      !['standard', 'richardson'].includes(style) || !['dtf', 'patch'].includes(finish)) return null;
  if (finish === 'patch' && !['flat', 'raised'].includes(patchPrint)) return null;
  const rates = settings.printCents;
  if (!rates) return null;
  const base = finish === 'dtf' ? rates.dtf : patchPrint === 'raised' ? rates.raisedPatch : rates.flatPatch;
  const tier = hatPriceTier(quantity, settings);
  const discount = settings.prices[0].baseCents - tier.baseCents;
  const upgrade = style === 'richardson' ? settings.richardsonCents : 0;
  const unit = Math.max(0, base + upgrade - discount);
  const subtotal = unit * quantity;
  return {tier, each: [unit, unit], total: [subtotal, subtotal], digitizing: 0};
}

export function priceEmbroidery({quantity, finish, style, estimate, approvedActual, needsDigitizing, allowIndicative = false}, settings) {
  if (!validCalculatorSettings(settings) || !whole(quantity, 1) || !['flat', 'puff'].includes(finish) ||
      !['standard', 'richardson'].includes(style)) return null;
  const tier = hatPriceTier(quantity, settings);
  const actual = whole(approvedActual, 1) ? approvedActual : null;
  const hasEstimate = estimate?.status === 'estimate' || (allowIndicative && estimate?.status === 'review');
  const counts = actual ? [actual, actual] : hasEstimate ? estimate.range : null;
  const upgrade = style === 'richardson' ? settings.richardsonCents : 0;
  const puff = finish === 'puff' ? settings.puffCents : 0;
  const digitizing = actual || !needsDigitizing ? 0 : settings.digitizingCents;
  const extra = counts?.map(count => {
    const billable = Math.max(count - tier.included, 0);
    const thousands = Math.floor(billable / 1000);
    const remainder = billable % 1000;
    // Preserve block rounding for previously exported pricing settings.
    const partialCharge = settings.schema === 1
      ? (remainder ? tier.extraCents : 0)
      : Math.round(remainder * tier.extraCents / 1000);
    return thousands * tier.extraCents + partialCharge;
  });
  const each = extra?.map(value => tier.baseCents + upgrade + puff + value);
  const total = each?.map(value => value * quantity + digitizing);
  return {tier, actual, upgrade, puff, digitizing, extra, each, total: total?.every(Number.isSafeInteger) ? total : null};
}

// DST moves use signed 0.1 mm displacements from the prior point. Only
// needle-down positions contribute to the stitched bounds and stitch count.
const dstDelta = (byte, positive, negative) => ((byte >>> positive) & 1) - ((byte >>> negative) & 1);

function needlePositions() {
  let stitches = 0;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  return {
    add(x, y) {
      stitches++;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    },
    result(format, ended) {
      if (!ended || !stitches) throw new Error('The ' + format + ' has no complete stitch sequence.');
      return {stitches, width: (right - left) / 254, height: (bottom - top) / 254};
    },
  };
}

export function readDstDesign(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 518 ||
      !new TextDecoder().decode(bytes.subarray(0, 3)).startsWith('LA:')) throw new Error('Choose a valid Tajima DST file.');
  const points = needlePositions();
  let ended = false, sequin = false, x = 0, y = 0;
  for (let start = 512; start + 2 < bytes.length; start += 3) {
    const a = bytes[start], b = bytes[start + 1];
    const command = bytes[start + 2];
    if ((command & 0xf3) === 0xf3) {ended = true; break;}
    if ((command & 3) !== 3) throw new Error('The DST contains an unrecognized stitch command.');
    x += dstDelta(a, 0, 1) + 9 * dstDelta(a, 2, 3) +
      3 * dstDelta(b, 0, 1) + 27 * dstDelta(b, 2, 3) + 81 * dstDelta(command, 2, 3);
    y += dstDelta(a, 7, 6) + 9 * dstDelta(a, 5, 4) +
      3 * dstDelta(b, 7, 6) + 27 * dstDelta(b, 5, 4) + 81 * dstDelta(command, 5, 4);
    if ((command & 0xc3) === 0xc3) continue;
    if ((command & 0x43) === 0x43) {sequin = !sequin; continue;}
    if ((command & 0x83) === 0x83) {
      if (sequin) throw new Error('Confirm this sequin file’s count in the digitizing software.');
      continue;
    }
    points.add(x, y);
  }
  return points.result('DST', ended);
}

export function countDstStitches(bytes) {
  return readDstDesign(bytes).stitches;
}

export function readPesDesign(bytes) {
  const ascii = new TextDecoder();
  if (!(bytes instanceof Uint8Array) || bytes.length < 543 ||
      !/^#PES\d{4}$/.test(ascii.decode(bytes.subarray(0, 8)))) {
    throw new Error('Choose a valid Brother PES file.');
  }
  // The PES container points to an embedded PEC payload. Its stitch block
  // follows the 512-byte label and palette header; thumbnail bytes come later.
  const pec = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(8, true);
  const block = pec + 512;
  const firstStitch = block + 16;
  if (pec < 12 || firstStitch >= bytes.length || ascii.decode(bytes.subarray(pec, pec + 3)) !== 'LA:') {
    throw new Error('The PES stitch block could not be found.');
  }
  const blockSize = bytes[block + 2] + (bytes[block + 3] << 8) + (bytes[block + 4] << 16);
  const end = block + blockSize;
  if (end <= firstStitch || end > bytes.length) throw new Error('The PES stitch block is incomplete.');

  const points = needlePositions();
  let index = firstStitch, x = 0, y = 0, ended = false, moveOnly = false;
  function displacement() {
    if (index >= end) throw new Error('The PES has an incomplete stitch command.');
    const first = bytes[index++];
    if (first < 128) return first >= 64 ? first - 128 : first;
    if (index >= end) throw new Error('The PES has an incomplete stitch command.');
    if (first & 0x30) moveOnly = true;
    const distance = ((first & 0x0f) << 8) | bytes[index++];
    return distance >= 2048 ? distance - 4096 : distance;
  }
  while (index < end) {
    if (bytes[index] === 0xff) {ended = true; break;}
    if (bytes[index] === 0xfe && bytes[index + 1] === 0xb0) {
      if (index + 2 >= end) throw new Error('The PES has an incomplete color change.');
      index += 3;
      continue;
    }
    moveOnly = false;
    x += displacement();
    y += displacement();
    if (!moveOnly) points.add(x, y);
  }
  return points.result('PES', ended);
}

export function readEmbroideryDesign(bytes, extension) {
  if (extension === 'dst') return readDstDesign(bytes);
  if (extension === 'pes') return readPesDesign(bytes);
  return null;
}

export function matchesApprovedFile(record, job) {
  return Boolean(record?.approved && whole(record.actual, 1) && record.artworkHash === job.artworkHash &&
    record.widthInches === job.widthInches && record.heightInches === job.heightInches &&
    record.finish === job.finish && record.background === job.background);
}
