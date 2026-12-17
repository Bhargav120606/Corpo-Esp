import { useState } from 'react';

/** Live cases can hold hundreds of events, so long lists open one page at a time. */
export function usePaged(items, size = 40) {
  const [limit, setLimit] = useState(size);
  const hidden = Math.max(0, items.length - limit);
  return {
    visible: items.slice(0, limit),
    more: hidden > 0 && (
      <button type="button" className="button show-more" onClick={() => setLimit((n) => n + size)}>
        Show {Math.min(size, hidden)} more ({hidden} hidden)
      </button>
    ),
  };
}
