import { useEffect, useRef } from 'react';
import Window from '../components/Window.jsx';

/** A window over the story screens. Escape or the button closes it. */
export default function Dialog({ file, title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="dialog" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <Window file={file} title={title} actions={<button type="button" className="button" onClick={onClose}>Close</button>}>
        {children}
      </Window>
    </dialog>
  );
}
