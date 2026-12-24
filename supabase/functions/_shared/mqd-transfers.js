export const TRANSFERS = Object.freeze({
  'dtf-sheet': { name: 'DTF gang sheets', inches: 12, heightInches: 16, cents: 1000 },
  'dtf-roll-special': { name: 'DTF 10-foot special', inches: 13, heightInches: 16, cents: 6000 },
  'sublimation-square': { name: 'Sublimation square', inches: 15, cents: 1000 },
  'sublimation-all-over': { name: 'Full-graphic sublimation', cents: 2500 }
});

export const isTransfer = id => Object.hasOwn(TRANSFERS, id);
export const dtfCents = count => Math.floor(count / 3) * 2500 + count % 3 * 1000;

const allOverSku = 'sublimation-all-over';
const sides = ['front', 'back'];
const round = value => Math.round(value * 100) / 100;
const validMeasure = value => typeof value === 'number' && value > 0 && value <= 60 && round(value) === value;
const validBleed = value => value === 0 || validMeasure(value) && value <= 2;

export const ALL_OVER_PRODUCTION = Object.freeze({ maxWidth: 50, maxHeight: 36, bleed: 0.5 });

function allOverDimensions(measurements, bleed) {
  const { torsoWidth, shirtHeight, sleeveSpan } = measurements || {};
  if (![torsoWidth, shirtHeight, sleeveSpan].every(validMeasure) || torsoWidth >= sleeveSpan || !validBleed(bleed)) {
    throw new Error('Enter the flat shirt measurements in inches. The sleeve span must be wider than the torso.');
  }
  return {
    measurements: { torsoWidth, shirtHeight, sleeveSpan },
    bleed,
    inches: round(sleeveSpan + bleed * 2),
    heightInches: round(shirtHeight + bleed * 2)
  };
}

function coversSheet(layer, width, height) {
  const tolerance = 1e-8;
  return layer.x <= tolerance && layer.y <= tolerance &&
    layer.x + layer.width >= width - tolerance && layer.y + layer.height >= height - tolerance;
}

function checkoutAllOver(layout, count) {
  if (count !== 1 || layout.sheets?.length !== sides.length || layout.units !== 'inches') return false;
  try {
    const { inches, heightInches } = allOverDimensions(layout.measurements, layout.bleed);
    return layout.inches === inches && layout.heightInches === heightInches && sides.every((side, index) => {
      const sheet = layout.sheets[index];
      return sheet?.side === side && sheet.layers?.some(layer => coversSheet(layer, inches, heightInches));
    });
  } catch {
    return false;
  }
}

export function transferItemName(layout) {
  const name = TRANSFERS[layout.sku].name;
  if (layout.sku === allOverSku) {
    const { torsoWidth, shirtHeight, sleeveSpan } = layout.measurements;
    return name + ' • ' + torsoWidth + ' in torso / ' + shirtHeight + ' in height / ' + sleeveSpan + ' in sleeve span';
  }
  if(layout.sku==='dtf-roll-special' && layout.heightInches===16) return name + ' • 8 pre-cut 13 × 16 in sheets';
  return name + ' • ' + layout.inches + ' × ' + (layout.heightInches ?? layout.inches) + ' in';
}

function transferCrop(value) {
  if (value === undefined) return undefined;
  const { left, top, right, bottom } = value || {};
  if (![left, top, right, bottom].every(edge => Number.isFinite(edge) && edge >= 0) || left + right > .95 + 1e-8 || top + bottom > .95 + 1e-8) {
    throw new Error('Leave at least 5% of the artwork on each axis when cropping.');
  }
  return left || top || right || bottom ? { left, top, right, bottom } : undefined;
}

export function transferLayout(payload, allOver = null) {
  const sku = payload?.sku;
  const custom = sku === allOverSku;
  if (!isTransfer(sku) || custom && !allOver) throw new Error('This transfer is unavailable for ordering.');
  const product = TRANSFERS[sku];
  if(sku==='dtf-roll-special' && (payload.heightInches!==16 || payload.studio || payload.sheets?.length!==8)) throw new Error('Each special includes exactly eight separate 13 × 16 in sheets. Pre-screen artwork before uploading it.');
  const dimensions = custom ? allOverDimensions(payload.measurements, allOver.bleed) : {
    inches: product.inches,
    heightInches: payload.heightInches ?? product.inches
  };
  const { inches, heightInches } = dimensions;
  if (custom && (inches > allOver.maxWidth || heightInches > allOver.maxHeight)) {
    throw new Error('These measurements exceed the available print area, including bleed.');
  }
  if (payload.heightInches !== undefined && (custom || !product.heightInches || heightInches !== product.heightInches)) {
    throw new Error('This transfer size is unavailable for ordering.');
  }
  if (custom && payload.sheets?.length !== sides.length) throw new Error('Add artwork to both the front and the back.');
  if (!Array.isArray(payload.sheets) || !payload.sheets.length || payload.sheets.length > 20) throw new Error('Add between 1 and 20 sheets per design.');
  let fileCount = 0;
  const sheets = payload.sheets.map((sheet, index) => {
    if (!Array.isArray(sheet?.layers) || !sheet.layers.length || sheet.layers.length > 24) {
      throw new Error(custom ? 'Add artwork to both the front and the back.' : 'Every sheet needs at least one graphic.');
    }
    const layers = sheet.layers.map(layer => {
      const { x, y, width, height } = layer || {};
      const edges = [x, y, width, height];
      const outsideSheet = x < -1e-8 || y < -1e-8 || x + width > inches + 1e-8 || y + height > heightInches + 1e-8;
      const intersects = x < inches && y < heightInches && x + width > 0 && y + height > 0;
      if (!edges.every(Number.isFinite) || width <= 0 || height <= 0 ||
        (custom ? !intersects || width > inches * 100 || height > heightInches * 100 : outsideSheet)) {
        throw new Error('Keep graphics inside the print boundary.');
      }
      if (++fileCount > 64) throw new Error('A design can include up to 64 graphics.');
      const crop = transferCrop(layer?.crop);
      return { source: fileCount, x, y, width, height, ...(crop ? { crop } : {}) };
    });
    if (custom && !layers.some(layer => coversSheet(layer, inches, heightInches))) {
      throw new Error('Fit one graphic to the full print area on each side.');
    }
    return { ...(custom ? { side: sides[index] } : {}), layers };
  });
  return {
    sku,
    ...(custom ? dimensions : { inches, ...(heightInches !== inches ? { heightInches } : {}) }),
    sheets, units: 'inches', fileCount
  };
}

// Sort by stable order reference so checkout and its payment webhook allocate
// each complete group of three identically, including across separate cart rows.
export function transferOrderPrices(orders, items) {
  const prices = new Map();
  let dtfCount = 0;
  for (const order of [...orders].sort((a,b) => a.order_number.localeCompare(b.order_number))) {
    const item = items.get(order.id);
    const sku = item?.product_id ?? order.product_id;
    if (!isTransfer(sku)) continue;
    const details = order.design_json;
    const count = item?.quantity;
    const layout = details?.transfers;
    const custom = sku === allOverSku;
    if ((order.product_id && order.product_id !== sku) || item?.order_options?.length !== 0 ||
      order.engine_calibration !== 'transfers-2d-v1' || order.status === 'draft' || details?.productionReady !== true ||
      layout?.sku !== sku || !Number.isInteger(count) || count < 1 || count > 20 ||
      (custom ? !checkoutAllOver(layout, count) : (sku==='dtf-roll-special' ? !(layout.inches===13 && (layout.heightInches===120 && layout.sheets?.length===count || layout.heightInches===16 && count===1 && layout.sheets?.length===8)) : layout.sheets?.length !== count || layout.inches !== TRANSFERS[sku].inches || layout.heightInches !== undefined && layout.heightInches !== TRANSFERS[sku].heightInches))) {
      throw new Error('A transfer is missing its production layout or has an invalid quantity.');
    }
    const cents = sku === 'dtf-sheet'
      ? dtfCents(dtfCount + count) - dtfCents(dtfCount)
      : TRANSFERS[sku].cents * count;
    if (sku === 'dtf-sheet') dtfCount += count;
    prices.set(order.id, { cents, count, name: TRANSFERS[sku].name, inches: layout.inches, heightInches: layout.heightInches ?? layout.inches, ...(custom ? { itemName: transferItemName(layout) } : {}) });
  }
  return prices;
}

export function transferCheckoutLine(order, price, test = false) {
  const description = order.product_id === 'dtf-roll-special' ? price.name + (price.heightInches===16 ? ' • 8 pre-cut 13 × 16 in sheets • 8 extra inches free' : ' • legacy 13 × 120 in layout • '+price.count+' pack(s)') : price.itemName ? price.itemName + ' • 1 front-and-back set'
    : price.name + ' • ' + price.inches + ' × ' + (price.heightInches ?? price.inches) + ' in • ' + price.count + (price.count === 1 ? ' individual sheet' : ' individual sheets');
  const name = (test ? '[SANDBOX TEST] ' : '') + description;
  return { price_data: { currency: 'usd', unit_amount: price.cents, product_data: {
    name, metadata: { order_number: order.order_number, product_id: order.product_id }
  } }, quantity: 1 };
}
