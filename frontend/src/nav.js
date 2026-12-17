// Lets the same views run on their own page and inside a ShieldOS window.
import { createContext, useContext } from 'react';

/**
 * embedded: the view is inside a ShieldOS window
 * active: that window has the focus, so it may listen to the keyboard
 * go: opens an address such as '#/cases/CASE-001' as a page or as an app
 */
export const NavContext = createContext({
  embedded: false,
  active: true,
  go: (hash) => { window.location.hash = hash; },
});
export const useNav = () => useContext(NavContext);
