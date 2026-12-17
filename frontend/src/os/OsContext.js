import { createContext, useContext } from 'react';

/** open(app, params), toast({ text, tone, action }), and what only the desktop knows. */
export const OsContext = createContext(null);
export const useOs = () => useContext(OsContext);
