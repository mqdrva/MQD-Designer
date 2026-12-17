export const EMBROIDERY_ZONE = 'Front Panel';
export const EMBROIDERY_FINISHES = Object.freeze({flat: 'Flat Embroidery', puff: '3D Puff'});
export const EMBROIDERY_MAX_QUANTITY = Number.MAX_SAFE_INTEGER;
export const HAT_CROWN_CENTER_Y = .55;
const HAT_BOX_TARGET_INCHES = 3;
const HAT_PANEL_WIDTH_INCHES = 4.5;
// Leave enough room in the crown projection for all four guide corners.
export const HAT_PREVIEW_PANEL_INCHES = 6.75;
export const EMBROIDERY_MAX_ARTWORK_BYTES = 8 * 1024 * 1024;
export const EMBROIDERY_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const TIERS = ['light', 'standard', 'heavy'];
const finitePositive = value => Number.isFinite(value) && value > 0;
const cents = value => Number.isSafeInteger(value) && value >= 0 && value <= 10000000;
const range = (value, test) => Array.isArray(value) && value.length === 2 && value.every(test) && value[0] <= value[1];
const rounded = value => Math.round(value * 100) / 100;

// Lower central rectangle inside the template's dashed sew boundary.
export function hatEmbroideryFrame(style, aspect) {
  if (!finitePositive(aspect)) return null;
  const panelWidth = finitePositive(style?.panelWidthInches) ? style.panelWidthInches : HAT_PANEL_WIDTH_INCHES;
  const panelHeight = panelWidth / aspect;
  const width = Math.min(HAT_BOX_TARGET_INCHES, panelWidth * .61);
  const height = Math.min(HAT_BOX_TARGET_INCHES, panelHeight * .40);
  return {
    panelWidth, panelHeight, width, height,
    left: .5 - width / panelWidth / 2, top: HAT_CROWN_CENTER_Y - height / panelHeight / 2,
    widthFraction: width / panelWidth, heightFraction: height / panelHeight
  };
}

export function fitNewHatLogo(analysis, frame) {
  if (!analysis?.bounds || !frame) return null;
  const {imageWidth, imageHeight, bounds} = analysis;
  const {width, height, panelWidth, panelHeight} = frame;
  const inkWidth = imageWidth * (bounds.right - bounds.left);
  const inkHeight = imageHeight * (bounds.bottom - bounds.top);
  const imageCenterX = imageWidth * ((bounds.left + bounds.right) / 2 - .5);
  const imageCenterY = imageHeight * ((bounds.top + bounds.bottom) / 2 - .5);
  const centerY = panelHeight * (HAT_CROWN_CENTER_Y - .5);
  const base = Math.max(panelWidth / imageWidth, panelHeight / imageHeight);
  // Keep the image anchor reachable even when the visible logo is off-center
  // within a PNG with large transparent margins.
  const unit = Math.min(
    .88 * Math.min(width / inkWidth, height / inkHeight), base * 2.2,
    imageCenterX ? panelWidth / 2 / Math.abs(imageCenterX) : Infinity,
    imageCenterY ? (panelHeight / 2 + Math.sign(imageCenterY) * centerY) / Math.abs(imageCenterY) : Infinity
  );
  return {
    x: -200 * imageCenterX * unit / panelWidth,
    y: 200 * (centerY - imageCenterY * unit) / panelHeight,
    scale: unit / base
  };
}

export function isEmbroideryQuantity(value) {
  return Number.isSafeInteger(value) && value >= 1;
}

export function logoPlacement(layer, analysis, frame) {
  if (!analysis?.bounds || !frame) return null;
  const {panelWidth, panelHeight, left, top, widthFraction, heightFraction} = frame;
  const {imageWidth, imageHeight, bounds} = analysis;
  const scale = Math.max(panelWidth / imageWidth, panelHeight / imageHeight) * (layer.scale || 1);
  const x = Number(layer.x) || 0;
  const y = Number(layer.y) || 0;
  const rotation = Number(layer.rotation) || 0;
  const flipX = !!layer.flipX, flipY = !!layer.flipY;
  const angle = rotation * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  const corners = [
    [bounds.left, bounds.top], [bounds.right, bounds.top],
    [bounds.right, bounds.bottom], [bounds.left, bounds.bottom]
  ];
  // Existing layer controls use signed offsets measured in half-panel units.
  const outside = corners.some(([u, v]) => {
    const dx = (u - .5) * imageWidth * scale * (flipX ? -1 : 1);
    const dy = (v - .5) * imageHeight * scale * (flipY ? -1 : 1);
    const uPlaced = .5 + x / 200 + (dx * cos - dy * sin) / panelWidth;
    const vPlaced = .5 + y / 200 + (dx * sin + dy * cos) / panelHeight;
    return uPlaced < left - 1e-6 || uPlaced > left + widthFraction + 1e-6 ||
      vPlaced < top - 1e-6 || vPlaced > top + heightFraction + 1e-6;
  });
  const width = (bounds.right - bounds.left) * imageWidth * scale;
  const height = (bounds.bottom - bounds.top) * imageHeight * scale;
  return {
    width, height, widthInches: rounded(width), heightInches: rounded(height), outside,
    placement: {zone: EMBROIDERY_ZONE, x, y, scale: layer.scale || 1, rotation, flipX, flipY, crop: {...analysis.crop}, ...(layer.embroideryCrownFit ? {crownFit: true} : {})}
  };
}

export function estimateEmbroidery(config, {styleId, quantity, finish, logo, analysis}) {
  const result = {status: 'quote-required', reason: 'Rates are awaiting approval.'};
  if (!logo || !analysis) return {...result, reason: 'Add one visible logo to the hat’s front panel.'};
  if (analysis.ambiguous) return {...result, reason: 'We’ll review the artwork background. A transparent PNG gives a better estimate.'};
  if (logo.outside) return {...result, reason: 'The logo extends past the embroidery box. We’ll review placement.'};
  const model = config?.stitchModel;
  if (!range(model?.stitchesPerSquareInch, finitePositive) || !finitePositive(model?.lightMaxStitches) ||
      (!finitePositive(model.standardMaxStitches) || model.standardMaxStitches <= model.lightMaxStitches) || !finitePositive(model.minDetailInches) ||
      !range(model.complexityMultiplier, finitePositive) || !finitePositive(model.finishMultiplier?.[finish])) {
    return {...result, reason: 'The stitch estimate needs artwork review.'};
  }
  if (analysis.fineDetail >= .14 || analysis.softDetail || Math.min(logo.width, logo.height) < model.minDetailInches * 4 ||
      (analysis.detailWidth && analysis.detailWidth * logo.width < model.minDetailInches) ||
      (analysis.detailHeight && analysis.detailHeight * logo.height < model.minDetailInches)) {
    return {...result, reason: 'This artwork has fine or soft details. We’ll check what can be stitched at this size.'};
  }
  if (!finitePositive(analysis.coverage) || analysis.coverage > 1) return result;
  const area = logo.width * logo.height * analysis.coverage;
  const complexity = Math.max(0, Math.min(1, analysis.complexity || 0));
  const [simple, complex] = model.complexityMultiplier;
  const multiplier = (simple + (complex - simple) * complexity) * model.finishMultiplier[finish];
  const counts = model.stitchesPerSquareInch.map(density => area * density * multiplier);
  // Round outward to hundreds and select the price tier from the displayed range.
  const stitchCount = [Math.max(1, Math.floor(counts[0] / 100) * 100), Math.ceil(counts[1] / 100) * 100];
  if (!stitchCount.every(Number.isSafeInteger)) return result;
  const tier = stitches => stitches <= model.lightMaxStitches ? 0 : stitches <= model.standardMaxStitches ? 1 : 2;
  const [first, last] = stitchCount.map(tier);
  result.stitchCount = stitchCount;
  result.tierLow = TIERS[first];
  result.tierHigh = TIERS[last];
  const style = config.styles?.[styleId], rates = config.flatCents, discounts = config.discounts;
  if (config.enabled !== true || config.currency !== 'USD' || !cents(style?.blankCents) ||
      !TIERS.every(key => range(rates?.[key], cents)) || !cents(config.digitizingCents) ||
      !cents(config.puffSurchargeCents) || !Array.isArray(discounts) || discounts.length === 0 ||
      discounts.some((row, i) => !Number.isSafeInteger(row?.minQuantity) || !cents(row?.offCents) ||
        (i === 0 ? row.minQuantity !== 1 : row.minQuantity <= discounts[i - 1].minQuantity)) ||
      !Object.hasOwn(EMBROIDERY_FINISHES, finish) || !isEmbroideryQuantity(quantity)) return result;
  const discount = discounts.findLast(row => row.minQuantity <= quantity).offCents;
  const puff = finish === 'puff' ? config.puffSurchargeCents : 0;
  const selectedRates = TIERS.slice(first, last + 1).map(key => rates[key]);
  const unitCents = [
    Math.min(...selectedRates.map(rate => rate[0])), Math.max(...selectedRates.map(rate => rate[1]))
  ].map(labor => style.blankCents + puff + Math.max(0, labor - discount));
  const totalCents = unitCents.map(unit => unit * quantity + config.digitizingCents);
  if (!totalCents.every(Number.isSafeInteger)) return {...result, reason: 'MQD will price this large order in your final quote.'};
  return {
    status: 'estimated', tierLow: result.tierLow, tierHigh: result.tierHigh, stitchCount,
    unitCents, digitizingCents: config.digitizingCents, totalCents, currency: config.currency
  };
}
