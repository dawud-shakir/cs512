// Procedural 2D geometric vector text meshes in the XY plane (z = 0, normal = +Z).
// Designed for crisp neon signage and clean shadow-map depth rendering.

function buildGlyph(ch, ox, oy, w, h, tx, ty, addPoly) {
  const mx = w * 0.5;
  const my = h * 0.5;

  const rect = (x0, y0, x1, y1) => {
    if (x1 <= x0 || y1 <= y0) return;
    addPoly([
      [ox + x0, oy + y0],
      [ox + x1, oy + y0],
      [ox + x1, oy + y1],
      [ox + x0, oy + y1],
    ]);
  };

  const poly = pts => addPoly(pts.map(([x, y]) => [ox + x, oy + y]));

  // Chamfered corner tile occupying [x0, x0 + tx] x [y0, y0 + ty].
  // sideX: -1 for left corner, +1 for right corner.
  // sideY: -1 for bottom corner, +1 for top corner.
  const corner = (x0, y0, sideX, sideY, bevel = 0.72) => {
    const bx = tx * bevel;
    const by = ty * bevel;
    if (sideX < 0 && sideY > 0) {
      poly([[x0, y0], [x0 + tx, y0], [x0 + tx, y0 + ty], [x0 + bx, y0 + ty], [x0, y0 + ty - by]]);
    } else if (sideX > 0 && sideY > 0) {
      poly([[x0, y0], [x0 + tx, y0], [x0 + tx, y0 + ty - by], [x0 + tx - bx, y0 + ty], [x0, y0 + ty]]);
    } else if (sideX < 0 && sideY < 0) {
      poly([[x0 + bx, y0], [x0 + tx, y0], [x0 + tx, y0 + ty], [x0, y0 + ty], [x0, y0 + by]]);
    } else {
      poly([[x0, y0], [x0 + tx - bx, y0], [x0 + tx, y0 + by], [x0 + tx, y0 + ty], [x0, y0 + ty]]);
    }
  };

  switch (ch) {
    case "A": {
      const topHalf = tx * 0.58;
      const lx = y => (mx - topHalf) * (y / h);
      const rx = y => w - lx(y);
      const yJoin = Math.min(h - ty * 0.5, h * (mx - tx) / Math.max(1e-4, mx - topHalf));
      poly([[lx(yJoin), yJoin], [rx(yJoin), yJoin], [mx + topHalf, h], [mx - topHalf, h]]);
      poly([[0, 0], [tx, 0], [lx(yJoin) + tx, yJoin], [lx(yJoin), yJoin]]);
      poly([[w - tx, 0], [w, 0], [rx(yJoin), yJoin], [rx(yJoin) - tx, yJoin]]);
      const yb = h * 0.27;
      const yt = yb + ty;
      poly([[lx(yb) + tx, yb], [rx(yb) - tx, yb], [rx(yt) - tx, yt], [lx(yt) + tx, yt]]);
      break;
    }
    case "B": {
      const m0 = my - ty * 0.5;
      const m1 = my + ty * 0.5;
      rect(0, 0, tx, h);
      rect(tx, h - ty, w - tx, h);
      rect(tx, m0, w - tx, m1);
      rect(tx, 0, w - tx, ty);
      rect(w - tx, m1, w, h - ty);
      rect(w - tx, ty, w, m0);
      corner(w - tx, h - ty, 1, 1, 0.85);
      corner(w - tx, 0, 1, -1, 0.85);
      break;
    }
    case "C": {
      rect(0, ty, tx, h - ty);
      rect(tx, h - ty, w, h);
      rect(tx, 0, w, ty);
      corner(0, h - ty, -1, 1);
      corner(0, 0, -1, -1);
      break;
    }
    case "D": {
      rect(0, 0, tx, h);
      rect(tx, h - ty, w - tx, h);
      rect(tx, 0, w - tx, ty);
      rect(w - tx, ty, w, h - ty);
      corner(w - tx, h - ty, 1, 1, 0.92);
      corner(w - tx, 0, 1, -1, 0.92);
      break;
    }
    case "E": {
      rect(0, 0, tx, h);
      rect(tx, h - ty, w, h);
      rect(tx, my - ty * 0.5, w * 0.86, my + ty * 0.5);
      rect(tx, 0, w, ty);
      break;
    }
    case "F": {
      rect(0, 0, tx, h);
      rect(tx, h - ty, w, h);
      rect(tx, my - ty * 0.5, w * 0.84, my + ty * 0.5);
      break;
    }
    case "G": {
      const m0 = my - ty * 0.5;
      const m1 = my + ty * 0.5;
      rect(0, ty, tx, h - ty);
      rect(tx, h - ty, w, h);
      rect(tx, 0, w - tx, ty);
      rect(w - tx, ty, w, m1);
      rect(w * 0.46, m0, w - tx, m1);
      corner(0, h - ty, -1, 1);
      corner(0, 0, -1, -1);
      corner(w - tx, 0, 1, -1);
      break;
    }
    case "H": {
      rect(0, 0, tx, h);
      rect(w - tx, 0, w, h);
      rect(tx, my - ty * 0.5, w - tx, my + ty * 0.5);
      break;
    }
    case "I": {
      rect(0, h - ty, w, h);
      rect(mx - tx * 0.5, ty, mx + tx * 0.5, h - ty);
      rect(0, 0, w, ty);
      break;
    }
    case "J": {
      rect(w - tx, ty, w, h);
      rect(tx, 0, w - tx, ty);
      rect(0, ty, tx, h * 0.34);
      corner(0, 0, -1, -1);
      corner(w - tx, 0, 1, -1);
      break;
    }
    case "K": {
      rect(0, 0, tx, h);
      poly([[tx, my - ty * 0.3], [w - tx, h], [w, h], [tx, my + ty * 0.6]]);
      poly([[tx + (w - tx) * 0.22, my + ty * 0.15], [w, 0], [w - tx, 0], [tx, my - ty * 0.35]]);
      break;
    }
    case "L": {
      rect(0, 0, tx, h);
      rect(tx, 0, w, ty);
      break;
    }
    case "M": {
      const dip = h * 0.32;
      const diagDrop = ty * 1.15;
      rect(0, 0, tx, h);
      rect(w - tx, 0, w, h);
      poly([[tx, h - diagDrop], [mx, dip], [mx, dip + diagDrop], [tx, h]]);
      poly([[mx, dip], [w - tx, h - diagDrop], [w - tx, h], [mx, dip + diagDrop]]);
      break;
    }
    case "N": {
      const diagDrop = ty * 1.2;
      rect(0, 0, tx, h);
      rect(w - tx, 0, w, h);
      poly([[tx, h - diagDrop], [w - tx, 0], [w - tx, diagDrop], [tx, h]]);
      break;
    }
    case "O": {
      rect(0, ty, tx, h - ty);
      rect(w - tx, ty, w, h - ty);
      rect(tx, h - ty, w - tx, h);
      rect(tx, 0, w - tx, ty);
      corner(0, h - ty, -1, 1);
      corner(w - tx, h - ty, 1, 1);
      corner(0, 0, -1, -1);
      corner(w - tx, 0, 1, -1);
      break;
    }
    case "P": {
      const m0 = my - ty * 0.35;
      const m1 = m0 + ty;
      rect(0, 0, tx, h);
      rect(tx, h - ty, w - tx, h);
      rect(tx, m0, w - tx, m1);
      rect(w - tx, m1, w, h - ty);
      corner(w - tx, h - ty, 1, 1);
      corner(w - tx, m0, 1, -1);
      break;
    }
    case "Q": {
      rect(0, ty, tx, h - ty);
      rect(w - tx, ty, w, h - ty);
      rect(tx, h - ty, w - tx, h);
      rect(tx, 0, w - tx, ty);
      corner(0, h - ty, -1, 1);
      corner(w - tx, h - ty, 1, 1);
      corner(0, 0, -1, -1);
      corner(w - tx, 0, 1, -1);
      poly([[mx, ty * 1.4], [w, 0], [w, ty * 0.7], [mx + tx * 0.6, ty * 1.8]]);
      break;
    }
    case "R": {
      const m0 = my - ty * 0.35;
      const m1 = m0 + ty;
      rect(0, 0, tx, h);
      rect(tx, h - ty, w - tx, h);
      rect(tx, m0, w - tx, m1);
      rect(w - tx, m1, w, h - ty);
      corner(w - tx, h - ty, 1, 1);
      corner(w - tx, m0, 1, -1);
      const legStart = w * 0.46;
      poly([[legStart, m0], [w - tx * 1.05, 0], [w, 0], [legStart + tx * 1.05, m0]]);
      break;
    }
    case "S": {
      const m0 = my - ty * 0.5;
      const m1 = my + ty * 0.5;
      rect(tx, h - ty, w, h);
      rect(0, m1, tx, h - ty);
      rect(tx, m0, w - tx, m1);
      rect(w - tx, ty, w, m0);
      rect(0, 0, w - tx, ty);
      corner(0, h - ty, -1, 1);
      corner(0, m0, -1, -1);
      corner(w - tx, m0, 1, 1);
      corner(w - tx, 0, 1, -1);
      break;
    }
    case "T": {
      rect(0, h - ty, w, h);
      rect(mx - tx * 0.5, 0, mx + tx * 0.5, h - ty);
      break;
    }
    case "U": {
      rect(0, ty, tx, h);
      rect(w - tx, ty, w, h);
      rect(tx, 0, w - tx, ty);
      corner(0, 0, -1, -1);
      corner(w - tx, 0, 1, -1);
      break;
    }
    case "V": {
      const botHalf = tx * 0.58;
      const lx = y => (mx - botHalf) * (1 - y / h);
      const rx = y => w - lx(y);
      const yJoin = Math.max(ty * 0.5, h * (1 - (mx - tx) / Math.max(1e-4, mx - botHalf)));
      poly([[mx - botHalf, 0], [mx + botHalf, 0], [rx(yJoin), yJoin], [lx(yJoin), yJoin]]);
      poly([[lx(yJoin), yJoin], [lx(yJoin) + tx, yJoin], [tx, h], [0, h]]);
      poly([[rx(yJoin) - tx, yJoin], [rx(yJoin), yJoin], [w, h], [w - tx, h]]);
      break;
    }
    case "W": {
      const peak = h * 0.62;
      const diagRise = ty * 1.15;
      rect(0, 0, tx, h);
      rect(w - tx, 0, w, h);
      poly([[tx, 0], [mx, peak - diagRise], [mx, peak], [tx, diagRise]]);
      poly([[mx, peak - diagRise], [w - tx, 0], [w - tx, diagRise], [mx, peak]]);
      break;
    }
    case "X": {
      poly([[0, 0], [tx, 0], [w, h], [w - tx, h]]);
      poly([[0, h], [tx, h], [w, 0], [w - tx, 0]]);
      break;
    }
    case "Y": {
      const m0 = my - ty * 0.2;
      rect(mx - tx * 0.5, 0, mx + tx * 0.5, m0);
      poly([[mx - tx * 0.5, m0], [mx, m0], [tx, h], [0, h]]);
      poly([[mx, m0], [mx + tx * 0.5, m0], [w, h], [w - tx, h]]);
      break;
    }
    case "Z": {
      rect(0, h - ty, w, h);
      rect(0, 0, w, ty);
      poly([[0, ty], [tx, ty], [w, h - ty], [w - tx, h - ty]]);
      break;
    }
    default:
      break;
  }
}

function signedArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    area += x0 * y1 - x1 * y0;
  }
  return area;
}

/**
 * Create a flat 2D mesh centered at (0, 0, 0) in the XY plane for multi-line uppercase text.
 * Every line is horizontally centered; the full block is centered around (0, 0).
 */
export function createTextMesh(lines, {
  charWidth = 0.9,
  charHeight = 1.5,
  letterGap = 0.22,
  lineGap = 0.5,
  strokeX = charWidth * 0.23,
  strokeY = charHeight * 0.16,
} = {}) {
  const pos = [];
  const nrm = [];
  const tan = [];
  const tex = [];
  const idx = [];

  const totalHeight = lines.length * charHeight + Math.max(0, lines.length - 1) * lineGap;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const polys = [];

  const addPoly = raw => {
    const pts = signedArea(raw) >= 0 ? raw : [...raw].reverse();
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    polys.push(pts);
  };

  lines.forEach((line, row) => {
    const text = line.toUpperCase();
    const chars = [...text];
    const lineWidth = chars.length * charWidth + Math.max(0, chars.length - 1) * letterGap;
    const startX = -lineWidth * 0.5;
    const baseY = totalHeight * 0.5 - (row + 1) * charHeight - row * lineGap;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === " ") continue;
      buildGlyph(ch, startX + i * (charWidth + letterGap), baseY, charWidth, charHeight, strokeX, strokeY, addPoly);
    }
  });

  const spanX = Math.max(1e-4, maxX - minX);
  const spanY = Math.max(1e-4, maxY - minY);

  for (const pts of polys) {
    const base = pos.length / 3;
    for (const [x, y] of pts) {
      pos.push(x, y, 0);
      nrm.push(0, 0, 1);
      tan.push(1, 0, 0);
      tex.push((x - minX) / spanX, (y - minY) / spanY);
    }
    for (let i = 1; i + 1 < pts.length; i++) {
      idx.push(base, base + i, base + i + 1);
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(nrm),
    tangents: new Float32Array(tan),
    texCoords: new Float32Array(tex),
    indices: new Uint16Array(idx),
  };
}
