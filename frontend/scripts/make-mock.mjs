// Writes public/mock/{alerts,cases,eval,story,mail,mail-inspect,campaigns}.json in the shape of the
// shared data contract (sections 5.1 to 5.4, and contract v3 for email). Run with `npm run mock`. Output is the same on every run.
// Hashes are real: they follow the contract's evidence rule over the mock rows below.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CAMPAIGNS, DOMAINS, MAILS } from './mock-mail.mjs';

const OUT = new URL('../public/mock/', import.meta.url);
const NOTE = 'Lead for human review, not a verdict.';

const size = (kb) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
const at = (day, time) => `2026-${day}T${time}+05:30`;

// One builder per log type. `key` is a local name so alerts and evidence can point at events.
const file = (key, day, time, employee_id, device_id, file_path, sensitivity, action, kb) => ({
  key, source: 'file_access', prefix: 'f',
  row: { timestamp: at(day, time), employee_id, device_id, file_path, sensitivity, action, size_kb: kb },
  description: `${{ open: 'Opened', download: 'Downloaded', copy: 'Copied', delete: 'Deleted' }[action]} ${file_path} (${sensitivity}, ${size(kb)})`,
});
const email = (key, day, time, employee_id, direction, to_address, subject, attachment_name, kb) => ({
  key, source: 'email', prefix: 'e',
  row: { timestamp: at(day, time), employee_id, direction, to_address, subject, body_snippet: '', attachment_name, attachment_size_kb: kb || '' },
  description: `${direction === 'outbound' ? `Sent "${subject}" to ${to_address}` : `Received "${subject}"`}${attachment_name ? ` with ${attachment_name} (${size(kb)})` : ''}`,
});
const usb = (key, day, time, employee_id, device_id, usb_serial, action, files_copied, size_mb, registered) => ({
  key, source: 'usb', prefix: 'u',
  row: { timestamp: at(day, time), employee_id, device_id, usb_serial, action, files_copied, size_mb, registered },
  description: action === 'insert'
    ? `Plugged in ${registered ? 'company' : 'unregistered'} USB ${usb_serial} on ${device_id}`
    : `Copied ${files_copied} files (${size_mb} MB) to ${registered ? 'company' : 'unregistered'} USB ${usb_serial}`,
});
const print = (key, day, time, employee_id, document_name, pages, sensitivity) => ({
  key, source: 'print', prefix: 'p',
  row: { timestamp: at(day, time), employee_id, document_name, pages, sensitivity },
  description: `Printed ${document_name} (${pages} pages, ${sensitivity})`,
});
const login = (key, day, time, employee_id, device_id, ip, success, location) => ({
  key, source: 'login', prefix: 'l',
  row: { timestamp: at(day, time), employee_id, device_id, ip, success, location },
  description: `${success ? 'Logged in' : 'Failed login'} on ${device_id} from ${location} (${ip})`,
});
const net = (key, day, time, employee_id, device_id, src_ip, dst_ip, dst_domain, mb) => ({
  key, source: 'network', prefix: 'n', employee_id,
  row: { timestamp: at(day, time), device_id, src_ip, dst_ip, dst_domain, bytes_out: Math.round(mb * 1048576), protocol: 'TCP', port: 443 },
  description: `${device_id} sent ${mb} MB to ${dst_domain}`,
});

// Emails with their shield scores live in mock-mail.mjs.
const mail = (key) => {
  const m = MAILS.find((x) => x.key === key);
  const event = email(key, m.day, m.time, m.employee_id, m.direction ?? 'inbound', m.to, m.subject, '', 0);
  event.row.body_snippet = m.body;
  if (m.verdict === 'phishing') {
    event.kind = 'phishing_email';
    event.description = `Received "${m.subject}" from ${m.from}`;
  }
  return event;
};
/** A click or a report on an email. It points at the email but has its own ID. */
const mailAction = (key, about, day, time, kind, description) => {
  const { employee_id } = MAILS.find((x) => x.key === about);
  return { key, about, kind, source: 'email', prefix: 'e', row: { timestamp: at(day, time), employee_id }, description };
};
const mailAlert = (key) => {
  const m = MAILS.find((x) => x.key === key);
  const impersonation = m.verdict === 'impersonation';
  return [impersonation ? 'shield_impersonation' : 'shield_phishing', 'email_shield', 'high', m.risk, m.employee_id, [key],
    impersonation ? `Possible impersonation of ${m.name}` : `Phishing email to ${m.employee_id}`,
    m.signals.map((x) => x[2]).slice(0, 2).join('. '), { category: m.verdict, signals: m.signals.map((x) => x[0]) }];
};

const CASES = [
  {
    case_id: 'CASE-001',
    chapter_title: 'Case 001: The 2 AM Download',
    case_type: 'insider_exfiltration',
    narrative:
      'The office was dark at 02:04 when Karthik Subramanian\'s account came in from Mysuru, on the second try. By 02:41 six confidential files had left the sales folders, client list first, price plan close behind. Eleven minutes later a file called photos.zip went to a private mailbox, and 18.4 MB is a lot of photos. At 09:20 a contact list landed at a PaperPlex address with the subject "As discussed". Then two local copies vanished, as if they had never been there. Someone was in a hurry, and hurry leaves prints.',
    key: ['a6', 'a8', 'a12', 'a16', 'a19'],
    title: 'After-hours client list download, then email to a personal address',
    severity: 'critical',
    summary:
      'At 02:04 on 3 December, E007 logged in from outside the office and downloaded six confidential sales files in 31 minutes, including the full client list and the price plan for the upcoming bid. The same files went out in an archive to a personal address at 02:52, and a second message reached a PaperPlex address at 09:20. Two of the local copies were then deleted.',
    persons_of_interest: [
      { employee_id: 'E007', name: 'Karthik Subramanian', confidence: 0.91, reasons: [
        'Downloaded 6 confidential files between 02:10 and 02:41, with no earlier night-time activity',
        'Emailed an 18.4 MB archive to a personal address 11 minutes after the last download',
        'Wrote to a paperplex.example address the same morning',
        'Deleted 2 of the local copies after sending'] },
      { employee_id: 'E008', name: 'Neha Kulkarni', confidence: 0.34, reasons: [
        'Shared the client list folder with E007 the day before',
        'Opened the same price plan, but during normal hours and as part of the bid team'] },
    ],
    events: [
      file('a1', '12-02', '11:02:18', 'E008', 'D008', '/sales/bids/q1_price_plan.xlsx', 'confidential', 'open', 1843),
      email('a2', '12-02', '11:26:40', 'E008', 'outbound', 'karthik.subramanian@dundermifflin.example', 'Client folder access for the bid', '', 0),
      file('a3', '12-02', '16:48:05', 'E007', 'D007', '/sales/clients/client_list_2026.xlsx', 'confidential', 'open', 2150),
      login('a4', '12-03', '02:01:37', 'E007', 'D007', '203.0.113.47', false, 'Remote, Mysuru'),
      login('a5', '12-03', '02:04:12', 'E007', 'D007', '203.0.113.47', true, 'Remote, Mysuru'),
      file('a6', '12-03', '02:10:00', 'E007', 'D007', '/sales/clients/client_list_2026.xlsx', 'confidential', 'download', 2150),
      file('a7', '12-03', '02:14:09', 'E007', 'D007', '/sales/clients/contract_renewals.xlsx', 'confidential', 'download', 3277),
      file('a8', '12-03', '02:19:51', 'E007', 'D007', '/sales/bids/q1_price_plan.xlsx', 'confidential', 'download', 1843),
      file('a9', '12-03', '02:27:30', 'E007', 'D007', '/sales/bids/discount_rules.docx', 'confidential', 'download', 964),
      file('a10', '12-03', '02:35:16', 'E007', 'D007', '/sales/clients/key_contacts.csv', 'confidential', 'download', 512),
      file('a11', '12-03', '02:41:00', 'E007', 'D007', '/sales/bids/bid_strategy.pptx', 'confidential', 'download', 11264),
      email('a12', '12-03', '02:52:24', 'E007', 'outbound', 'karthik.s.personal@mail.example', 'photos', 'photos.zip', 18842),
      net('a13', '12-03', '02:53:02', 'E007', 'D007', '10.0.4.17', '198.51.100.23', 'mail.example', 18.6),
      login('a14', '12-03', '08:57:43', 'E007', 'D007', '10.0.4.17', true, 'Bengaluru office'),
      print('a15', '12-03', '09:08:29', 'E007', 'key_contacts.csv', 14, 'confidential'),
      email('a16', '12-03', '09:20:00', 'E007', 'outbound', 'j.hale@paperplex.example', 'As discussed', 'key_contacts.csv', 512),
      usb('a17', '12-03', '09:31:11', 'E007', 'D007', 'USB-DM-0044', 'insert', 0, 0, true),
      file('a18', '12-03', '09:44:50', 'E007', 'D007', '/local/downloads/client_list_2026.xlsx', 'confidential', 'delete', 2150),
      file('a19', '12-03', '09:45:06', 'E007', 'D007', '/local/downloads/q1_price_plan.xlsx', 'confidential', 'delete', 1843),
    ],
    evidence: {
      a5: 'Remote login at 02:04 after one failed attempt', a6: 'Download of the full client list',
      a8: 'Download of the Q1 price plan', a11: 'Download of the bid strategy deck',
      a12: 'Archive sent to a personal address', a13: 'Outbound traffic matching the archive size',
      a16: 'Contact list sent to a PaperPlex address', a19: 'Local copy of the price plan deleted',
    },
    alerts: [
      ['rule_after_hours_download', 'rule', 'critical', 0.95, 'E007', ['a6', 'a7', 'a8', 'a9', 'a10', 'a11'], '6 confidential files downloaded between 02:10 and 02:41', 'Employee E007 downloaded 6 confidential files outside working hours. Their usual count at night is zero.'],
      ['rule_external_email_attachment', 'rule', 'critical', 0.93, 'E007', ['a12', 'a16'], '2 attachments sent outside the company', 'Employee E007 sent attachments to a personal address and to a competitor domain within 7 hours of the downloads.'],
      ['iforest_daily_profile', 'isolation_forest', 'high', 0.84, 'E007', ['a5', 'a6', 'a12'], 'Unusual day for E007 on 3 December', 'Night logins, confidential downloads and outbound mail size were all far from this employee\'s normal day.'],
      ['autoencoder_sequence', 'autoencoder', 'high', 0.79, 'E007', ['a12', 'a18', 'a19'], 'Rare sequence: download, send, delete', 'The model could not reconstruct this order of actions well. It was not seen in the normal training days.'],
      ['rule_failed_then_remote_login', 'rule', 'medium', 0.52, 'E007', ['a4', 'a5'], 'Remote login after a failed attempt', 'A failed login was followed by a successful one from the same outside address at 02:04.'],
    ],
  },
  {
    case_id: 'CASE-002',
    chapter_title: 'Case 002: The USB in the Drawer',
    case_type: 'insider_exfiltration',
    narrative:
      'It started with a polite question to HR about notice periods. Two days later Vikram Deshpande stayed late, and at 18:44 a drive nobody had approved, K7-99213, clicked into D011. Forty-three files went across in twelve minutes. At 19:22 the printer pushed out 38 pages of supplier costs, and by 19:40 the resignation letter was sent. One loose thread remains: Sneha Reddy had logged in on that same machine at 18:06. A good detective checks whose hands were on the keyboard.',
    key: ['b8', 'b12', 'b13', 'b16'],
    title: 'Price plan copied to an unregistered USB drive before a resignation',
    severity: 'high',
    summary:
      'Between 8 and 10 December, E011 opened finance files outside their usual area, plugged in a USB drive that the company has not approved, and copied 43 files to it. They printed the supplier cost sheet the same evening. One login on their device came from another employee, so shared use of the machine needs to be ruled out.',
    persons_of_interest: [
      { employee_id: 'E011', name: 'Vikram Deshpande', confidence: 0.82, reasons: [
        'Copied 43 files (212 MB) to unregistered USB K7-99213',
        'Printed 38 pages of the confidential supplier cost sheet at 19:22',
        'Opened 3 pricing and supplier files that they had not used in the previous three weeks',
        'Asked HR about the notice period on 8 December'] },
      { employee_id: 'E013', name: 'Sneha Reddy', confidence: 0.41, reasons: [
        'Logged in on D011 forty minutes before the USB copy',
        'No USB or print activity under their own account'] },
    ],
    events: [
      email('b1', '12-08', '10:12:33', 'E011', 'outbound', 'hr@dundermifflin.example', 'Question about notice period', '', 0),
      login('b2', '12-09', '09:03:21', 'E011', 'D011', '10.0.6.31', true, 'Bengaluru office'),
      file('b3', '12-09', '14:22:08', 'E011', 'D011', '/finance/pricing/paper_cost_model.xlsx', 'confidential', 'open', 4301),
      file('b4', '12-09', '14:37:55', 'E011', 'D011', '/finance/pricing/q1_price_plan_final.xlsx', 'confidential', 'open', 2048),
      file('b5', '12-09', '15:02:12', 'E011', 'D011', '/finance/suppliers/supplier_costs.xlsx', 'confidential', 'open', 3686),
      net('b6', '12-09', '15:19:47', 'E011', 'D011', '10.0.6.31', '192.0.2.80', 'jobs-board.example', 0.4),
      login('b7', '12-10', '08:59:02', 'E011', 'D011', '10.0.6.31', true, 'Bengaluru office'),
      file('b8', '12-10', '17:41:19', 'E011', 'D011', '/finance/pricing/q1_price_plan_final.xlsx', 'confidential', 'copy', 2048),
      login('b9', '12-10', '18:06:44', 'E013', 'D011', '10.0.6.31', true, 'Bengaluru office'),
      file('b10', '12-10', '18:11:20', 'E013', 'D011', '/finance/reports/month_end.xlsx', 'internal', 'open', 870),
      login('b11', '12-10', '18:38:15', 'E011', 'D011', '10.0.6.31', true, 'Bengaluru office'),
      usb('b12', '12-10', '18:44:03', 'E011', 'D011', 'K7-99213', 'insert', 0, 0, false),
      usb('b13', '12-10', '18:46:58', 'E011', 'D011', 'K7-99213', 'copy', 31, 148, false),
      usb('b14', '12-10', '18:58:27', 'E011', 'D011', 'K7-99213', 'copy', 12, 64, false),
      file('b15', '12-10', '19:15:40', 'E011', 'D011', '/finance/suppliers/supplier_costs.xlsx', 'confidential', 'open', 3686),
      print('b16', '12-10', '19:22:09', 'E011', 'supplier_costs.xlsx', 38, 'confidential'),
      email('b17', '12-10', '19:40:31', 'E011', 'outbound', 'hr@dundermifflin.example', 'Resignation', 'resignation_letter.pdf', 86),
    ],
    evidence: {
      b4: 'First recent access to the final price plan', b8: 'Local copy made of the price plan',
      b9: 'Second person logged in on the same device', b12: 'Unregistered USB drive plugged in',
      b13: '31 files copied to the USB drive', b16: 'Supplier cost sheet printed after hours',
    },
    alerts: [
      ['rule_unregistered_usb', 'rule', 'critical', 0.9, 'E011', ['b12', 'b13', 'b14'], '43 files copied to an unregistered USB drive', 'USB K7-99213 is not on the approved list. Employee E011 copied 212 MB to it in 12 minutes.'],
      ['rule_confidential_print', 'rule', 'medium', 0.58, 'E011', ['b16'], '38 confidential pages printed at 19:22', 'The print job ran after working hours and is larger than any other job by this employee.'],
      ['iforest_daily_profile', 'isolation_forest', 'high', 0.76, 'E011', ['b3', 'b4', 'b5', 'b13'], 'Unusual file mix for E011', 'Access to pricing and supplier folders, plus USB volume, was far from this employee\'s normal day.'],
      ['autoencoder_sequence', 'autoencoder', 'medium', 0.61, 'E011', ['b8', 'b13', 'b16'], 'Rare sequence: copy, USB, print', 'These actions rarely happen together in the normal training days.'],
    ],
  },
  {
    case_id: 'CASE-003',
    chapter_title: 'Case 003: The Borrowed Name',
    case_type: 'possible_account_takeover',
    narrative:
      'At nine in the morning a helpdesk that does not exist asked Meera Joshi for a password. Meera clicked, felt uneasy, and reported it. Then Meera went home at six, like always. At 23:17 someone started guessing at the lock: four wrong passwords, then the right one, all from an address that no one at Dunder Mifflin had ever used. For five nights the same stranger wore the same name, copied one bid archive, and sent it to a site called dropcrate.example at about 23:40. Each morning Meera signed in from the usual desk and noticed only an odd email about storage space. The logs say Meera did it. The logs only know the name on the account.',
    key: ['m1', 'c2', 'c6', 'c8', 'c13'],
    campaign_ids: ['CAMP-001'],
    title: 'Fake helpdesk email, then nightly uploads from an outside login',
    severity: 'medium',
    summary:
      'On 4 December, E016 clicked a link in a fake helpdesk email. From that night, the account was used for five nights from an outside address, after four failed logins in a row. Each night one bid archive was copied and between 38 and 46 MB went to dropcrate.example at close to 23:40. The account owner kept logging in from the office each morning, so someone else may have had the password.',
    persons_of_interest: [
      { employee_id: 'E016', name: 'Meera Joshi', confidence: 0.67, reasons: [
        'Clicked a link in a fake helpdesk email on 4 December, and later reported it',
        'This account sent 211 MB to dropcrate.example over five nights',
        'Each upload came within 10 minutes of copying a bid archive file',
        'Four failed logins came first, all from an address never seen before',
        'The same account logged in normally from the office the next morning'] },
    ],
    events: [
      login('c0', '12-04', '08:52:30', 'E016', 'D016', '10.0.9.23', true, 'Bengaluru office'),
      mail('m1'),
      mailAction('m1-click', 'm1', '12-04', '09:12:26', 'phishing_click', 'Clicked the link in "Your password expires today, verify now". It opened dundermifflin-helpdesk.example'),
      mailAction('m1-report', 'm1', '12-04', '09:41:08', 'report', 'Reported "Your password expires today, verify now" to the security team'),
      login('c1a', '12-04', '23:17:04', 'E016', 'D016', '203.0.113.112', false, 'Outside VPN exit'),
      login('c1b', '12-04', '23:17:41', 'E016', 'D016', '203.0.113.112', false, 'Outside VPN exit'),
      login('c1c', '12-04', '23:18:26', 'E016', 'D016', '203.0.113.112', false, 'Outside VPN exit'),
      login('c1', '12-04', '23:19:55', 'E016', 'D016', '203.0.113.112', false, 'Outside VPN exit'),
      login('c2', '12-04', '23:21:10', 'E016', 'D016', '203.0.113.112', true, 'Outside VPN exit'),
      file('c3', '12-04', '23:32:41', 'E016', 'D016', '/archive/bids/bids_2022.zip', 'internal', 'copy', 42394),
      net('c4', '12-04', '23:40:05', 'E016', 'D016', '10.0.9.23', '198.51.100.140', 'dropcrate.example', 41.4),
      file('c5', '12-05', '23:33:18', 'E016', 'D016', '/archive/bids/bids_2023.zip', 'internal', 'copy', 46080),
      net('c6', '12-05', '23:41:30', 'E016', 'D016', '10.0.9.23', '198.51.100.140', 'dropcrate.example', 45.6),
      usb('c7', '12-06', '15:50:22', 'E016', 'D016', 'USB-DM-0102', 'insert', 0, 0, true),
      login('c8', '12-06', '09:01:12', 'E016', 'D016', '10.0.9.23', true, 'Bengaluru office'),
      mail('c9'),
      file('c10', '12-06', '23:31:02', 'E016', 'D016', '/archive/bids/bids_2024.zip', 'confidential', 'copy', 39219),
      net('c11', '12-06', '23:39:48', 'E016', 'D016', '10.0.9.23', '198.51.100.140', 'dropcrate.example', 38.5),
      print('c12', '12-07', '11:06:17', 'E016', 'network_map.pdf', 2, 'internal'),
      file('c13', '12-07', '23:34:29', 'E016', 'D016', '/archive/bids/bids_2025.zip', 'confidential', 'copy', 44237),
      net('c14', '12-07', '23:42:11', 'E016', 'D016', '10.0.9.23', '198.51.100.140', 'dropcrate.example', 43.3),
      file('c15', '12-08', '23:32:56', 'E016', 'D016', '/archive/bids/bids_2026_draft.zip', 'confidential', 'copy', 43008),
      net('c16', '12-08', '23:40:44', 'E016', 'D016', '10.0.9.23', '198.51.100.140', 'dropcrate.example', 42.2),
    ],
    evidence: {
      m1: 'Fake helpdesk email from a look-alike domain', c1: 'Fourth failed login in a row from an outside address', c2: 'Login succeeded from the same outside address',
      c6: 'Upload to dropcrate.example', c8: 'Account owner logged in from the office as usual',
      c12: 'Two-page print job during the day', c13: 'Confidential bid archive copied',
    },
    alerts: [
      mailAlert('m1'),
      ['rule_failed_then_remote_login', 'rule', 'high', 0.74, 'E016', ['c1a', 'c1b', 'c1c', 'c1', 'c2'], '4 failed logins, then a success from outside', 'The address 203.0.113.112 had never been used by any employee before this night.'],
      ['rule_repeated_unknown_domain', 'rule', 'medium', 0.64, 'E016', ['c4', 'c6', 'c11', 'c14', 'c16'], '5 nightly uploads to dropcrate.example', 'Device D016 sent data to a domain that no other device uses, at nearly the same time each night.'],
      ['autoencoder_sequence', 'autoencoder', 'medium', 0.69, 'E016', ['c10', 'c11', 'c13', 'c14'], 'Repeating pattern: copy, then upload', 'The copy and upload pair repeats with a steady gap that the model did not see in normal days.'],
      ['iforest_network_volume', 'isolation_forest', 'medium', 0.55, 'E016', ['c6', 'c14'], 'Late-night outbound volume on D016', 'Outbound traffic after 23:00 was higher than on any other night for this device.'],
    ],
  },
];

// Alerts that were not strong enough to become a case.
const LOOSE = [
  { event: print('z1', '12-04', '16:20:13', 'E020', 'all_hands_handout.pdf', 120, 'public'),
    alert: ['iforest_daily_profile', 'isolation_forest', 'low', 0.31, 'E020', ['z1'], 'Large print job by E020', '120 pages is high for this employee, but the document is public.'] },
  { event: login('z2', '12-11', '21:47:50', 'E018', 'D018', '203.0.113.201', true, 'Remote, Chennai'),
    alert: ['rule_new_location_login', 'rule', 'low', 0.28, 'E018', ['z2'], 'First login from Chennai', 'Employee E018 has not logged in from this city before. No file activity followed.'] },
];

// Every other email is a loose event. Flagged ones also raise an alert.
const used = new Set(CASES.flatMap((c) => c.events.map((e) => e.key)));
for (const m of MAILS.filter((x) => !used.has(x.key))) {
  LOOSE.push({ event: mail(m.key), alert: ['phishing', 'impersonation'].includes(m.verdict) ? mailAlert(m.key) : null });
}

// Event IDs: numbered in time order per log type, with gaps as if from a larger log.
const allEvents = [...CASES.flatMap((c) => c.events), ...LOOSE.map((l) => l.event)]
  .sort((a, b) => a.row.timestamp.localeCompare(b.row.timestamp));
const counters = { f: 1180, e: 640, u: 72, p: 210, l: 905, n: 3310 };
const byKey = new Map();
for (const event of allEvents.filter((e) => !e.about)) {
  counters[event.prefix] += 7 + (event.description.length % 23);
  event.id = `${event.prefix}-${String(counters[event.prefix]).padStart(5, '0')}`;
  byKey.set(event.key, event);
}

for (const event of allEvents.filter((e) => e.about)) event.id = `${byKey.get(event.about).id}-${event.key.split('-')[1]}`;

// CSV values are strings, so hash them as strings.
const canonicalJson = (row) =>
  JSON.stringify(Object.fromEntries(Object.keys(row).sort().map((k) => [k, String(row[k])])));

let evidenceCount = 0;
const alerts = [];
const addAlert = ([detector, detector_type, severity, score, employee_id, keys, title, explanation, extra]) => {
  const events = keys.map((k) => byKey.get(k));
  const alert = {
    alert_id: `A-${String(alerts.length + 1).padStart(4, '0')}`,
    detector, detector_type, severity, score, employee_id,
    event_ids: events.map((e) => e.id),
    first_seen: events[0].row.timestamp,
    last_seen: events.at(-1).row.timestamp,
    title, explanation, ...extra,
  };
  alerts.push(alert);
  return alert.alert_id;
};

const cases = CASES.map((c) => {
  c.events.sort((a, b) => a.row.timestamp.localeCompare(b.row.timestamp));
  let prev_hash = '0'.repeat(64);
  const evidence = Object.entries(c.evidence)
    .map(([key, summary]) => ({ key, summary, event: byKey.get(key) }))
    .sort((a, b) => a.event.row.timestamp.localeCompare(b.event.row.timestamp))
    .map(({ key, summary, event }) => {
    const sha256 = createHash('sha256')
      .update(prev_hash + canonicalJson({ event_id: event.id, ...event.row }), 'utf8').digest('hex');
    evidenceCount += 1;
    const item = { evidence_id: `EV-${String(evidenceCount).padStart(3, '0')}`, event_id: event.id, source: event.source, sha256, prev_hash, summary, key: c.key.includes(key) };
    prev_hash = sha256;
    return item;
  });
  return {
    case_id: c.case_id, title: c.title, chapter_title: c.chapter_title, case_type: c.case_type, narrative: c.narrative, severity: c.severity, status: 'open', summary: c.summary,
    first_seen: c.events[0].row.timestamp, last_seen: c.events.at(-1).row.timestamp,
    persons_of_interest: c.persons_of_interest.map((p) => ({ ...p, note: NOTE })),
    alert_ids: c.alerts.map(addAlert),
    timeline: c.events.map((e) => ({
      timestamp: e.row.timestamp, source: e.source, event_id: e.id,
      employee_id: e.row.employee_id ?? e.employee_id, description: e.description, ...(e.kind && { kind: e.kind }),
    })),
    evidence,
    campaign_ids: c.campaign_ids ?? [],
  };
});
LOOSE.forEach((l) => l.alert && addAlert(l.alert));

const count = (type) => ({ alerts: alerts.filter((a) => a.detector_type === type).length });
const evaluation = {
  cases_total: 3, cases_detected: 3, decoys_total: 2, decoys_flagged: 0, precision: 0.86, recall: 1.0,
  by_detector: { rule: count('rule'), isolation_forest: count('isolation_forest'), autoencoder: count('autoencoder'), email_shield: count('email_shield') },
};

// The story world, as GET /api/story returns it: no `stance` and no `secret`.
const person = (employee_id, bio, speaking_style, typical_day) => ({ employee_id, bio, speaking_style, typical_day });
const story = {
  company: 'Dunder Mifflin',
  rival: 'PaperPlex',
  operation: 'Operation Paper Cut',
  hook: 'On 10 December Dunder Mifflin lost the Scranton City Schools contract. PaperPlex undercut our confidential price by exactly one rupee per ream. Someone leaked the price plan.',
  lost_bid: { client: 'Scranton City Schools', date: '2026-12-10', our_price_per_ream: 285.0, their_price_per_ream: 284.0 },
  characters: [
    person('E007', 'Top seller three quarters running. Knows every client by first name.', 'Fast, friendly, jokes when nervous.', 'Calls all morning, long lunch, price sheets after four.'),
    person('E008', 'Runs the bid folders. Labels everything, including the stapler.', 'Precise and helpful.', 'Bid reviews from ten, shared folders tidy by five.'),
    person('E011', 'Finance analyst who builds the paper cost model. Feels overlooked.', 'Dry, short answers.', 'Spreadsheets, tea, more spreadsheets.'),
    person('E013', 'Closes the month-end books. Always borrowing a free desk.', 'Open, a little worried.', 'Invoices until lunch, month-end checks in the evening.'),
    person('E016', 'IT administrator. Keeps the servers up and the cables hidden.', 'Calm, technical, patient.', 'Tickets from nine, home by six.'),
    person('E018', 'Support engineer who travels between branches.', 'Cheerful, talks in tickets.', 'On the road, online from a new city each week.'),
    person('E020', 'Systems engineer and unofficial party planner.', 'Warm, easily sidetracked.', 'Patching, then printing posters.'),
    person('E001', 'Sales manager. Owns the mug that says so.', 'Loud, confident, off topic.', 'Meetings that could have been a nap.'),
  ],
};

// Email: the list, one inspection per email, and the campaigns.
const idOf = (key) => byKey.get(key).id;
const casesOf = (campaign_id) => cases.filter((c) => c.campaign_ids.includes(campaign_id)).map((c) => c.case_id);
const mailList = MAILS.map((m) => ({
  event_id: idOf(m.key), employee_id: m.employee_id, timestamp: at(m.day, m.time),
  from_address: m.from, display_name: m.name, to_address: m.to, subject: m.subject, body_snippet: m.body,
  risk: m.risk, verdict: m.verdict, clicked: Boolean(m.clicked), reported: Boolean(m.reported),
})).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
const inspections = Object.fromEntries(MAILS.map((m) => {
  const campaign = CAMPAIGNS.find((c) => c.mails.includes(m.key));
  const domain = m.from.split('@')[1];
  return [idOf(m.key), {
    event_id: idOf(m.key), risk: m.risk, verdict: m.verdict,
    headers: { from_address: m.from, display_name: m.name, reply_to: m.reply_to ?? m.from, spf: m.spf ?? 'pass', dkim: m.dkim ?? 'pass' },
    link_text: m.link?.[0] ?? '', link_url: m.link?.[1] ?? '',
    signals: m.signals.map(([name, weight, detail]) => ({ name, weight, detail })),
    domain_info: DOMAINS[domain] ?? null,
    campaign_id: campaign?.campaign_id ?? null,
    case_ids: campaign ? casesOf(campaign.campaign_id) : [],
  }];
}));
const campaigns = CAMPAIGNS.map(({ campaign_id, kind, mails, risk }) => {
  const list = mails.map((key) => MAILS.find((m) => m.key === key));
  const [first] = list;
  const sender_domain = first.from.split('@')[1];
  return {
    campaign_id, kind, sender: first.from, sender_domain, subject: first.subject, first_seen: at(first.day, first.time), risk,
    recipients: list.map((m) => ({ employee_id: m.employee_id, clicked: Boolean(m.clicked), reported: Boolean(m.reported), event_id: idOf(m.key) })),
    stats: { sent: list.length, clicked: list.filter((m) => m.clicked).length, reported: list.filter((m) => m.reported).length },
    linked_case_ids: casesOf(campaign_id), domain_info: DOMAINS[sender_domain], quarantined: false,
  };
});

mkdirSync(OUT, { recursive: true });
for (const [name, data] of Object.entries({ alerts, cases, eval: evaluation, story, mail: mailList, 'mail-inspect': inspections, campaigns })) {
  writeFileSync(new URL(`${name}.json`, OUT), `${JSON.stringify(data, null, 2)}\n`);
}
console.log(`Wrote ${alerts.length} alerts, ${cases.length} cases, ${mailList.length} emails and ${campaigns.length} campaigns.`);
