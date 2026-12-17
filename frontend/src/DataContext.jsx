import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createClient, probeApi } from './api.js';

const DataContext = createContext(null);
export const useData = () => useContext(DataContext);

const NO_CAMPAIGNS = { status: 'loading', data: [] };
const RECHECK_MS = 20_000;
const AUTH_STORAGE_KEY = 'branch_shield_auth';

function loadStoredAuth() {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : { user: null, token: null };
  } catch {
    return { user: null, token: null };
  }
}

function saveStoredAuth(auth) {
  try {
    if (auth?.token) window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
    else window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage quota or private mode failures.
  }
}

/** Holds the data mode (checking, live or demo), auth session, and analysis run state. */
export function DataProvider({ children }) {
  const [found, setMode] = useState('checking');
  const [forceDemo, setForceDemo] = useState(false); // lets a presenter use the demo case while the API is up
  const mode = forceDemo ? 'demo' : found;
  const [version, setVersion] = useState(0); // goes up to make every screen reload
  const [run, setRun] = useState({ status: 'idle' });
  const [auth, setAuth] = useState(loadStoredAuth);
  const [submitters, setSubmitters] = useState([]);
  const probing = useRef(null);

  const recheck = useCallback(() => {
    probing.current ??= probeApi().then(setMode).finally(() => { probing.current = null; });
    return probing.current;
  }, []);

  useEffect(() => { recheck(); }, [recheck]);

  // In demo mode, keep looking for the API so live data appears without a page reload.
  useEffect(() => {
    if (found !== 'demo') return undefined;
    const timer = setInterval(recheck, RECHECK_MS);
    window.addEventListener('focus', recheck);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', recheck);
    };
  }, [found, recheck]);

  const client = useMemo(() => (mode === 'checking' ? null : createClient(mode)), [mode]);

  // Campaigns are shared: the threat badge, Mail, Campaigns and the final call all use them.
  const [campaigns, setCampaigns] = useState(NO_CAMPAIGNS);
  const loadCampaigns = useCallback(async () => {
    if (!client) return;
    try {
      const data = await client.campaigns();
      if (client === clientNow.current) setCampaigns({ status: 'ready', data });
    } catch (error) {
      if (client === clientNow.current) setCampaigns({ status: 'error', error, data: [] });
    }
  }, [client]);
  const clientNow = useRef(client);
  clientNow.current = client;
  useEffect(() => {
    setCampaigns(NO_CAMPAIGNS);
    loadCampaigns();
  }, [loadCampaigns, version]);

  const quarantine = useCallback(async (id) => {
    await client.quarantine(id);
    setCampaigns((old) => ({ ...old, data: old.data.map((c) => (c.campaign_id === id ? { ...c, quarantined: true } : c)) }));
  }, [client]);

  const refreshSubmitters = useCallback(async () => {
    if (!client) return;
    try {
      setSubmitters(await client.submitters());
    } catch {
      // Non-fatal: login form still allows typing username manually.
    }
  }, [client]);

  useEffect(() => {
    refreshSubmitters();
  }, [refreshSubmitters]);

  useEffect(() => {
    if (!client || !auth.token) return;
    client.me(auth.token).then(
      (user) => setAuth((prev) => ({ ...prev, user })),
      () => {
        saveStoredAuth(null);
        setAuth({ user: null, token: null });
      },
    );
  }, [client]);

  const login = useCallback(async (username, password) => {
    if (!client) return null;
    const session = await client.login(username, password);
    saveStoredAuth(session);
    setAuth(session);
    return session;
  }, [client]);

  const register = useCallback(async (username, displayName, role, password) => {
    if (!client) return null;
    const session = await client.register(username, displayName, role, password);
    saveStoredAuth(session);
    setAuth(session);
    await refreshSubmitters();
    return session;
  }, [client, refreshSubmitters]);

  const logout = useCallback(async () => {
    if (client && auth.token) {
      try {
        await client.logout(auth.token);
      } catch {
        // Ignore network/revocation errors on local sign-out.
      }
    }
    saveStoredAuth(null);
    setAuth({ user: null, token: null });
  }, [client, auth.token]);

  const runAnalysis = useCallback(async () => {
    setRun({ status: 'running' });
    try {
      const result = await client.run();
      setRun({ status: 'done', result });
      setVersion((v) => v + 1);
    } catch (error) {
      setRun({ status: 'error', error });
      if (error.kind === 'network') recheck();
    }
  }, [client, recheck]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const value = useMemo(
    () => ({ mode, forceDemo, setForceDemo, client, version, recheck, run, runAnalysis, auth, submitters, login, register, logout, campaigns, loadCampaigns, quarantine, refresh }),
    [mode, forceDemo, client, version, recheck, run, runAnalysis, auth, submitters, login, register, logout, campaigns, loadCampaigns, quarantine, refresh],
  );
  return <DataContext value={value}>{children}</DataContext>;
}

/**
 * Loads data for a screen: useResource((api) => api.caseById(id), [id]).
 * Reloads when the mode changes or an analysis run finishes.
 */
export function useResource(load, deps = []) {
  const { client, version, recheck } = useData();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    if (!client) return undefined;
    let current = true;
    setState({ status: 'loading' });
    load(client).then(
      (data) => current && setState({ status: 'ready', data }),
      (error) => {
        if (!current) return;
        setState({ status: 'error', error });
        if (error.kind === 'network') recheck(); // the API may have gone down
      },
    );
    return () => { current = false; };
    // `load` is a new function on each render; `deps` says when it really changes.
  }, [client, version, attempt, recheck, ...deps]);

  return { ...state, retry: () => setAttempt((n) => n + 1) };
}
