/** The way back to the first page. `floating` pins it to the top right of screens that have no bar of their own. */
export default function HomeLink({ floating = false, className = '' }) {
  return (
    <a className={`button home-link ${floating ? 'home-float' : ''} ${className}`} href="#/" onClick={(e) => e.stopPropagation()}>
      Exit to Homepage
    </a>
  );
}
