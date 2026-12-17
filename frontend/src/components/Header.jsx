import { useData } from '../DataContext.jsx';
import HomeLink from './HomeLink.jsx';

const TABS = [['overview', 'Overview'], ['cases', 'Cases'], ['alerts', 'Alerts']];

export default function Header({ view }) {
  const { mode, recheck, auth, forceDemo, setForceDemo } = useData();
  return (
    <>
      <header className="header">
        <div className="shell header-inner">
          <div className="brand">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="52" height="52" />
            <div>
              <p className="brand-name">Branch Shield Forensics</p>
              <p className="brand-sub">Who leaked the data?</p>
            </div>
          </div>
          <nav className="tabs" aria-label="Main">
            {TABS.map(([id, label]) => (
              <a key={id} href={`#/${id}`} className="tab" aria-current={view === id ? 'page' : undefined}>{label}</a>
            ))}
            <a href="#/office" className="tab tab-story">Detective office</a>
            <a href="#/os" className="tab tab-story">ShieldOS</a>
            <HomeLink />
          </nav>
        </div>
      </header>
      <div className="notice">
        <div className="shell notice-inner">
          <p>
            Persons of interest are leads for human review, not verdicts.
            {auth.user && <> Signed in: <strong>{auth.user.display_name}</strong> ({auth.user.role}).</>}
          </p>
          <div className="mode" role="status">
            {mode === 'checking' && 'Looking for the API'}
            {mode === 'live' && <><i className="mode-light" aria-hidden="true" />Live data</>}
            {mode === 'demo' && (
              <>
                <strong>{forceDemo ? 'Demo data (chosen)' : 'Demo data (API offline)'}</strong>
                <button type="button" className="link-button" onClick={forceDemo ? () => setForceDemo(false) : recheck}>
                  {forceDemo ? 'Use live data' : 'Check again'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
