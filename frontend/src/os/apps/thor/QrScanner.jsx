import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { looksLikeLink } from '../../linkCheck.js';
import { analyzeLink } from './analyze.js';
import { addLog } from './shieldLog.js';
import { RiskMeter } from './ShieldUi.jsx';
import ThorLinkPage from '../ThorLinkPage.jsx';

// QR codes to test with. Scan them off this screen.
const SAMPLES = [
  { label: 'Official portal', data: 'https://portal.dundermifflin.example/maintenance' },
  { label: 'Fake helpdesk', data: 'https://dundermifflin-helpdesk.example/login' },
  { label: 'Look-alike letters', data: 'https://dunderrnifflin.example/verify' },
  { label: 'Hidden redirect', data: 'https://bit.ly/3xYz9Qa' },
  { label: 'Wi-Fi join', data: 'WIFI:T:WPA;S:Dunder-Guest-Free;P:welcome1;;' },
  { label: 'UPI payment', data: 'upi://pay?pa=dunder.fees@upi&pn=Dunder%20Mifflin%20Canteen&am=499&tn=Lunch' },
  { label: 'Ticket data', data: 'jomf+Qw5FXbRb8cw0gABbccWT+AYJBisC9bpQcGqoohRsduf45G==#{4}{4}{0|5|41|6B23E5A0c8f2cf00|1B58}' },
];

const qs = (text) => { try { return new URLSearchParams(text.split('?')[1] ?? ''); } catch { return new URLSearchParams(); } };

/** Works out what a QR payload is and who or what it points to, without opening it. */
export function describeQr(payload) {
  const text = payload.trim();
  const scheme = text.match(/^([a-z][a-z0-9+.-]*):/i)?.[1]?.toLowerCase();
  const embedded = text.match(/https?:\/\/[^\s"'<>|]+/i)?.[0];

  if (scheme === 'upi') {
    const q = qs(text);
    return { type: 'UPI payment request', headline: `Pays ${q.get('pn') || 'an unnamed payee'}`, rows: [['Payee name', q.get('pn') || 'not given'], ['UPI ID', q.get('pa') || 'not given'], ['Amount', q.get('am') ? `₹${q.get('am')}` : 'you type it'], ['Note', q.get('tn') || '-']], risk: 'Scanning to pay sends money. Only pay a payee you can confirm.' };
  }
  if (scheme === 'wifi') {
    const f = Object.fromEntries([...text.slice(5).matchAll(/([A-Z]):((?:\\.|[^;])*)/g)].map((m) => [m[1], m[2]]));
    return { type: 'Wi-Fi network', headline: `Joins the network "${f.S ?? 'unknown'}"`, rows: [['Network name', f.S ?? 'unknown'], ['Security', f.T ?? 'none'], ['Password', f.P ? 'included (hidden)' : 'none']], risk: 'It would join a Wi-Fi network. A fake network can read your traffic.' };
  }
  if (scheme === 'tel') return { type: 'Phone call', headline: `Calls ${text.slice(4)}`, rows: [['Number', text.slice(4)]], risk: 'It would start a phone call, a common vishing trick.' };
  if (scheme === 'sms' || scheme === 'smsto') return { type: 'Text message', headline: `Texts ${text.split(':')[1]}`, rows: [['Number', text.split(':')[1] ?? ''], ['Message', text.split(':').slice(2).join(':') || '-']], risk: 'It would draft a text to a number you did not choose.' };
  if (scheme === 'mailto') return { type: 'Email', headline: `Emails ${text.slice(7).split('?')[0]}`, rows: [['To', text.slice(7).split('?')[0]], ['Subject', qs(text).get('subject') || '-']], risk: 'It would start an email to an address you did not choose.' };
  if (scheme === 'geo') return { type: 'Map location', headline: `Opens map point ${text.slice(4)}`, rows: [['Coordinates', text.slice(4)]], risk: null };
  if (/^BEGIN:VCARD/i.test(text)) {
    const pick = (k) => text.match(new RegExp(`^${k}[^:]*:(.+)$`, 'im'))?.[1]?.trim() ?? '-';
    return { type: 'Contact card', headline: `Adds contact ${pick('FN')}`, rows: [['Name', pick('FN')], ['Phone', pick('TEL')], ['Email', pick('EMAIL')]], risk: 'A contact card can plant a look-alike number or address in your phone.' };
  }
  if (scheme === 'javascript' || scheme === 'data' || scheme === 'file') return { type: 'Script or local data', headline: 'Runs code, not a website', rows: [['Scheme', `${scheme}:`]], risk: 'It would run code or open local data in the browser.' };
  if (embedded || (looksLikeLink(text) && (!scheme || scheme === 'http' || scheme === 'https'))) {
    const link = embedded ?? text;
    let host = '';
    try { host = new URL(/^[a-z][a-z0-9+.-]*:/i.test(link) ? link : `https://${link}`).hostname; } catch { /* unreadable */ }
    return { type: 'Web link', headline: `Goes to ${host || link}`, link, rows: [['Website', host || 'unreadable'], ['Full address', link]], risk: null };
  }
  const base64 = /^[A-Za-z0-9+/=_-]{24,}/.test(text);
  const fields = text.split('|').length;
  return {
    type: 'Encoded data (no link)', opaque: true, headline: 'No website or name is inside this code',
    rows: [['Size', `${text.length} characters`], ['Looks like', base64 ? 'Base64 / encrypted data' : fields > 3 ? `${fields} fields split by "|"` : 'Plain or unknown text'], ['Starts with', `${text.slice(0, 24)}...`]],
    risk: 'Tickets, boarding passes and ID cards use this. Only the issuer\'s own app (for example the metro operator\'s) can read it, so Thor cannot name a destination.',
  };
}

/** Only a link on the official list is ever allowed. */
export function judgeQr(payload, flagged = []) {
  const info = describeQr(payload);
  if (info.type === 'Web link') {
    const analysis = analyzeLink(info.link, { flagged });
    return { kind: 'link', info, analysis, allowed: analysis.base.official, why: null };
  }
  if (info.opaque) return { kind: 'opaque', info, analysis: null, allowed: false, why: info.risk };
  return { kind: 'other', info, analysis: null, allowed: false, why: info.risk ?? 'This is not a web address. Thor only trusts QR codes that lead to a checked official link.' };
}

/** Scan a QR code with the camera (or an image). Nothing is opened: Thor decodes, judges, and blocks anything unknown. */
export default function QrScanner({ flagged, onReport }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [payload, setPayload] = useState(null);
  const [samples, setSamples] = useState([]);
  const verdict = payload === null ? null : judgeQr(payload, flagged);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setRunning(false);
  }, []);
  useEffect(() => stop, [stop]);

  useEffect(() => {
    let live = true;
    Promise.all(SAMPLES.map((s) => QRCode.toDataURL(s.data, { margin: 2, width: 180 }))).then((urls) => live && setSamples(urls));
    return () => { live = false; };
  }, []);

  const handle = useCallback((text) => {
    setPayload(text);
    const v = judgeQr(text, flagged);
    addLog({
      type: 'qr', target: text.length > 120 ? `${text.slice(0, 117)}...` : text,
      level: v.allowed ? 'safe' : v.kind === 'opaque' ? 'suspicious' : v.analysis?.level ?? 'dangerous', score: v.analysis?.score ?? (v.kind === 'opaque' ? 30 : 70),
      action: v.allowed ? 'allowed' : v.kind === 'opaque' ? 'not opened' : 'blocked', notes: `${v.info.headline}. ${v.allowed ? 'Official link' : (v.why ?? v.analysis?.signals[0]?.text ?? '')}`,
    });
  }, [flagged]);

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, 0, 0);
      const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (code?.data) { stop(); handle(code.data); return; }
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  }, [handle, stop]);

  const start = async () => {
    setError('');
    setPayload(null);
    if (!navigator.mediaDevices?.getUserMedia) { setError('This browser cannot open a camera here. Upload an image instead.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = stream;
      setRunning(true);
      requestAnimationFrame(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play().then(() => { rafRef.current = requestAnimationFrame(scanFrame); }).catch(() => {});
      });
    } catch (e) {
      setError(e?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow it in the address bar, or upload an image instead.' : 'No camera found. Upload an image instead.');
    }
  };

  const fromFile = (file) => {
    if (!file) return;
    setError('');
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const code = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      URL.revokeObjectURL(img.src);
      if (code?.data) handle(code.data); else setError('Thor could not find a QR code in that image.');
    };
    img.onerror = () => setError('That file is not an image Thor can read.');
    img.src = URL.createObjectURL(file);
  };

  return (
    <div className="shield-grid">
      <h2 style={{ margin: 0 }}>QR Code Checker</h2>
      <p style={{ margin: 0, color: '#475569' }}>
        Scan a QR code. Thor reads the address <strong>without opening it</strong>, then allows only links on the office&apos;s official list. Anything unknown is blocked.
      </p>

      <div className="shield-card">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          {!running
            ? <button type="button" className="button button-main" onClick={start}>Open camera</button>
            : <button type="button" className="button" onClick={stop}>Stop camera</button>}
          <label className="button" style={{ cursor: 'pointer' }}>
            Upload QR image
            <input type="file" accept="image/*" hidden onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
        {error && <p role="alert" style={{ color: '#b91c1c', fontSize: 13.5, margin: '0 0 8px' }}>{error}</p>}
        {running && (
          <div style={{ position: 'relative', maxWidth: 420 }}>
            <video ref={videoRef} playsInline muted style={{ width: '100%', border: '2px solid #181825', background: '#000' }} />
            <span style={{ position: 'absolute', inset: '18%', border: '3px dashed #facc15', pointerEvents: 'none' }} />
            <p style={{ margin: '6px 0 0', fontSize: 12.5, color: '#475569' }}>Hold a QR code inside the frame. The camera stays on this device.</p>
          </div>
        )}
        <canvas ref={canvasRef} hidden />
      </div>

      {verdict && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="shield-card">
            <span style={{ fontSize: 12, color: '#64748b' }}>This QR code is a: {verdict.info.type}</span>
            <h3 style={{ margin: '4px 0 8px', fontSize: 18 }}>{verdict.info.headline}</h3>
            <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 14px', fontSize: 13.5 }}>
              {verdict.info.rows.map(([k, v]) => (
                <div key={k} style={{ display: 'contents' }}><dt style={{ fontWeight: 700 }}>{k}</dt><dd style={{ margin: 0, overflowWrap: 'anywhere', fontFamily: "'IBM Plex Mono', monospace" }}>{v}</dd></div>
              ))}
            </dl>
            <details style={{ marginTop: 10 }}>
              <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 700 }}>Show raw decoded text (not opened)</summary>
              <p style={{ margin: '6px 0 0', fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, overflowWrap: 'anywhere' }}>{payload}</p>
            </details>
          </div>
          {verdict.allowed ? (
            <div className="shield-card" style={{ background: '#dcfce7' }}>
              <strong style={{ color: '#166534' }}>ALLOWED · official link</strong>
              <p style={{ margin: '6px 0 0', fontSize: 13.5 }}>It passed every rule of the office link protocol. Thor still did not open it for you.</p>
            </div>
          ) : verdict.kind === 'opaque' ? (
            <div className="shield-card" style={{ background: '#fef9c3', borderColor: '#a16207' }}>
              <strong style={{ color: '#854d0e' }}>NO LINK FOUND · Thor did nothing with it</strong>
              <p style={{ margin: '6px 0 0', fontSize: 13.5 }}>{verdict.why} If you did not expect this code, or it was stuck over another one, do not trust it.</p>
              <div style={{ marginTop: 10 }}><button type="button" className="button" onClick={() => setPayload(null)}>Scan another</button></div>
            </div>
          ) : (
            <div className="shield-card" style={{ background: '#fee2e2', borderColor: '#991b1b' }}>
              <strong style={{ color: '#991b1b' }}>BLOCKED · unknown or unsafe QR code</strong>
              <p style={{ margin: '6px 0 0', fontSize: 13.5 }}>{verdict.why ?? `It goes to ${verdict.info.rows[0]?.[1]}, which is not on the office list of checked sites. Do not open it, and never enter a password or bank details after scanning.`}</p>
              <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                <button type="button" className="button button-main" onClick={onReport}>Report it in Mail</button>
                <button type="button" className="button" onClick={() => setPayload(null)}>Scan another</button>
              </div>
            </div>
          )}
          {verdict.analysis && <RiskMeter analysis={verdict.analysis} />}
          {verdict.analysis && <ThorLinkPage result={verdict.analysis.base} onHome={() => setPayload(null)} onReport={onReport} />}
        </div>
      )}

      <div className="shield-card">
        <h3>Practice codes</h3>
        <p style={{ margin: '0 0 10px', fontSize: 13.5 }}>Point your camera at these on the screen, or right-click and save one, then upload it.</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {samples.map((url, i) => (
            <figure key={SAMPLES[i].label} style={{ margin: 0, textAlign: 'center' }}>
              <img src={url} alt={`QR code: ${SAMPLES[i].label}`} width={140} height={140} style={{ background: '#fff', border: '2px solid #181825' }} />
              <figcaption style={{ fontSize: 12, marginTop: 4 }}>{SAMPLES[i].label}</figcaption>
              <button type="button" className="button" style={{ fontSize: 11, marginTop: 4 }} onClick={() => handle(SAMPLES[i].data)}>Test without camera</button>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}
