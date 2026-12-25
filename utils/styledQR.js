// utils/styledQR.js
const QRCode = require('qrcode');
const sharp = require('sharp');
const fs = require('fs');

const COLOR = '#057dcd';

/**
 * Generate a styled QR code PNG.
 * @param {string} data      URL to encode
 * @param {string} outPath   where to save the PNG
 * @param {object} opts      { logoPath, color, size }
 */
async function generateStyledQR(data, outPath, opts = {}) {
  const color = opts.color || COLOR;
  const size = opts.size || 1000;
  const logoPath = opts.logoPath && fs.existsSync(opts.logoPath) ? opts.logoPath : null;

  // High error correction so a center logo / rounded dots still scan
  const qr = QRCode.create(data, { errorCorrectionLevel: 'H' });
  const n = qr.modules.size;
  const get = (r, c) => qr.modules.get(r, c);

  const quiet = 4;                       // quiet zone (modules)
  const total = n + quiet * 2;
  const m = size / total;                // module size in px
  const off = quiet * m;

  const inFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

  // logo clear zone (center)
  const logoModules = logoPath ? Math.floor(n * 0.22) | 1 : 0;
  const lo = Math.floor((n - logoModules) / 2);
  const inLogo = (r, c) =>
    logoPath && r >= lo - 1 && r < lo + logoModules + 1 && c >= lo - 1 && c < lo + logoModules + 1;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`;
  svg += `<rect width="${size}" height="${size}" rx="${m * 2}" fill="#ffffff"/>`;

  // data dots (circles)
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!get(r, c) || inFinder(r, c) || inLogo(r, c)) continue;
      const cx = off + c * m + m / 2;
      const cy = off + r * m + m / 2;
      svg += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(m * 0.46).toFixed(2)}" fill="${color}"/>`;
    }
  }

  // finder patterns: rounded ring + rounded center
  const eye = (r0, c0) => {
    const x = off + c0 * m, y = off + r0 * m;
    let s = `<rect x="${x + m * 0.5}" y="${y + m * 0.5}" width="${m * 6}" height="${m * 6}" rx="${m * 1.8}" fill="none" stroke="${color}" stroke-width="${m}"/>`;
    s += `<rect x="${x + m * 2}" y="${y + m * 2}" width="${m * 3}" height="${m * 3}" rx="${m * 1}" fill="${color}"/>`;
    return s;
  };
  svg += eye(0, 0) + eye(0, n - 7) + eye(n - 7, 0);
  svg += '</svg>';

  let img = sharp(Buffer.from(svg));

  if (logoPath) {
    const boxPx = Math.round(logoModules * m);
    const pad = Math.round(m * 0.6);
    const inner = boxPx - pad * 2;
    const logo = await sharp(logoPath)
      .resize(inner, inner, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .png().toBuffer();
    const badge = await sharp({
      create: { width: boxPx, height: boxPx, channels: 4, background: '#ffffff' },
    })
      .composite([{ input: logo, left: pad, top: pad }])
      .png().toBuffer();
    const mask = Buffer.from(
      `<svg width="${boxPx}" height="${boxPx}"><rect width="${boxPx}" height="${boxPx}" rx="${boxPx * 0.22}" fill="#fff"/></svg>`
    );
    const rounded = await sharp(badge).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
    const pos = Math.round((size - boxPx) / 2);
    img = img.composite([{ input: rounded, left: pos, top: pos }]);
  }

  await img.png().toFile(outPath);
  return outPath;
}

module.exports = { generateStyledQR };