/**
 * Measures a memo page. The picture stands right of the memo, or below it on a phone.
 * wide and tall: the dots the picture needs. Returns the dot size, the page in dots, and the space for the picture.
 */
export function besideMemo(page, { wide, tall, phoneWide = wide }) {
  const { width, height } = page.getBoundingClientRect();
  const small = width <= 860;
  const from = small ? 0 : Math.min(680, width * 0.42) + width * 0.025 + 16; // the right edge of the memo, see .intro-inner
  const dot = Math.max(1, small ? Math.floor(width / phoneWide) : Math.min(Math.floor((width - from) / wide), Math.floor(height / tall)));
  const w = Math.ceil(width / dot);
  const left = Math.ceil(from / dot);
  return { dot, w, h: Math.ceil(height / dot), left, width: w - left };
}
