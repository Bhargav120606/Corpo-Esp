// All ShieldOS apps. To add one: add a line here, its view in views.js and an icon in AppIcon.jsx.
export const APPS = [
  { id: 'html', name: 'HTML Viewer', file: 'case-dossier.html', size: { w: 1080, h: 610 } },
  { id: 'mail', name: 'Mail', file: 'inbox.mbx', size: { w: 1120, h: 590 } },
  { id: 'sendmsg', name: 'Send Message', file: 'send-message.app', size: { w: 980, h: 600 } },
  { id: 'submit-spam', name: 'Submit Spam', file: 'submit-spam.exe', size: { w: 860, h: 560 } },
  { id: 'thor', name: 'Thor Browser', file: 'thor://search', size: { w: 1060, h: 600 } },
  { id: 'campaigns', name: 'Campaigns', file: 'campaigns.db', size: { w: 980, h: 580 } },
  { id: 'cases', name: 'Case Files', file: 'cases/', size: { w: 1080, h: 590 } },
  { id: 'locker', name: 'Evidence Locker', file: 'chain.sha256', size: { w: 980, h: 560 } },
  { id: 'replay', name: 'Replay', file: 'replay.avi', size: { w: 1060, h: 590 } },
  { id: 'office', name: 'Pixel Office', file: 'office.exe', size: { w: 1060, h: 590 } },
  { id: 'interview', name: 'Video Call', file: 'interview.call', size: { w: 960, h: 590 } },
  { id: 'security', name: 'Security Center', file: 'status.log', size: { w: 1120, h: 590 } },
  { id: 'scanos', name: 'ScanOS', file: 'scan.sys', size: { w: 980, h: 600 } },
  { id: 'terminal', name: 'Terminal', file: 'shield.sh', size: { w: 760, h: 460 } },
  { id: 'notepad', name: 'Notepad', file: 'final-call.txt', size: { w: 900, h: 590 } },
];
export const appName = (id) => APPS.find((a) => a.id === id)?.name ?? id;
