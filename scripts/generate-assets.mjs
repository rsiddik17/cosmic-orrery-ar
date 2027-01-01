import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import jpeg from 'jpeg-js';
import { CompilerBase } from '../node_modules/mind-ar/src/image-target/compiler-base.js';
import { buildTrackingImageList } from '../node_modules/mind-ar/src/image-target/image-list.js';
import { extractTrackingFeatures } from '../node_modules/mind-ar/src/image-target/tracker/extract-utils.js';
import '../node_modules/mind-ar/src/image-target/detector/kernels/cpu/index.js';

const ROOT = path.resolve('.');
const TARGETS_DIR = path.join(ROOT, 'public/targets');
const ORBIT_TEX_DIR = path.join(ROOT, 'public/textures/orbit');
const DETAIL_TEX_DIR = path.join(ROOT, 'public/textures/detail');

for (const dir of [TARGETS_DIR, ORBIT_TEX_DIR, DETAIL_TEX_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

// ============================================================================
// Pure-JS PNG Encoder (RGBA -> PNG)
// ============================================================================
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // None filter
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ============================================================================
// Pure-JS A5 Landscape PDF Writer (embeds JPEG image cleanly at 210x148 mm)
// ============================================================================
function buildA5LandscapePdf(jpegBuffer, imgWidth, imgHeight) {
  // A5 Landscape: 210mm x 148mm -> 595.28 x 419.53 pt
  const pageW = 595.28;
  const pageH = 419.53;
  const objects = [];

  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj(''); // placeholder 1
  const pagesId = addObj(''); // placeholder 2
  const pageId = addObj(''); // placeholder 3
  const imgId = addObj(
    Buffer.concat([
      Buffer.from(
        `<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBuffer.length} >>\nstream\n`,
        'latin1'
      ),
      jpegBuffer,
      Buffer.from('\nendstream', 'latin1'),
    ])
  );
  const contentStream = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentId = addObj(
    `<< /Length ${Buffer.byteLength(contentStream, 'latin1')} >>\nstream\n${contentStream}endstream`
  );

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageId} 0 R] /Count 1 >>`;
  objects[pageId - 1] = `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`;

  const chunks = [Buffer.from('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n', 'latin1')];
  const offsets = [0];
  let cursor = chunks[0].length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(cursor);
    const head = Buffer.from(`${i + 1} 0 obj\n`, 'latin1');
    const body = Buffer.isBuffer(objects[i]) ? objects[i] : Buffer.from(objects[i], 'latin1');
    const tail = Buffer.from('\nendobj\n', 'latin1');
    chunks.push(head, body, tail);
    cursor += head.length + body.length + tail.length;
  }

  const xrefStart = cursor;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(chunks);
}

// ============================================================================
// Pure-JS 2D Rasterizer for Observatory Editorial Star-Map Marker
// ============================================================================
class PixelCanvas {
  constructor(width, height, bg = [11, 14, 20, 255]) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const o = i * 4;
      this.data[o] = bg[0];
      this.data[o + 1] = bg[1];
      this.data[o + 2] = bg[2];
      this.data[o + 3] = bg[3];
    }
  }

  blendPixel(x, y, r, g, b, a = 1) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height || a <= 0) return;
    const o = (iy * this.width + ix) * 4;
    const alpha = Math.min(1, Math.max(0, a));
    const inv = 1 - alpha;
    this.data[o] = Math.round(this.data[o] * inv + r * alpha);
    this.data[o + 1] = Math.round(this.data[o + 1] * inv + g * alpha);
    this.data[o + 2] = Math.round(this.data[o + 2] * inv + b * alpha);
    this.data[o + 3] = 255;
  }

  fillRect(x, y, w, h, color) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w));
    const y1 = Math.min(this.height, Math.ceil(y + h));
    const [r, g, b, a = 1] = color;
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.blendPixel(px, py, r, g, b, a);
      }
    }
  }

  fillCircle(cx, cy, radius, color) {
    const [r, g, b, a = 1] = color;
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.floor(cx - radius - 1));
    const y0 = Math.max(0, Math.floor(cy - radius - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + radius + 1));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + radius + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) {
          const edge = Math.min(1, (radius - Math.sqrt(d2)) * 1.4 + 0.5);
          this.blendPixel(x, y, r, g, b, a * edge);
        }
      }
    }
  }

  strokeCircle(cx, cy, radius, thickness, color, dashed = false) {
    const steps = Math.max(120, Math.ceil(radius * 6.5));
    for (let i = 0; i < steps; i++) {
      if (dashed && Math.floor(i / 10) % 2 === 1) continue;
      const t = (i / steps) * Math.PI * 2;
      const x = cx + Math.cos(t) * radius;
      const y = cy + Math.sin(t) * radius;
      this.fillCircle(x, y, thickness * 0.5, color);
    }
  }

  drawLine(x0, y0, x1, y1, thickness, color) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist * 1.4));
    const rad = Math.max(0.6, thickness * 0.5);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.fillCircle(x0 + dx * t, y0 + dy * t, rad, color);
    }
  }

  fillPolygon(pts, color) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    const [r, g, b, a = 1] = color;
    for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(this.height - 1, Math.ceil(maxY)); y++) {
      for (let x = Math.max(0, Math.floor(minX)); x <= Math.min(this.width - 1, Math.ceil(maxX)); x++) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i];
          const [xj, yj] = pts[j];
          const intersect =
            yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
          if (intersect) inside = !inside;
        }
        if (inside) this.blendPixel(x, y, r, g, b, a);
      }
    }
  }

  drawStar(cx, cy, outerR, innerR, points, rot, color) {
    const pts = [];
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = rot + (i * Math.PI) / points;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    this.fillPolygon(pts, color);
  }
}

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function renderStarMapInner(width, height) {
  const c = new PixelCanvas(width, height, [11, 14, 20, 255]);
  const rng = seededRng(20261231);
  const ivory = [244, 241, 234, 1];
  const ivorySoft = [244, 241, 234, 0.35];
  const brass = [229, 184, 105, 1];
  const brassSoft = [229, 184, 105, 0.55];
  const slate = [110, 148, 184, 0.45];
  const dark = [11, 14, 20, 1];

  const S = width / 1122; // resolution scale factor

  // Outer editorial observatory frame & vernier ruler ticks (high corner contrast)
  const pad = 28 * S;
  c.drawLine(pad, pad, width - pad, pad, 2.5 * S, ivory);
  c.drawLine(width - pad, pad, width - pad, height - pad, 2.5 * S, ivory);
  c.drawLine(width - pad, height - pad, pad, height - pad, 2.5 * S, ivory);
  c.drawLine(pad, height - pad, pad, pad, 2.5 * S, ivory);

  const innerPad = 44 * S;
  c.drawLine(innerPad, innerPad, width - innerPad, innerPad, 1.2 * S, brassSoft);
  c.drawLine(width - innerPad, innerPad, width - innerPad, height - innerPad, 1.2 * S, brassSoft);
  c.drawLine(width - innerPad, height - innerPad, innerPad, height - innerPad, 1.2 * S, brassSoft);
  c.drawLine(innerPad, height - innerPad, innerPad, innerPad, 1.2 * S, brassSoft);

  // Vernier tick marks along top, bottom, left, right borders (asymmetric spacing)
  for (let i = 0; i <= 48; i++) {
    const x = pad + ((width - pad * 2) * i) / 48;
    const major = i % 6 === 0;
    const len = (major ? 16 : i % 2 === 0 ? 10 : 6) * S;
    c.drawLine(x, pad, x, pad + len, (major ? 2.2 : 1.2) * S, major ? brass : ivory);
    const lenB = (i % 4 === 0 ? 15 : 7) * S;
    c.drawLine(x, height - pad, x, height - pad - lenB, (i % 4 === 0 ? 2 : 1.1) * S, ivory);
  }
  for (let i = 0; i <= 32; i++) {
    const y = pad + ((height - pad * 2) * i) / 32;
    const major = i % 4 === 0;
    const len = (major ? 16 : 8) * S;
    c.drawLine(pad, y, pad + len, y, (major ? 2.2 : 1.2) * S, major ? brass : ivory);
    c.drawLine(width - pad, y, width - pad - len, y, (major ? 2.2 : 1.2) * S, ivory);
  }

  // Asymmetric off-center astrolabe / cosmic orrery dial (center shifted slightly left-up)
  const cx = width * 0.47;
  const cy = height * 0.49;
  const radii = [56, 108, 166, 228, 286, 336];
  radii.forEach((r, idx) => {
    c.strokeCircle(cx, cy, r * S, (idx % 2 === 0 ? 2.2 : 1.3) * S, idx === 0 || idx === 3 ? brass : ivory, idx === 2 || idx === 4);
  });

  // Radial degree ticks on main astrolabe ring
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const rIn = (deg % 30 === 0 ? 206 : deg % 15 === 0 ? 214 : 220) * S;
    const rOut = 228 * S;
    c.drawLine(
      cx + Math.cos(rad) * rIn,
      cy + Math.sin(rad) * rIn,
      cx + Math.cos(rad) * rOut,
      cy + Math.sin(rad) * rOut,
      (deg % 30 === 0 ? 2.4 : 1.2) * S,
      deg % 30 === 0 ? brass : ivory
    );
  }

  // Central sunburst compass rose (sharp 12-point asymmetric emblem)
  c.drawStar(cx, cy, 48 * S, 18 * S, 12, 0.12, brass);
  c.drawStar(cx, cy, 34 * S, 12 * S, 6, 0.4, ivory);
  c.fillCircle(cx, cy, 11 * S, dark);
  c.fillCircle(cx, cy, 5 * S, brass);

  // Secondary eccentric celestial dial in top-right quadrant (strong asymmetry!)
  const rx = width * 0.805;
  const ry = height * 0.255;
  c.strokeCircle(rx, ry, 92 * S, 2.2 * S, ivory);
  c.strokeCircle(rx, ry, 68 * S, 1.5 * S, brass, true);
  c.drawStar(rx, ry, 64 * S, 22 * S, 8, 0.2, brass);
  c.drawStar(rx, ry, 34 * S, 14 * S, 4, 0, dark);
  c.fillCircle(rx, ry, 10 * S, ivory);

  // Lunar phase & geometric telemetry block in bottom-right quadrant
  const bx = width * 0.78;
  const by = height * 0.76;
  for (let i = 0; i < 5; i++) {
    const px = bx - 90 * S + i * 44 * S;
    c.fillCircle(px, by, 14 * S, ivory);
    if (i < 4) {
      c.fillCircle(px + (i - 1.5) * 6.5 * S, by, 12 * S, dark);
    }
    c.strokeCircle(px, by, 17 * S, 1.3 * S, brass);
  }
  // Sharp triangular ephemeris markers below phases
  for (let i = 0; i < 6; i++) {
    const tx = bx - 105 * S + i * 42 * S;
    const ty = by + 42 * S;
    c.fillPolygon(
      [
        [tx, ty - 14 * S],
        [tx + 12 * S, ty + 10 * S],
        [tx - 12 * S, ty + 10 * S],
      ],
      i % 2 === 0 ? brass : ivory
    );
  }

  // Distinct asymmetric calibration fiducial blocks in all 4 corners (distinct shapes per corner)
  // Top-Left: stepped brass-ivory L-vernier + diamond grid
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      if ((r + col) % 2 === 0) {
        c.fillRect((74 + col * 24) * S, (74 + r * 24) * S, 18 * S, 18 * S, col === 0 ? brass : ivory);
      }
    }
  }
  // Top-Right: concentric corner bracket + 5-pt star
  c.drawStar(width - 105 * S, 96 * S, 24 * S, 10 * S, 5, -0.3, ivory);
  // Bottom-Left: hexagonal meridian grid & double chevron
  const lx = 132 * S;
  const ly = height - 134 * S;
  c.strokeCircle(lx, ly, 58 * S, 2 * S, ivory);
  for (let k = 0; k < 6; k++) {
    const a1 = (k * Math.PI) / 3;
    const a2 = ((k + 2) * Math.PI) / 3;
    c.drawLine(
      lx + Math.cos(a1) * 56 * S,
      ly + Math.sin(a1) * 56 * S,
      lx + Math.cos(a2) * 56 * S,
      ly + Math.sin(a2) * 56 * S,
      2.2 * S,
      brass
    );
  }
  c.drawStar(lx, ly, 24 * S, 9 * S, 6, 0.25, ivory);

  // 4 distinct asymmetric constellations across the chart with high-contrast star vertices
  const constellations = [
    // Upper-left (Cassiopeia + Perseus style)
    [[118, 252], [186, 198], [244, 268], [312, 182], [386, 224], [292, 118]],
    // Lower-left (Orion-like)
    [[146, 464], [228, 412], [296, 476], [262, 558], [344, 616], [198, 634]],
    // Upper-center-right (Cygnus-like)
    [[576, 112], [648, 178], [712, 128], [662, 262], [588, 248]],
    // Mid-right (Scorpius-like)
    [[792, 418], [862, 386], [932, 444], [992, 404], [954, 514], [872, 536]],
  ];

  for (const group of constellations) {
    for (let i = 0; i < group.length - 1; i++) {
      c.drawLine(
        group[i][0] * S,
        group[i][1] * S,
        group[i + 1][0] * S,
        group[i + 1][1] * S,
        2.0 * S,
        slate
      );
    }
    group.forEach(([px, py], idx) => {
      c.drawStar(px * S, py * S, (idx % 2 === 0 ? 15 : 11) * S, 4.5 * S, idx % 2 === 0 ? 4 : 6, idx * 0.4, idx === 0 ? brass : ivory);
      c.strokeCircle(px * S, py * S, 18 * S, 1.1 * S, ivorySoft);
    });
  }

  // Planet orbital nodes seated cleanly along the main orrery rings (asymmetric angles)
  const orbitAngles = [0.4, 1.9, 3.1, 4.55, 5.4, 2.5];
  orbitAngles.forEach((ang, idx) => {
    const r = radii[idx] * S;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    c.fillCircle(px, py, (11 + (idx % 3) * 4) * S, idx % 2 === 0 ? brass : ivory);
    c.fillCircle(px, py, 5 * S, dark);
    c.strokeCircle(px, py, (18 + (idx % 3) * 4) * S, 1.4 * S, ivory);
  });

  // Rich high-contrast starfield diamonds & micro-crosses (adds abundant DoG keypoints everywhere)
  for (let i = 0; i < 210; i++) {
    const sx = (64 + rng() * (width / S - 128)) * S;
    const sy = (64 + rng() * (height / S - 128)) * S;
    const size = (2.5 + rng() * 6.5) * S;
    const col = rng() > 0.65 ? brass : ivory;
    if (i % 3 === 0) {
      c.drawStar(sx, sy, size * 1.45, size * 0.45, 4, rng(), col);
    } else if (i % 3 === 1) {
      c.drawLine(sx - size, sy, sx + size, sy, 1.4 * S, col);
      c.drawLine(sx, sy - size, sx, sy + size, 1.4 * S, col);
    } else {
      c.fillPolygon(
        [
          [sx, sy - size],
          [sx + size * 0.85, sy],
          [sx, sy + size],
          [sx - size * 0.85, sy],
        ],
        col
      );
    }
  }

  return c;
}

function addWhitePrintMargin(innerCanvas, marginPx) {
  const w = innerCanvas.width + marginPx * 2;
  const h = innerCanvas.height + marginPx * 2;
  const out = new PixelCanvas(w, h, [252, 251, 248, 255]);
  for (let y = 0; y < innerCanvas.height; y++) {
    const srcStart = y * innerCanvas.width * 4;
    const dstStart = ((y + marginPx) * w + marginPx) * 4;
    out.data.set(innerCanvas.data.subarray(srcStart, srcStart + innerCanvas.width * 4), dstStart);
  }
  return out;
}

// ============================================================================
// Pure-JS MindAR Compiler Subclass (no native node-canvas required)
// ============================================================================
class PureNodeCompiler extends CompilerBase {
  createProcessCanvas(img) {
    return {
      width: img.width,
      height: img.height,
      getContext: () => ({
        drawImage: () => {},
        getImageData: () => ({ data: img.rgba, width: img.width, height: img.height }),
      }),
    };
  }

  compileTrack({ progressCallback, targetImages, basePercent }) {
    return new Promise((resolve) => {
      const percentPerImage = (100 - basePercent) / targetImages.length;
      let percent = 0;
      const list = [];
      for (let i = 0; i < targetImages.length; i++) {
        const imageList = buildTrackingImageList(targetImages[i]);
        const percentPerAction = percentPerImage / imageList.length;
        const trackingData = extractTrackingFeatures(imageList, () => {
          percent += percentPerAction;
          progressCallback(basePercent + percent);
        });
        list.push(trackingData);
      }
      resolve(list);
    });
  }
}

// ============================================================================
// Seamless 3D Spherical Fractal Noise for Realistic Equirectangular Textures
// ============================================================================
const PERM = new Uint8Array(512);
{
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  const rng = seededRng(133742);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function grad3(hash, x, y, z) {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

function noise3(x, y, z) {
  const X = Math.floor(x) & 255;
  const Y = Math.floor(y) & 255;
  const Z = Math.floor(z) & 255;
  x -= Math.floor(x);
  y -= Math.floor(y);
  z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z);
  const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z;
  const B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
  return lerp(
    lerp(
      lerp(grad3(PERM[AA], x, y, z), grad3(PERM[BA], x - 1, y, z), u),
      lerp(grad3(PERM[AB], x, y - 1, z), grad3(PERM[BB], x - 1, y - 1, z), u),
      v
    ),
    lerp(
      lerp(grad3(PERM[AA + 1], x, y, z - 1), grad3(PERM[BA + 1], x - 1, y, z - 1), u),
      lerp(grad3(PERM[AB + 1], x, y - 1, z - 1), grad3(PERM[BB + 1], x - 1, y - 1, z - 1), u),
      v
    ),
    w
  );
}

function fbm3(x, y, z, octaves = 5) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum;
}

function mixRgb(a, b, t) {
  const c = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * c),
    Math.round(a[1] + (b[1] - a[1]) * c),
    Math.round(a[2] + (b[2] - a[2]) * c),
  ];
}

function generatePlanetTexture(id, width, height, quality) {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const lat = (v - 0.5) * Math.PI; // -pi/2..pi/2
    const cosLat = Math.cos(lat);
    const ny = Math.sin(lat);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const lon = u * Math.PI * 2;
      const nx = cosLat * Math.cos(lon);
      const nz = cosLat * Math.sin(lon);

      let rgb = [180, 180, 180];

      if (id === 'sun') {
        const gran = fbm3(nx * 6.5, ny * 6.5, nz * 6.5, 5);
        const flare = fbm3(nx * 2.8 + 4, ny * 2.8, nz * 2.8, 4);
        const t = Math.max(0, Math.min(1, 0.55 + gran * 0.75 + flare * 0.45));
        rgb = t < 0.35
          ? mixRgb([165, 58, 12], [232, 128, 32], t / 0.35)
          : mixRgb([232, 128, 32], [255, 240, 178], (t - 0.35) / 0.65);
      } else if (id === 'mercury' || id === 'moon') {
        const base = fbm3(nx * 3.4 + (id === 'moon' ? 9 : 1), ny * 3.4, nz * 3.4, 5);
        const craters = Math.abs(noise3(nx * 14, ny * 14, nz * 14));
        const rim = craters < 0.12 ? 0.25 : 0;
        const shade = Math.max(0, Math.min(1, 0.48 + base * 0.55 - craters * 0.28 + rim));
        const darkC = id === 'moon' ? [74, 77, 82] : [78, 72, 66];
        const lightC = id === 'moon' ? [204, 206, 208] : [188, 178, 165];
        rgb = mixRgb(darkC, lightC, shade);
      } else if (id === 'venus') {
        const swirl = fbm3(nx * 2.2, ny * 5.2, nz * 2.2, 5);
        const band = Math.sin(lat * 9 + swirl * 3.2) * 0.5 + 0.5;
        rgb = mixRgb([178, 134, 78], [238, 212, 158], band * 0.7 + (swirl + 0.5) * 0.3);
      } else if (id === 'earth') {
        const cont = fbm3(nx * 2.1 + 1.3, ny * 2.1 - 0.4, nz * 2.1 + 2.1, 6);
        const detail = fbm3(nx * 7.5, ny * 7.5, nz * 7.5, 4);
        const polar = Math.abs(ny) > 0.84 + detail * 0.08;
        if (polar) {
          rgb = [234, 240, 246];
        } else if (cont > 0.03) {
          const elev = Math.min(1, (cont - 0.03) * 3.2);
          const dry = Math.max(0, 1 - Math.abs(ny) * 2.8) * Math.max(0, detail + 0.35);
          const green = mixRgb([58, 108, 62], [156, 136, 94], Math.min(1, dry * 1.4));
          rgb = mixRgb(green, [186, 176, 158], Math.max(0, elev - 0.45) * 1.6);
        } else {
          const depth = Math.min(1, Math.max(0, (-cont) * 3.5));
          rgb = mixRgb([44, 114, 156], [18, 48, 92], depth);
        }
        // Subtle wispy atmospheric clouds
        const clouds = fbm3(nx * 4.2 - 3.1, ny * 5.0 + 1.2, nz * 4.2, 5);
        if (clouds > 0.22) {
          rgb = mixRgb(rgb, [242, 245, 248], Math.min(0.82, (clouds - 0.22) * 2.4));
        }
      } else if (id === 'mars') {
        const terrain = fbm3(nx * 3.0 + 5.2, ny * 3.0, nz * 3.0, 5);
        const dust = fbm3(nx * 8.5, ny * 8.5, nz * 8.5, 4);
        const polar = Math.abs(ny) > 0.89 + dust * 0.04;
        if (polar) {
          rgb = [236, 228, 220];
        } else {
          const t = Math.max(0, Math.min(1, 0.5 + terrain * 0.8 + dust * 0.25));
          rgb = mixRgb([124, 54, 34], [216, 128, 86], t);
        }
      } else if (id === 'jupiter') {
        const turb = fbm3(nx * 3.4, ny * 11.0, nz * 3.4, 5);
        const bandVal = Math.sin(lat * 20 + turb * 2.6) * 0.5 + 0.5;
        const zone = Math.cos(lat * 9 - turb * 1.4) * 0.5 + 0.5;
        rgb = mixRgb([152, 98, 66], [234, 214, 182], bandVal * 0.65 + zone * 0.35);
        // Great Red Spot around lat -22 deg, lon 1.8 rad
        const dLat = (lat + 0.38) / 0.14;
        const dLon = ((lon - 1.8 + Math.PI * 3) % (Math.PI * 2) - Math.PI) / 0.24;
        const spotDist = dLat * dLat + dLon * dLon;
        if (spotDist < 1.0) {
          const swirlSpot = Math.sin(Math.sqrt(spotDist) * 10 + turb * 3) * 0.2 + 0.8;
          rgb = mixRgb(rgb, [196, 78, 52], (1 - spotDist) * 0.9 * swirlSpot);
        }
      } else if (id === 'saturn') {
        const turb = fbm3(nx * 2.4, ny * 8.5, nz * 2.4, 4);
        const band = Math.sin(lat * 16 + turb * 1.2) * 0.5 + 0.5;
        const polarDim = Math.abs(ny) > 0.78 ? 0.78 : 1.0;
        const base = mixRgb([178, 152, 108], [236, 222, 182], band * 0.7 + 0.15);
        rgb = [
          Math.round(base[0] * polarDim),
          Math.round(base[1] * polarDim),
          Math.round(base[2] * polarDim),
        ];
      } else if (id === 'uranus') {
        const haze = fbm3(nx * 2.2, ny * 4.5, nz * 2.2, 4);
        const band = Math.sin(lat * 7 + haze * 0.8) * 0.5 + 0.5;
        rgb = mixRgb([112, 178, 188], [178, 224, 228], band * 0.55 + Math.abs(ny) * 0.25);
      } else if (id === 'neptune') {
        const storm = fbm3(nx * 3.0, ny * 8.0, nz * 3.0, 5);
        const band = Math.sin(lat * 13 + storm * 2.0) * 0.5 + 0.5;
        rgb = mixRgb([36, 68, 146], [96, 148, 214], band * 0.65 + (storm + 0.5) * 0.25);
        if (storm > 0.34) {
          rgb = mixRgb(rgb, [210, 228, 248], (storm - 0.34) * 1.8);
        }
      } else if (id === 'pluto') {
        // Pluto: muted ochre/tan icy plains, dark Cthulhu Macula band, bright Tombaugh Regio heart plain
        const terrain = fbm3(nx * 3.2 + 7.1, ny * 3.2, nz * 3.2, 5);
        const frost = fbm3(nx * 7.0, ny * 7.0, nz * 7.0, 4);
        const t = Math.max(0, Math.min(1, 0.52 + terrain * 0.72 + frost * 0.22));
        rgb = mixRgb([108, 76, 62], [224, 212, 196], t);
        // Bright nitrogen-ice heart plain (Tombaugh Regio) near equator lon ~2.4 rad
        const dLat = (lat - 0.08) / 0.34;
        const dLon = ((lon - 2.4 + Math.PI * 3) % (Math.PI * 2) - Math.PI) / 0.42;
        const heartDist = dLat * dLat + dLon * dLon;
        if (heartDist < 1.0) {
          rgb = mixRgb(rgb, [242, 236, 226], (1 - heartDist) * 0.88);
        }
      }

      const o = (y * width + x) * 4;
      rgba[o] = rgb[0];
      rgba[o + 1] = rgb[1];
      rgba[o + 2] = rgb[2];
      rgba[o + 3] = 255;
    }
  }

  return jpeg.encode({ data: rgba, width, height }, quality).data;
}

async function main() {
  const onlyTextures = process.argv.includes('--only-textures');

  if (!onlyTextures) {
    console.log('1/3 Generating Observatory Editorial Star-Map Marker (A5 Landscape)...');
    // 190x128 mm inner target at ~150 DPI for crisp compilation + 2x for 300-DPI print sheet
    const compileInner = renderStarMapInner(1122, 756);
    const printInner = renderStarMapInner(2244, 1512);
    const printSheet = addWhitePrintMargin(printInner, 118); // ~10mm white margin at 300 DPI -> 2480x1748

    fs.writeFileSync(
      path.join(TARGETS_DIR, 'orrery-marker-inner.png'),
      encodePngRgba(compileInner.width, compileInner.height, compileInner.data)
    );
    fs.writeFileSync(
      path.join(TARGETS_DIR, 'orrery-marker-print.png'),
      encodePngRgba(printSheet.width, printSheet.height, printSheet.data)
    );
    const printJpeg = jpeg.encode(
      { data: printSheet.data, width: printSheet.width, height: printSheet.height },
      92
    ).data;
    fs.writeFileSync(
      path.join(TARGETS_DIR, 'orrery-marker-print.pdf'),
      buildA5LandscapePdf(printJpeg, printSheet.width, printSheet.height)
    );
    console.log(`   -> Saved PNG (${printSheet.width}x${printSheet.height}) & A5 Landscape PDF`);

    console.log('2/3 Compiling borderless Star-Map to MindAR .mind target...');
    const compiler = new PureNodeCompiler();
    const compiled = await compiler.compileImageTargets(
      [{ width: compileInner.width, height: compileInner.height, rgba: compileInner.data }],
      (progress) => {
        if (Math.round(progress) % 25 === 0) {
          process.stdout.write(`   -> MindAR compile: ${progress.toFixed(0)}%\r`);
        }
      }
    );
    const mindBuffer = compiler.exportData();
    fs.writeFileSync(path.join(TARGETS_DIR, 'orrery-marker.mind'), Buffer.from(mindBuffer));
    const kpCount = compiled[0].matchingData.reduce((acc, m) => acc + (m.maximaPoints?.length || 0) + (m.minimaPoints?.length || 0), 0);
    const trackCount = compiled[0].trackingData.reduce((acc, t) => acc + (t.points?.length || 0), 0);
    console.log(`\n   -> Compiled orrery-marker.mind (${(mindBuffer.byteLength / 1024).toFixed(1)} KB, ${kpCount} matching keypoints, ${trackCount} tracking features)`);
  }

  console.log('3/3 Generating dual-tier seamless planetary equirectangular textures...');
  const bodies = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'moon'];
  let orbitTotal = 0;
  for (const id of bodies) {
    const orbitJpg = generatePlanetTexture(id, 512, 256, 82);
    const detailJpg = generatePlanetTexture(id, 1024, 512, 88);
    fs.writeFileSync(path.join(ORBIT_TEX_DIR, `${id}.jpg`), orbitJpg);
    fs.writeFileSync(path.join(DETAIL_TEX_DIR, `${id}.jpg`), detailJpg);
    orbitTotal += orbitJpg.byteLength;
  }
  console.log(`   -> Generated ${bodies.length} orbit textures (${(orbitTotal / 1024).toFixed(1)} KB total) + ${bodies.length} detail textures`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
