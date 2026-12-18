// Shared by the print worker, the single-thread fallback and the test runner.
function printEngine(emit, makeCanvas, decode) {
  'use strict'
  const clip = x => Math.max(0, Math.min(1, x))
  const pause = () => new Promise(resolve => setTimeout(resolve, 0))
  const close = im => { if (im && im.close) im.close() }
  let current, scratch, plates = {}, activeJob = null
  function surface(w, h) {
    const c = makeCanvas(w, h)
    const ctx = c.getContext('2d', {willReadFrequently: true, colorSpace: 'srgb'})
    if (!ctx) throw Error('Image memory is full. Try a smaller size.')
    return ctx
  }

  // Inspect the perimeter separately so a transparent cutout keeps its colors.
  function analyze(img) {
    const ctx = surface(96, 96)
    ctx.drawImage(img, 0, 0, 96, 96)
    const data = ctx.getImageData(0, 0, 96, 96).data
    let dark = 0, light = 0, border = 0, clear = 0, weight = 0, mean = 0
    let nearBlack = 0, nearWhite = 0, lights = 0, darks = 0
    for (let y = 0, i = 0; y < 96; y++) for (let x = 0; x < 96; x++, i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3] / 255
      weight += a
      mean += (r * .2126 + g * .7152 + b * .0722) * a
      if (a > .7 && Math.max(r,g,b) > 48) lights++
      if (a > .7 && Math.min(r,g,b) < 207) darks++
      if (Math.min(x, 95 - x, y, 95 - y) >= 3) continue
      border++
      if (a > .98 && Math.max(r,g,b) < 14) nearBlack++
      if (a > .98 && Math.min(r,g,b) > 241) nearWhite++
      if (a < .5) clear++
      else if (Math.max(r, g, b) < 48) dark++
      else if (Math.min(r, g, b) > 207) light++
    }
    const auto = clear / border > .45 ? 'none' :
      dark / border > .55 ? 'black' : light / border > .55 ? 'white' : 'none'
    const edge = clear > .08*border ? null :
      nearBlack > .65*border && lights > 3 ? 'black' :
      nearWhite > .65*border && darks > 3 ? 'white' : null
    return {w: img.width, h: img.height, auto, edge, lightFabric: mean / Math.max(.01, weight) < 110}
  }

  // Flood only an opaque neutral background connected to the outer edge.
  // Cache the topology in source coordinates for consistent proof and strip output.
  function backgroundMask(job) {
    if (job.mask) return job.mask
    const {w:iw,h:ih,edge} = job.meta
    const f = Math.min(1,2048/Math.max(iw,ih))
    const w = Math.max(1,Math.round(iw*f)), h = Math.max(1,Math.round(ih*f))
    const ctx = surface(w,h)
    ctx.drawImage(job.img,0,0,w,h)
    const src = ctx.getImageData(0,0,w,h).data
    const mask = new Uint8Array(w*h), queue = new Uint32Array(w*h)
    let length = 0, head = 0, tolerance = 10
    function mark(p) {
      if (mask[p] || src[p*4+3]<246) return
      const i = p*4
      const diff = edge==='black' ? Math.max(src[i],src[i+1],src[i+2]) :
        255-Math.min(src[i],src[i+1],src[i+2])
      if (diff > tolerance) return
      mask[p] = 1
      queue[length++] = p
    }
    for(let x=0;x<w;x++) {mark(x);mark((h-1)*w+x)}
    for(let y=0;y<h;y++) {mark(y*w);mark(y*w+w-1)}
    function expand() {
      const p = queue[head++], x = p%w
      if (x) mark(p-1)
      if (x<w-1) mark(p+1)
      if (p>=w) mark(p-w)
      if (p<w*(h-1)) mark(p+w)
    }
    while(head<length) expand()
    // Allow a narrow antialias fringe without flooding the interior shadows.
    tolerance = 35
    head = 0
    const feather = Math.max(1, Math.round(.003 * Math.min(w,h)))
    for (let i=0;i<feather;i++) {
      const limit = length
      while(head<limit) expand()
    }
    return job.mask = {mask,w,h}
  }

  // Smallest fraction of opaque ink that can reproduce each channel over
  // the chosen fabric. The limiting channel determines the dot area.
  function channelDistance(base) {
    const levels = new Uint8Array(256)
    for (let c=0; c<256; c++) {
      const d = c-base
      levels[c] = d===0 ? 0 : Math.round(255*Math.abs(d)/(d<0 ? base : 255-base))
    }
    return levels
  }

  // Convert each clustered spot function into an area rank. A 25% patch
  // covers 25% of the screen regardless of the selected dot geometry.
  function screen(shape) {
    if (plates[shape]) return plates[shape]
    const n = 512 * 512, order = new Uint16Array(n), counts = new Uint32Array(65536)
    for (let y = 0, i = 0; y < 512; y++) for (let x = 0; x < 512; x++, i++) {
      const u = Math.abs(x - 255.5) / 256, v = Math.abs(y - 255.5) / 256
      const f = shape === 'lines' ? v : shape === 'diamond' ? (u + v) / 2 :
        shape === 'ellipse' ? (u * u + 2.25 * v * v) / 3.25 : (u * u + v * v) / 2
      const idx = Math.round(f * 65535)
      order[i] = idx
      counts[idx]++
    }
    let total = 0
    for (let i = 0; i < counts.length; i++) {
      const k = counts[i]
      counts[i] = Math.round((total + k / 2) * 65535 / n)
      total += k
    }
    for (let i = 0; i < n; i++) order[i] = counts[order[i]]
    plates[shape] = order
    return order
  }
  function dimensions(meta, s) {
    const w = Math.round(s.width * s.ppi)
    const h = Math.max(1, Math.round(w * meta.h / meta.w))
    return {w, h}
  }
  function curve(s) {
    const values = new Float64Array(256)
    const gain = Math.pow(2, s.gain / 40), slope = Math.pow(2, s.contrast / 60)
    for (let i = 0; i <= 255; i++) {
      const x = clip((i / 255 - .5) * slope + .5)
      const t = x * gain / (1 + x * (gain - 1))
      values[i] = t
    }
    return values
  }
  // For the regular-dot option, prefilter a small tone map and sample one
  // alpha-weighted color at each rotated cell center, keeping the source mask.
  function toneMap(job, s) {
    const cols = Math.round(s.width * s.ppi) / s.ppi * s.lpi
    const rows = cols * job.meta.h / job.meta.w
    const factor = Math.min(1.6, Math.sqrt(8000000 / (cols * rows)), 6000 / Math.max(cols,rows))
    const w = Math.max(1, Math.round(cols * factor)), h = Math.max(1, Math.round(rows * factor))
    if (job.map?.w === w && job.map.h === h && job.map.cols === cols) return job.map
    const ctx = surface(w,h)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(job.img,0,0,w,h)
    const pixels = ctx.getImageData(0,0,w,h).data
    job.map = {w,h,cols,xScale:w/cols,yScale:h/rows,pixels}
    return job.map
  }
  function cellColor(map, x, y) {
    const {w,h,pixels} = map
    x = Math.max(0, Math.min(w-1,x * map.xScale + (w-1)/2))
    y = Math.max(0, Math.min(h-1,y * map.yScale + (h-1)/2))
    const left = Math.floor(x), top = Math.floor(y), u = x-left, v = y-top
    const a = (w*top + left)*4, b = left===w-1 ? a : a+4
    const c = top===h-1 ? a : a+w*4, d = c+b-a
    const m = pixels[a+3]*(1-u)*(1-v), n = pixels[b+3]*u*(1-v)
    const p = pixels[c+3]*(1-u)*v, q = pixels[d+3]*u*v, weight = m+n+p+q
    if (!weight) return -1
    const ch = i => Math.round((pixels[a+i]*m+pixels[b+i]*n+pixels[c+i]*p+pixels[d+i]*q)/weight)
    return (ch(0)<<16) | (ch(1)<<8) | ch(2)
  }
  // x0/y0 are in raster pixels. Every band uses the same global screen phase.
  function raster(job, s, region, original = false) {
    const {x0, y0, w, h, fullW, fullH, proof} = region
    if (!scratch || scratch.canvas.width !== w || scratch.canvas.height !== h)
      scratch = surface(w, h)
    const ctx = scratch
    ctx.clearRect(0, 0, w, h)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(job.img, -x0, -y0, fullW, fullH)
    const pixels = ctx.getImageData(0, 0, w, h)
    if (original) return pixels
    const data = pixels.data, pattern = screen(s.shape), mono = s.ink === 'single'
    const knockout = s.remove === 'auto' ? job.meta.auto : s.remove
    const keep = knockout === 'none', white = knockout === 'white', match = knockout === 'shirt'
    const fabric = parseInt((s.shirt || '#000000').slice(1),16)
    const br = fabric>>16, bg = fabric>>8&255, bb = fabric&255
    const light = s.shirt ? (.2126*br+.7152*bg+.0722*bb >= 145) : white || (keep && job.meta.lightFabric)
    const rgb = s.autoInk ? (light ? 0 : 0xffffff) : parseInt(s.color.slice(1), 16)
    const dr = match && channelDistance(br), dg = match && channelDistance(bg), db = match && channelDistance(bb)
    const edge = job.meta.edge
    const mask = match && s.clean && edge && (edge==='white' ? fabric!==0xffffff : fabric!==0) ? backgroundMask(job) : null
    const ir = rgb >> 16, ig = rgb >> 8 & 255, ib = rgb & 255
    const gain = curve(s), floor = s.floor / 100
    const scale = s.lpi * Math.round(s.width * s.ppi) / s.ppi / fullW
    const rad = s.angle * Math.PI / 180
    const cos = Math.cos(rad), sin = Math.sin(rad)
    const dx = cos * scale * 512, dy = sin * scale * 512
    const map = s.sampling === 'cell' ? toneMap(job,s) : null
    let lastU, lastV, rgbCell
    const supersample = proof && scale > .22
    const du = (dx + dy) * .25, dv = (dx - dy) * .25
    let sum = 0
    for (let y = 0, i = 0; y < h; y++) {
      const maskY = mask && Math.floor((y+y0+.5)*mask.h/fullH)*mask.w
      const row = y + y0 + .5 - fullH / 2
      const col = x0 + .5 - fullW / 2
      let u = 33554688 + row * dy + col * dx, v = 33554688 + row * dx - col * dy
      for (let x = 0; x < w; x++, i += 4, u += dx, v -= dy) {
        const alpha = data[i + 3]
        if (alpha === 0) continue
        let r = data[i], g = data[i + 1], b = data[i + 2]
        if (mask && mask.mask[maskY+Math.floor((x+x0+.5)*mask.w/fullW)] &&
          (edge==='black' ? Math.max(r,g,b)<46 : Math.min(r,g,b)>209)) {
          data[i] = data[i+1] = data[i+2] = data[i+3] = 0
          continue
        }
        if (map) {
          const cellU = (u >> 9) - 65536, cellV = (v >> 9) - 65536
          if (lastU !== cellU || lastV !== cellV) {
            lastU = cellU
            lastV = cellV
            rgbCell = cellColor(map, cellU*cos - cellV*sin, cellU*sin + cellV*cos)
          }
          if (rgbCell >= 0) {
            r = rgbCell >> 16
            g = rgbCell >> 8 & 255
            b = rgbCell & 255
          }
        }
        let level
        if (match) {
          const near = Math.max(Math.abs(r-br),Math.abs(g-bg),Math.abs(b-bb))
          level = near<=3 ? 0 : Math.max(dr[r],dg[g],db[b])
        } else if (keep) {
          // A color screen with open spaces even in opaque, flat artwork.
          const value = (.2126 * r + .7152 * g + .0722 * b) / 255
          level = Math.round(255 * (.56 + .38 * (light ? 1 - value : value)))
        } else if (mono) {
          const gray = Math.round(.2126 * r + .7152 * g + .0722 * b)
          level = white ? 255 - gray : gray
        } else {
          level = white ? 255 - Math.min(r, g, b) : Math.max(r, g, b)
        }
        let area = gain[level] * (alpha / 255)
        if (area < floor || level === 0) area = 0
        if (area > 1 - floor) area = 1
        const t = area * 65536
        let a = 0
        if (area >= 1) a = 255
        else if (area > 0) {
          if (supersample) {
            const n = (pattern[((u + du) & 511) + (((v + dv) & 511) << 9)] < t) +
              (pattern[((u - du) & 511) + (((v - dv) & 511) << 9)] < t) +
              (pattern[((u + dv) & 511) + (((v - du) & 511) << 9)] < t) +
              (pattern[((u - dv) & 511) + (((v + du) & 511) << 9)] < t)
            a = Math.round(n * 63.75)
          } else a = pattern[(u & 511) + ((v & 511) << 9)] < t ? 255 : 0
        }
        sum += a
        if (!a) {
          data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0
          continue
        }
        data[i + 3] = a
        if (mono) {
          data[i] = ir
          data[i + 1] = ig
          data[i + 2] = ib
        } else if (match) {
          const mult = 255 / level
          data[i] = br + (r-br)*mult
          data[i+1] = bg + (g-bg)*mult
          data[i+2] = bb + (b-bb)*mult
        } else if (keep && map) {
          data[i] = r
          data[i + 1] = g
          data[i + 2] = b
        } else if (!keep) {
          // Remove the black/white matte from the remaining opaque colors.
          const base = white ? 255 : 0, mult = 255 / level
          data[i] = base + (r - base) * mult
          data[i + 1] = base + (g - base) * mult
          data[i + 2] = base + (b - base) * mult
        }
      }
    }
    return {data, width: w, height: h, sum}
  }
  function proof(job, s, view) {
    const dims = dimensions(job.meta, s)
    const ratio = view.fit ? Math.min(1, view.extent / Math.max(dims.w, dims.h)) : 1
    const fullW = Math.max(1, Math.round(dims.w * ratio)), fullH = Math.max(1, Math.round(dims.h * ratio))
    const w = view.fit ? fullW : Math.min(fullW, view.w)
    const h = view.fit ? fullH : Math.min(fullH, view.h)
    const x0 = view.fit ? 0 : Math.round(Math.min(fullW - w, Math.max(0, view.cx * fullW - w / 2)))
    const y0 = view.fit ? 0 : Math.round(Math.min(fullH - h, Math.max(0, view.cy * fullH - h / 2)))
    if (!view.fit && !view.original && fullW <= 24000) {
      const band = bandSize(fullW), data = new Uint8ClampedArray(w * h * 4)
      for (let y = Math.floor(y0 / band) * band; y < y0 + h; y += band) {
        const bh = Math.min(band, fullH - y)
        const strip = raster(job, s, {x0:0, y0:y, w:fullW, h:bh, fullW, fullH})
        for (let r = Math.max(y, y0); r < Math.min(y + bh, y0 + h); r++) {
          const from = ((r - y) * fullW + x0) * 4
          data.set(strip.data.subarray(from, from + w * 4), (r - y0) * w * 4)
        }
      }
      return {data, w, h, x0, y0, fullW, fullH}
    }
    const {data, sum} = raster(job, s, {x0,y0,w,h,fullW,fullH,proof: ratio < 1}, view.original)
    return {data, w, h, x0, y0, fullW, fullH, empty: view.fit && sum === 0}
  }

  // PNG chunks use big-endian integers and CRC-32 over type plus payload.
  const crcTable = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) c = (c & 1) ? (c >>> 1) ^ 0xedb88320 : c >>> 1
    crcTable[i] = c
  }
  function crc32(buf, crc = 0) {
    let c = ~crc
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8)
    return ~c >>> 0
  }
  function be(n) { return Uint8Array.of(n >>> 24, n >>> 16, n >>> 8, n) }
  function chunk(name, data = new Uint8Array()) {
    const tag = new TextEncoder().encode(name)
    return [be(data.length), tag, data, be(crc32(data, crc32(tag)))]
  }
  function resolution(ppi) {
    const ppm = be(Math.round(ppi / .0254))
    return chunk('pHYs', Uint8Array.of(...ppm, ...ppm, 1))
  }
  function check(token) {
    if (token.cancelled) throw Error('Cancelled')
  }
  const bandSize = w => Math.max(1, Math.min(384, Math.floor(850000 / w)))
  async function png(job, s, token, progress) {
    const {w, h} = dimensions(job.meta, s)
    if (w * h > 120000000 || Math.max(w, h) > 24000)
      throw Error('Reduce width or resolution to stay within 120 MP and 24,000 px per side.')
    const stream = typeof CompressionStream === 'function' ? new CompressionStream('deflate') : null
    if (!stream && (w * h > 16000000 || Math.max(w, h) > 8192))
      throw Error('This browser needs a smaller image. Use a recent browser for large exports.')
    const fallback = stream ? null : surface(w, h)
    const writer = stream?.writable.getWriter()
    const parts = [Uint8Array.of(137,80,78,71,13,10,26,10),
      ...chunk('IHDR', Uint8Array.of(...be(w),...be(h),8,6,0,0,0)),
      ...chunk('sRGB', Uint8Array.of(0)), ...resolution(s.ppi)]
    let streamError
    const reading = stream && (async () => {
      const reader = stream.readable.getReader()
      for (;;) {
        const {value, done} = await reader.read()
        if (done) return
        if (value.length) parts.push(...chunk('IDAT', value))
      }
    })().catch(e => {streamError = e})
    const band = bandSize(w)
    let sum = 0
    try {
      for (let y = 0; y < h; y += band) {
        check(token)
        const bh = Math.min(band, h - y)
        const block = raster(job, s, {x0: 0, y0: y, w, h: bh, fullW: w, fullH: h})
        sum += block.sum
        if (writer) {
          const stride = w * 4
          const rows = new Uint8Array((stride + 1) * bh)
          for (let row = 0; row < bh; row++)
            rows.set(block.data.subarray(row * stride, (row + 1) * stride), row * (stride + 1) + 1)
          await writer.write(rows)
        } else fallback.putImageData(new ImageData(block.data, w, bh), 0, y)
        progress((y + bh) / h * .98)
        await pause()
      }
      check(token)
      if (!sum) throw Error('The output is empty. Try a different knockout or a lower threshold.')
      if (writer) {
        await writer.close()
        await reading
        if (streamError) throw streamError
        return new Blob([...parts,...chunk('IEND')], {type: 'image/png'})
      }
      const c = fallback.canvas
      const blob = c.convertToBlob ? await c.convertToBlob({type:'image/png'}) :
        await new Promise(resolve => c.toBlob(resolve, 'image/png'))
      if (!blob) throw Error('Could not save this size. Reduce width or resolution.')
      const bytes = new Uint8Array(await blob.arrayBuffer()), dv = new DataView(bytes.buffer)
      const fixed = [bytes.subarray(0, 33), ...resolution(s.ppi)]
      for (let i = 33; i < bytes.length;) {
        const end = i + 12 + dv.getUint32(i)
        if (dv.getUint32(i+4) !== 0x70485973) fixed.push(bytes.subarray(i, end))
        i = end
      }
      return new Blob(fixed, {type:'image/png'})
    } catch (e) {
      if (writer) await writer.abort().catch(() => {})
      throw e
    }
  }
  function filename(name, s) {
    const stem = name.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9_.-]+/g, '-').slice(0, 90)
    return (stem || 'artwork') + (s.printTag ? '-'+s.printTag : '') + '-' + s.width + 'in-' + s.ppi + 'ppi-' + s.lpi + 'lpi.png'
  }
  // Stored ZIP members. PNG pixels are already compressed.
  function zip() {
    const pieces = [], directory = [], enc = new TextEncoder()
    let offset = 0, size = 0, count = 0
    const le2 = n => [n, n >>> 8], le4 = n => [...le2(n), ...le2(n >>> 16)]
    const now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1
    const date = (now.getFullYear() - 1980) << 9 | (now.getMonth()+1) << 5 | now.getDate()
    return {
      async add(file, name) {
        if (offset + file.size > 1000000000) throw Error('This ZIP exceeds 1 GB. Split the batch into smaller groups.')
        const tag = enc.encode(String(++count).padStart(2, '0') + '-' + name)
        const reader = file.stream().getReader()
        let crc = 0
        while (true) {
          const {done, value} = await reader.read()
          if (done) break
          crc = crc32(value, crc)
        }
        const basic = [20,0,0,8,0,0,...le2(time),...le2(date),...le4(crc),
          ...le4(file.size),...le4(file.size),...le2(tag.length),0,0]
        const local = Uint8Array.of(80,75,3,4,...basic,...tag)
        const item = Uint8Array.of(80,75,1,2,20,0,...basic,0,0,0,0,0,0,0,0,0,0,...le4(offset),...tag)
        pieces.push(local, file)
        directory.push(item)
        offset += local.length + file.size
        size += item.length
      },
      finish() {
        return new Blob([...pieces,...directory,Uint8Array.of(80,75,5,6,0,0,0,0,...le2(count),
          ...le2(count),...le4(size),...le4(offset),0,0)], {type:'application/zip'})
      }
    }
  }
  async function open(blob) {
    let img
    try { img = await decode(blob) }
    catch { throw Error('Could not read the image. Try a PNG, JPEG or WebP file.') }
    if (!img.width || !img.height || img.width * img.height > 100000000) {
      close(img)
      throw Error('Choose an image up to 100 megapixels.')
    }
    return {img, meta:analyze(img)}
  }
  let newest = 0
  return async function handle(msg) {
    const {op, id, s} = msg
    if (op === 'cancel') { if (activeJob) activeJob.cancelled = true; return }
    try {
      if (op === 'open') {
        newest = id
        const next = await open(msg.file)
        if (newest !== id) { close(next.img); return }
        close(current?.img)
        current = next
        emit({op, id, meta:current.meta})
      } else if (op === 'proof') {
        const result = proof(current, s, msg.view)
        emit({op,id,...result},[result.data.buffer])
      } else if (op === 'export') {
        const token = activeJob = {cancelled:false}
        const files = msg.files, batch = files?.length > 1, count = batch ? files.length : 1
        const pack = batch ? zip() : null
        let result
        for (let i = 0; i < count; i++) {
          check(token)
          const job = batch ? await open(files[i]) : current
          try {
            const blob = await png(job, s, token, part =>
              emit({op:'progress',id,done: (i + part) / count,index:i+1,count}))
            if (batch) await pack.add(blob, filename(files[i].name, s))
            else result = blob
          } catch (e) {
            if (batch && !token.cancelled) throw Error(files[i].name + ' — ' + e.message)
            throw e
          } finally { if (batch) close(job.img) }
        }
        check(token)
        emit({op, id, blob: batch ? pack.finish() : result, name: batch ? 'MQD-'+(s.printTag || 'halftones')+'.zip' : filename(msg.name, s)})
      }
    } catch (err) {emit({op,id,error:err.message || 'Unable to process the image.'})}
    finally {if (op === 'export') {activeJob = null; scratch = null}}
  }
}
if (typeof module !== 'undefined' && module.exports) module.exports = printEngine
