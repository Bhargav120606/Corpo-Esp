// A tiny canvas of coloured cells. Every sprite is painted here, then turned into a real canvas.
export function createGrid(w, h) {
  const cells = new Array(w * h).fill(null);
  const grid = {
    w,
    h,
    cells,
    rect(x, y, rw, rh, colour) {
      for (let j = Math.max(0, y); j < Math.min(h, y + rh); j += 1) {
        for (let i = Math.max(0, x); i < Math.min(w, x + rw); i += 1) cells[j * w + i] = colour;
      }
      return grid;
    },
    /** A filled box with a one-pixel outline. */
    box(x, y, rw, rh, fill, line) {
      return grid.rect(x, y, rw, rh, line).rect(x + 1, y + 1, rw - 2, rh - 2, fill);
    },
    /** A filled shape with corners [x, y]. colour may be a function of (x, y), for patterns. */
    poly(points, colour) {
      const rows = points.map((p) => p[1]);
      for (let y = Math.max(0, Math.floor(Math.min(...rows))); y < Math.min(h, Math.max(...rows)); y += 1) {
        const middle = y + 0.5;
        const cuts = [];
        points.forEach(([x1, y1], i) => {
          const [x2, y2] = points[(i + 1) % points.length];
          if ((y1 <= middle) !== (y2 <= middle)) cuts.push(x1 + ((middle - y1) * (x2 - x1)) / (y2 - y1));
        });
        cuts.sort((a, b) => a - b);
        for (let i = 0; i + 1 < cuts.length; i += 2) {
          for (let x = Math.max(0, Math.round(cuts[i])); x < Math.min(w, Math.round(cuts[i + 1])); x += 1) cells[y * w + x] = typeof colour === 'function' ? colour(x, y) : colour;
        }
      }
      return grid;
    },
    oval(cx, cy, rx, ry, colour) {
      const corners = Array.from({ length: 40 }, (_, i) => [cx + 0.5 + Math.cos((i * Math.PI) / 20) * (rx + 0.3), cy + 0.5 + Math.sin((i * Math.PI) / 20) * (ry + 0.3)]);
      return grid.poly(corners, colour);
    },
  };
  return grid;
}

export function toCanvas(grid) {
  const canvas = document.createElement('canvas');
  canvas.width = grid.w;
  canvas.height = grid.h;
  const ctx = canvas.getContext('2d');
  grid.cells.forEach((colour, i) => {
    if (!colour) return;
    ctx.fillStyle = colour;
    ctx.fillRect(i % grid.w, Math.floor(i / grid.w), 1, 1);
  });
  return canvas;
}
