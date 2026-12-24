import { crc32 } from './everyday-zip.js';
import { sheetPrintPlan, printQuantities } from './dtf-print-plan.js';

const DPI = 300;
const inch = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });

export function transferProductionSheets(layout) {
  const names = new Map((layout.sources || []).map(source => [source.source, source.originalFilename || source.filename]));
  return layout.sheets.map((sheet, index) => {
    const name = sheet.side || 'sheet-' + (index + 1);
    return {
      name,
      number: index + 1,
      side: sheet.side,
      graphics: sheet.layers.map((layer, layerIndex) => ({
        layer,
        originalName: names.get(layer.source) || 'Artwork ' + layer.source,
        number: layerIndex + 1,
        printFile: sheet.side ? null : 'print/individual/' + name + '/graphic-' + (layerIndex + 1) + '.png'
      }))
    };
  });
}

export function renderTransferMeasurements(section, layout) {
  const host = section.querySelector('#transferMeasurementSheets');
  section.hidden = !layout?.sheets?.length;
  host.replaceChildren();
  if (section.hidden) return;
  const markup = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  if (layout.measurements) host.append(markup('p', measurementSummary(layout)));
  for (const sheet of transferProductionSheets(layout)) {
    const label = sheet.side ? sheet.side[0].toUpperCase() + sheet.side.slice(1) : 'Sheet ' + sheet.number;
    const heading = markup('h4', label + ' · ' + layout.inches + ' × ' + (layout.heightInches ?? layout.inches) + ' in');
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    for (const label of ['Graphic', 'Print size (in)', 'Left / Top (in)']) {
      const col = markup('th', label);
      col.scope = 'col';
      header.append(col);
    }
    const body = table.createTBody();
    for (const { number, layer, originalName } of sheet.graphics) {
      const row = body.insertRow();
      row.append(
        markup('td', number + '. ' + originalName),
        markup('td', inch.format(layer.width) + ' × ' + inch.format(layer.height)),
        markup('td', inch.format(layer.x) + ' / ' + inch.format(layer.y))
      );
    }
    host.append(heading, table);
  }
}

export function transferMeasurementsCsv(layout, plan=sheetPrintPlan(layout)) {
  const rows = [['Sheet','Graphic','Original filename','Width (in)','Height (in)','Left (in)','Top (in)','Individual print PNG','Full sheet PNG']];
  const sheets = transferProductionSheets(layout);
  for (const sheet of sheets) {
    const printed = sheets[plan.bySheet[sheet.number-1].number-1];
    for (const { number, originalName, layer } of sheet.graphics) {
      // Uploaded filenames are data even when a spreadsheet opens the CSV.
      const filename = /^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(originalName) ? "'" + originalName : originalName;
      rows.push([sheet.side || sheet.number,number,filename,layer.width,layer.height,layer.x,layer.y,printed.graphics[number-1].printFile || '','print/' + printed.name + '.png']);
    }
  }
  return rows.map(row => row.map(cell => '"' + String(cell).replaceAll('"', '""') + '"').join(',')).join('\r\n') + '\r\n';
}

// Canvas PNGs can default to screen density. Write the intended print density
// before the image data, replacing any density already supplied by the browser.
export function transferPngAtPrintDensity(bytes) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  const pixelsPerMeter = Math.round(DPI / .0254);
  view.setUint32(0, 9);
  chunk.set([112,72,89,115], 4); // pHYs
  view.setUint32(8, pixelsPerMeter);
  view.setUint32(12, pixelsPerMeter);
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4,17)));

  const parts = [bytes.subarray(0,33), chunk]; // PNG signature and IHDR
  for (let start = 33; start < bytes.length;) {
    const end = start + 12 + data.getUint32(start);
    if (data.getUint32(start + 4) !== 0x70485973) parts.push(bytes.subarray(start,end));
    start = end;
  }
  return new Blob(parts, { type: 'image/png' });
}

function pngChunk(type, data) {
  const bytes = new Uint8Array(data.length + 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  bytes.set(new TextEncoder().encode(type), 4);
  bytes.set(data, 8);
  view.setUint32(data.length + 8, crc32(bytes.subarray(4, data.length + 8)));
  return bytes;
}

// Render oversized artwork in strips so the 300 DPI sheet does not require a
// single canvas larger than browsers support. Rows are compressed as they render.
export async function renderOversizedTransferPng(width, height, draw) {
  const canvas = document.createElement('canvas');
  const header = new Uint8Array(13);
  const headerView = new DataView(header.buffer);
  headerView.setUint32(0, width);
  headerView.setUint32(4, height);
  header.set([8, 6], 8);
  const density = new Uint8Array(9);
  const densityView = new DataView(density.buffer);
  const pixelsPerMeter = Math.round(DPI / .0254);
  densityView.setUint32(0, pixelsPerMeter);
  densityView.setUint32(4, pixelsPerMeter);
  density[8] = 1;
  const parts = [
    Uint8Array.of(137,80,78,71,13,10,26,10),
    pngChunk('IHDR',header), pngChunk('pHYs',density)
  ];
  const compressor = new CompressionStream('deflate');
  const writer = compressor.writable.getWriter();
  const collect = (async () => {
    for await (const bytes of compressor.readable) parts.push(pngChunk('IDAT',bytes));
  })();
  // Register failure handling before writing so an early compressor error is handled.
  collect.catch(() => {});
  try {
    const stride = width * 4 + 1;
    for (let top = 0; top < height; top += 64) {
      const rows = Math.min(64,height-top);
      const scanlines = new Uint8Array(stride*rows);
      for (let left = 0; left < width; left += 4096) {
        canvas.width = Math.min(4096,width-left);
        canvas.height = rows;
        const context = canvas.getContext('2d',{willReadFrequently:true});
        if (!context) throw new Error('Unable to render the oversized transfer.');
        context.translate(-left,-top);
        draw(context);
        const pixels = context.getImageData(0,0,canvas.width,rows).data;
        const tileStride = canvas.width * 4;
        for (let row = 0; row < rows; row++) {
          scanlines.set(pixels.subarray(row*tileStride,(row+1)*tileStride),row*stride+1+left*4);
        }
      }
      // The PNG Sub filter keeps long rows of solid color compact.
      for (let row = 0; row < rows; row++) {
        const offset = row*stride;
        scanlines[offset] = 1;
        for (let i = offset+stride-1; i > offset+4; i--) scanlines[i] -= scanlines[i-4];
      }
      await writer.write(scanlines);
    }
    await writer.close();
    await collect;
    return new Blob([...parts,pngChunk('IEND',new Uint8Array())],{type:'image/png'});
  } catch (error) {
    await writer.abort(error).catch(() => {});
    await collect.catch(() => {});
    throw error;
  } finally {
    canvas.width = canvas.height = 1;
  }
}

function measurementSummary(layout) {
  const { torsoWidth, shirtHeight, sleeveSpan } = layout.measurements;
  return 'Torso ' + torsoWidth + ' in • Collar to hem ' + shirtHeight + ' in • Sleeve edge to sleeve edge '
    + sleeveSpan + ' in • Bleed ' + layout.bleed + ' in per edge';
}

function sourceRectangle(layer, image) {
  const { left, top, right, bottom } = layer.crop || { left:0,top:0,right:0,bottom:0 };
  return [
    left * image.naturalWidth, top * image.naturalHeight,
    (1-left-right) * image.naturalWidth, (1-top-bottom) * image.naturalHeight
  ];
}

function drawLayer(context, layer, image) {
  context.drawImage(image, ...sourceRectangle(layer,image), layer.x * DPI, layer.y * DPI, layer.width * DPI, layer.height * DPI);
}

async function originalGraphic(root, detail, fetchBlob, sheet, layer) {
  const asset = detail.assets.find(asset => asset.zone_name === sheet.name && asset.layer_id === String(layer.source));
  if (!asset?.download_url) throw new Error('Missing original artwork for ' + sheet.name + '.');
  const blob = await fetchBlob(asset.download_url);
  root.file('originals/' + sheet.name + '/' + asset.original_filename, await blob.arrayBuffer());
  return URL.createObjectURL(blob);
}

async function makeAllOverPrints(root, layout, detail, fetchBlob) {
  for (const sheet of transferProductionSheets(layout)) {
    const images = [];
    try {
      for (const {layer} of sheet.graphics) {
        const url = await originalGraphic(root, detail, fetchBlob, sheet, layer);
        const image = new Image();
        images.push({image,layer,url});
        image.src = url;
        await image.decode();
      }
      const blob = await renderOversizedTransferPng(Math.round(layout.inches*DPI),Math.round(layout.heightInches*DPI), context => {
        for (const {layer,image} of images) drawLayer(context,layer,image);
      });
      root.file('print/' + sheet.name + '.png',await blob.arrayBuffer());
    } finally {
      for (const {url} of images) URL.revokeObjectURL(url);
    }
  }
}

async function makeRollPrints(root, layout, detail, fetchBlob) {
  for (const sheet of transferProductionSheets(layout)) {
    const images = [];
    try {
      for (const graphic of sheet.graphics) {
        const {layer,printFile} = graphic;
        const url = await originalGraphic(root, detail, fetchBlob, sheet, layer);
        const image = new Image();
        images.push({image,layer,url});
        image.src = url;
        await image.decode();
        const w=Math.max(1,Math.round(layer.width*DPI)), h=Math.max(1,Math.round(layer.height*DPI));
        const blob=await renderOversizedTransferPng(w,h,context=>{
          context.drawImage(image,...sourceRectangle(layer,image),0,0,w,h);
        });
        root.file(printFile,await blob.arrayBuffer());
      }
      const roll=await renderOversizedTransferPng(3900,36000,context=>{
        for(const {layer,image} of images)drawLayer(context,layer,image);
      });
      root.file('print/'+sheet.name+'.png',await roll.arrayBuffer());
    } finally {
      for(const {url} of images)URL.revokeObjectURL(url);
    }
  }
}

async function printPng(canvas, name) {
  const blob = await new Promise((resolve,reject) => canvas.toBlob(
    result => result ? resolve(result) : reject(new Error('Unable to render ' + name + '.')), 'image/png'
  ));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return transferPngAtPrintDensity(bytes).arrayBuffer();
}

export async function transferProductionZip(detail, fetchBlob) {
  const layout = detail.order.design_json.transfers;
  const plan = sheetPrintPlan(layout);
  const zip = new window.JSZip();
  const root = zip.folder(detail.order.order_number + '-transfers');
  root.file('layout.json', JSON.stringify(layout, null, 2));
  root.file('graphic-measurements.csv', transferMeasurementsCsv(layout, plan));
  if (plan.hasCopies) root.file('PRINT-QUANTITIES.txt', printQuantities(plan, 'print/'));
  if (layout.measurements) {
    root.file('print-instructions.txt', [
      measurementSummary(layout),
      layout.inches + ' × ' + layout.heightInches + ' inches per side at ' + DPI + ' pixels/inch. Print at actual size.',
      'Use print/front.png and print/back.png. These are the full rectangular print areas including bleed.',
      'Check coverage against the actual shirt. Match the customer measurements and apply printer-specific mirroring before pressing.'
    ].join('\n') + '\n');
    await makeAllOverPrints(root, layout, detail, fetchBlob);
    return zip.generateAsync({type:'blob'});
  }
  root.file('print-instructions.txt', [
    layout.inches + ' × ' + (layout.heightInches ?? layout.inches) + ' inches per full sheet at ' + DPI + ' pixels/inch.',
    plan.hasCopies ? 'Print at actual size using the copy counts in PRINT-QUANTITIES.txt.' : 'Print at actual size. Each numbered full-sheet PNG is a separate sheet.',
    'Individual PNGs show each placed artwork after crop, sized to the nearest pixel. Use graphic-measurements.csv for the exact dimensions in inches.',
    'Left and top coordinates are measured from the top-left of each sheet. The layout records stacking from bottom to top.',
    'Originals retain the uploaded resolution. Review the source resolution and printer-specific mirroring before pressing.'
  ].join('\n') + '\n');
  if(layout.sku==='dtf-roll-special' && layout.heightInches===120) {
    if(layout.inches!==13||layout.heightInches!==120)throw new Error('Invalid ten-foot roll dimensions.');
    await makeRollPrints(root,layout,detail,fetchBlob);
    return zip.generateAsync({type:'blob'});
  }
  if(layout.sku==='dtf-roll-special' && (layout.inches!==13||layout.heightInches!==16||layout.sheets.length!==8))throw new Error('Invalid eight-sheet special layout.');
  const graphicCanvas = document.createElement('canvas');
  for (const sheet of transferProductionSheets(layout)) {
    if (plan.bySheet[sheet.number-1].number !== sheet.number) continue;
    const canvas = document.createElement('canvas');
    canvas.width = layout.inches * DPI;
    canvas.height = (layout.heightInches ?? layout.inches) * DPI;
    const context = canvas.getContext('2d');
    for (const { layer, printFile } of sheet.graphics) {
      const url = await originalGraphic(root, detail, fetchBlob, sheet, layer);
      const image = new Image();
      try {
        image.src = url;
        await image.decode();
        drawLayer(context, layer, image);
        const source = sourceRectangle(layer,image);
        graphicCanvas.width = Math.max(1, Math.round(layer.width * DPI));
        graphicCanvas.height = Math.max(1, Math.round(layer.height * DPI));
        graphicCanvas.getContext('2d').drawImage(image, ...source, 0, 0, graphicCanvas.width, graphicCanvas.height);
        root.file(printFile, await printPng(graphicCanvas,printFile));
      } finally {
        URL.revokeObjectURL(url);
        graphicCanvas.width = graphicCanvas.height = 1;
      }
    }
    root.file('print/' + sheet.name + '.png', await printPng(canvas,sheet.name));
    canvas.width = canvas.height = 1;
  }
  return zip.generateAsync({type:'blob'});
}
