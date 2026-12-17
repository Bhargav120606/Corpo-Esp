// Pixel-style icons on a 16 by 16 grid, one per log type.
const PATHS = {
  file_access: 'M3 1h7v1h1v1h1v1h1v11H3zM5 3v10h6V6H8V3z',
  email: 'M1 3h14v10H1zM3 5v1h1v1h2v1h1v1h2V8h1V7h2V6h1V5zM3 8v3h10V8h-1v1h-2v1H9v1H7v-1H6V9H4V8z',
  usb: 'M5 1h6v4h1v7h-1v2h-1v1H6v-1H5v-2H4V5h1zM6 2v3h1V2zM9 2v3h1V2zM6 7v4h4V7z',
  print: 'M4 1h8v4h3v7h-3v3H4v-3H1V5h3zM6 3v2h4V3zM6 9v4h4V9zM12 6v1h1V6z',
  login: 'M5 1h6v1h1v4h1v9H3V6h1V2h1zM6 3v3h4V3zM7 9v3h2V9z',
  network: 'M6 1h4v4H9v2h5v4h1v4h-5v-4h2V9H4v2h2v4H1v-4h1V7h5V5H6z',
};
const FALLBACK = 'M3 3h10v10H3zM5 5v6h6V5z';

export default function SourceIcon({ source }) {
  return (
    <svg className="source-icon" viewBox="0 0 16 16" width="20" height="20" aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d={PATHS[source] ?? FALLBACK} />
    </svg>
  );
}
