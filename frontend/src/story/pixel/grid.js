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
