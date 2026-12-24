'use strict';
// Generates src/assets/misty.png: the bundled Mistral-colored companion.
// Format matches the other bundled atlases: 1536 x 1872, 8 columns x 9 rows,
// 192 x 208 frames, transparent background. Rows used by src/sprite.js:
//   row 0 idle (cols 0-5) · row 4 done (cols 0-4) · row 5 error (cols 2-4)
//   row 7 working (cols 0-5) · row 8 thinking/waiting (cols 0-5)
// Run: node scripts/build-misty-companion.cjs
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const W = 1536, H = 1872, FW = 192, FH = 208;
const YELLOW = [255, 216, 0], ORANGE = [250, 80, 15], RED = [225, 5, 0];
const DARK = [43, 39, 42], WHITE = [255, 255, 255], BLUSH = [250, 80, 15];
const SWEAT = [126, 200, 227], CREAM = [255, 233, 81];

const buf = Buffer.alloc(W * H * 4); // transparent RGBA

function blend(x, y, r, g, b, a = 255) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 4, sa = Math.min(a, 255) / 255, da = buf[i + 3] / 255;
  const oa = sa + da * (1 - sa);
  if (oa <= 0) return;
  buf[i] = Math.round((r * sa + buf[i] * da * (1 - sa)) / oa);
  buf[i + 1] = Math.round((g * sa + buf[i + 1] * da * (1 - sa)) / oa);
  buf[i + 2] = Math.round((b * sa + buf[i + 2] * da * (1 - sa)) / oa);
  buf[i + 3] = Math.round(oa * 255);
}
function ellipse(cx, cy, rx, ry, color, alpha = 255, colorBottom = null) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      let c = color;
      if (colorBottom) {
        const t = Math.max(0, Math.min(1, (y - (cy - ry)) / (2 * ry)));
        c = [0, 1, 2].map(k => Math.round(color[k] + (colorBottom[k] - color[k]) * t));
      }
      blend(x, y, c[0], c[1], c[2], alpha);
    }
  }
}
function circle(cx, cy, r, color, alpha = 255) { ellipse(cx, cy, r, r, color, alpha); }
function line(x0, y0, x1, y1, thickness, color, alpha = 255) {
  const dx = x1 - x0, dy = y1 - y0, steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 2));
  for (let i = 0; i <= steps; i++) circle(x0 + dx * i / steps, y0 + dy * i / steps, thickness / 2, color, alpha);
}
function arc(cx, cy, r, a0, a1, thickness, color, alpha = 255) {
  const steps = Math.max(10, Math.ceil(Math.abs(a1 - a0) * r * 2));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * i / steps;
    circle(cx + r * Math.cos(a), cy + r * Math.sin(a), thickness / 2, color, alpha);
  }
}
function sparkle(cx, cy, r, color, alpha = 255) {
  circle(cx, cy, r * 0.32, color, alpha);
  line(cx, cy - r, cx, cy + r, 2.4, color, alpha);
  line(cx - r, cy, cx + r, cy, 2.4, color, alpha);
}

// Draws one frame. All coordinates are frame-local; ox/oy position the frame.
function frame(col, row, draw) { draw(col * FW, row * FH); }

// Misty's body. dx/dy shift the upper body (lean, jump); squash stretches it.
function body(ox, oy, o = {}) {
  const dx = o.dx || 0, dy = o.dy || 0, squash = o.squash || 1;
  const cx = ox + 96 + dx, cy = oy + 128 + dy, rx = 50 / Math.sqrt(squash), ry = 46 * squash;
  // flame tuft (Mistral gradient) above the head
  circle(cx, cy - ry - 8, 9, YELLOW);
  circle(cx, cy - ry - 20, 7, ORANGE);
  circle(cx, cy - ry - 30, 5, RED);
  // feet stay planted unless the whole character jumps
  const footY = oy + 178 + (o.feetDy || 0);
  ellipse(ox + 78 + dx * 0.3, footY, 10, 5, DARK);
  ellipse(ox + 114 + dx * 0.3, footY, 10, 5, DARK);
  // body with vertical Mistral gradient, then belly
  ellipse(cx, cy, rx, ry, YELLOW, 255, ORANGE);
  ellipse(cx, cy + 14 * squash, 30 / Math.sqrt(squash), 26 * squash, CREAM, 255, YELLOW);
  // cheeks
  ellipse(cx - 32, cy + 4, 7, 4.5, BLUSH, 90);
  ellipse(cx + 32, cy + 4, 7, 4.5, BLUSH, 90);
  return { cx, cy, rx, ry };
}
function eyes(ox, oy, b, o = {}) {
  const ex = b.cx, ey = b.cy - 16 + (o.dy || 0), gap = 17, dx = o.dx || 0;
  if (o.happy) { // ^ ^ closed happy eyes
    arc(ex - gap + dx, ey + 3, 6, Math.PI, 2 * Math.PI, 3, DARK);
    arc(ex + gap + dx, ey + 3, 6, Math.PI, 2 * Math.PI, 3, DARK);
    return;
  }
  if (o.x) { // X X eyes
    for (const s of [-1, 1]) {
      line(ex + s * gap - 5 + dx, ey - 5, ex + s * gap + 5 + dx, ey + 5, 2.6, DARK);
      line(ex + s * gap - 5 + dx, ey + 5, ex + s * gap + 5 + dx, ey - 5, 2.6, DARK);
    }
    return;
  }
  const ry = o.blink ? 1.2 : (o.narrow ? 6.5 : 8.5);
  for (const s of [-1, 1]) {
    ellipse(ex + s * gap + dx, ey, 6.5, ry, DARK);
    if (!o.blink) circle(ex + s * gap + dx + 2, ey - 3, 2.2, WHITE);
  }
}
function mouth(ox, oy, b, o = {}) {
  const mx = b.cx + (o.dx || 0), my = b.cy + 12 + (o.dy || 0);
  if (o.smile) arc(mx, my - 2, 6, 0, Math.PI, 2.6, DARK);
  else if (o.frown) arc(mx, my + 3, 6, Math.PI, 2 * Math.PI, 2.6, DARK);
  else if (o.open) ellipse(mx, my, 4, 5, DARK);
  else ellipse(mx, my, 4, 2, DARK);
}
function misty(ox, oy, o = {}) {
  const b = body(ox, oy, o);
  eyes(ox, oy, b, o);
  mouth(ox, oy, b, o);
}

// ---- row 0: idle --------------------------------------------------------
frame(0, 0, (ox, oy) => misty(ox, oy));
frame(1, 0, (ox, oy) => misty(ox, oy, { dy: -3, squash: 1.07 })); // breathe in
frame(2, 0, (ox, oy) => misty(ox, oy, { blink: true }));
frame(3, 0, (ox, oy) => misty(ox, oy, { smile: true }));
frame(4, 0, (ox, oy) => misty(ox, oy, { dx: -3 })); // look left
frame(5, 0, (ox, oy) => misty(ox, oy, { dx: 3 })); // look right

// ---- row 4: done (celebration jump) -------------------------------------
frame(0, 4, (ox, oy) => misty(ox, oy, { dy: 6, squash: 0.87 })); // crouch
frame(1, 4, (ox, oy) => misty(ox, oy, { dy: -10, squash: 1.08, smile: true, feetDy: -4 }));
frame(2, 4, (ox, oy) => { // peak: happy eyes + sparkles
  misty(ox, oy, { dy: -26, happy: true, open: true, feetDy: -10 });
  sparkle(ox + 38, oy + 58, 9, YELLOW);
  sparkle(ox + 152, oy + 48, 8, ORANGE);
  sparkle(ox + 28, oy + 118, 7, ORANGE);
  sparkle(ox + 162, oy + 108, 9, YELLOW);
});
frame(3, 4, (ox, oy) => misty(ox, oy, { dy: -10, smile: true, feetDy: -4 }));
frame(4, 4, (ox, oy) => { // land
  misty(ox, oy, { dy: 4, squash: 0.92, smile: true });
  sparkle(ox + 38, oy + 62, 6, YELLOW, 130);
  sparkle(ox + 152, oy + 54, 6, ORANGE, 130);
});

// ---- row 5: error --------------------------------------------------------
frame(2, 5, (ox, oy) => misty(ox, oy, { x: true, open: true }));
frame(3, 5, (ox, oy) => misty(ox, oy, { x: true, frown: true }));
frame(4, 5, (ox, oy) => { // X eyes + frown + sweat drop
  misty(ox, oy, { x: true, frown: true });
  circle(ox + 142, oy + 96, 4, SWEAT);
  line(ox + 142, oy + 84, ox + 142, oy + 92, 3, SWEAT);
});

// ---- row 7: working (lean + motion lines) --------------------------------
for (let col = 0; col < 6; col++) frame(col, 7, (ox, oy) => {
  const left = col % 2 === 0, dx = left ? -5 : 5, dy = col % 3 === 0 ? -2 : 2;
  misty(ox, oy, { dx, dy, narrow: true });
  const lx = left ? ox + 152 : ox + 40;
  for (let i = 0; i < 3; i++) line(lx, oy + 98 + i * 15, lx + (left ? 12 : -12), oy + 98 + i * 15, 2.4, ORANGE, 150);
});

// ---- row 8: thinking / waiting (eyes up + thought dots) ------------------
const dots = [[128, 66, 3.5], [140, 56, 3], [150, 48, 2.5]];
for (let col = 0; col < 6; col++) frame(col, 8, (ox, oy) => {
  const look = col === 5 ? -3 : 0;
  misty(ox, oy, { dy: -3, dx: look });
  const count = [0, 1, 2, 3, 3, 3][col], pulse = col === 4 ? 1.4 : 1;
  for (let i = 0; i < count; i++) circle(ox + dots[i][0], oy + dots[i][1], dots[i][2] * pulse, DARK, 200);
});

// ---- PNG encoding --------------------------------------------------------
let crcTable = null;
function crc32(b) {
  if (!crcTable) {
    crcTable = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i++) crc = crcTable[(crc ^ b[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const stride = width * 4, raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const png = encodePNG(W, H, buf);
const out = path.join(__dirname, '..', 'src', 'assets', 'misty.png');
fs.writeFileSync(out, png);
console.log('Wrote ' + out + ' (' + png.length + ' bytes, ' + W + 'x' + H + ')');
