// Emails for the demo mailbox, with the scores the email shield would give them.
// Story: Chapter 2, "The Fake Helpdesk". Every address uses a .example domain.
const FAKE_IT = 'it-support@dundermifflin-helpdesk.example';
const FAKE_LINK = 'https://dundermifflin-helpdesk.example/verify?staff=1';
const own = (name) => `${name.toLowerCase().replace(' ', '.')}@dundermifflin.example`;
const note = (text) => [['known_sender', 0.02, text]];

export const DOMAINS = {
  'dundermifflin-helpdesk.example': { registered_date: '2026-12-01', note_public: 'Shares a name server with paperplex.example. This is a clue, not proof.' },
  'dundermifflin-corp.example': { registered_date: '2026-12-01', note_public: 'Registered on the same day as dundermifflin-helpdesk.example, and shares a name server with paperplex.example. This is a clue, not proof.' },
  'dundermifflin.example': { registered_date: '2001-03-24', note_public: 'The real company domain.' },
  'staplerco.example': { registered_date: '2011-06-02', note_public: 'A known vendor.' },
  'dropcrate.example': { registered_date: '2024-02-19', note_public: 'Public file sharing site. Not an approved vendor.' },
};

// key, employee, name, time, clicked, reported
const TARGETS = [
  ['m1', 'E016', 'Meera Joshi', '09:00:00', true, true],
  ['m2', 'E012', 'Kevin Malone', '09:00:02', true, false],
  ['m3', 'E003', 'Jim Halpert', '09:00:04', false, false],
  ['m4', 'E004', 'Priya Nair', '09:00:06', false, false],
  ['m5', 'E011', 'Vikram Deshpande', '09:00:08', false, false],
  ['m6', 'E013', 'Sneha Reddy', '09:00:10', false, false],
  ['m7', 'E018', 'Isha Kapoor', '09:00:12', false, false],
  ['m8', 'E020', 'Deepa Hegde', '09:00:14', false, false],
];

export const MAILS = [
  ...TARGETS.map(([key, employee_id, name, time, clicked, reported]) => ({
    key, employee_id, day: '12-04', time, clicked, reported,
    from: FAKE_IT, name: 'IT Support', reply_to: 'reset-desk@dundermifflin-helpdesk.example', to: own(name),
    subject: 'Your password expires today, verify now',
    body: 'Dear colleague, your password expires today at 10:00. Verify your account now or you will lose access to email and shared files.',
    link: ['https://dundermifflin.example/password', FAKE_LINK], spf: 'fail', dkim: 'fail',
    risk: 0.93, verdict: 'phishing',
    signals: [
      ['lookalike_domain', 0.35, 'dundermifflin-helpdesk.example looks like dundermifflin.example but is a different domain'],
      ['link_mismatch', 0.2, 'The link text shows dundermifflin.example but it goes to dundermifflin-helpdesk.example'],
      ['spf_fail', 0.12, 'The server that sent this email is not allowed to send for the domain'],
      ['urgent_language', 0.1, 'Words that push for speed: "expires today", "verify now"'],
      ['new_domain', 0.09, 'The sender domain was registered 3 days before this email'],
      ['dkim_fail', 0.07, 'The signature on the email is not valid'],
    ],
  })),
  {
    key: 'm9', employee_id: 'E010', day: '12-08', time: '16:42:00', reported: true,
    from: 'michael.scott@dundermifflin-corp.example', name: 'Michael Scott', reply_to: 'm.scott.office@dundermifflin-corp.example', to: own('Angela Martin'),
    subject: 'Need the Scranton bid file right now',
    body: 'Angela, I am in a meeting and cannot talk. Send me the final Scranton bid file in the next ten minutes. Do not tell anyone, it is a surprise.',
    spf: 'fail', dkim: 'none', risk: 0.88, verdict: 'impersonation',
    signals: [
      ['display_name_spoof', 0.34, 'The name says Michael Scott, but the address is not the one this manager uses'],
      ['lookalike_domain', 0.28, 'dundermifflin-corp.example looks like dundermifflin.example but is a different domain'],
      ['sensitive_request', 0.12, 'Asks for a confidential bid file'],
      ['urgent_language', 0.08, 'Words that push for speed and secrecy: "right now", "do not tell anyone"'],
      ['spf_fail', 0.06, 'The server that sent this email is not allowed to send for the domain'],
    ],
  },
  {
    key: 'c9', employee_id: 'E016', day: '12-06', time: '10:15:09',
    from: 'no-reply@dropcrate.example', name: 'DropCrate', to: own('Meera Joshi'),
    subject: 'Your DropCrate storage is 40% full', body: 'Hello meera.joshi, your DropCrate storage is 40% full. Upgrade for more space.',
    link: ['Upgrade my storage', 'https://dropcrate.example/upgrade'],
    risk: 0.44, verdict: 'suspicious',
    signals: [
      ['unknown_sender', 0.24, 'Nobody in the company has had an email from dropcrate.example before'],
      ['unapproved_service', 0.2, 'DropCrate is not an approved vendor'],
    ],
  },
  // Emails that look a little odd but are fine. The shield must leave them alone.
  {
    key: 'd1', employee_id: 'E016', day: '12-03', time: '15:30:00',
    from: 'it-support@dundermifflin.example', name: 'IT Support', to: own('Meera Joshi'),
    subject: 'Planned maintenance on Saturday', body: 'The file server will be offline on Saturday from 08:00 to 10:00. You do not need to do anything.',
    link: ['https://dundermifflin.example/status', 'https://dundermifflin.example/status'],
    risk: 0.04, verdict: 'safe', signals: note('The real IT address. SPF and DKIM pass'),
  },
  {
    key: 'd2', employee_id: 'E001', day: '12-04', time: '11:05:00',
    from: 'news@staplerco.example', name: 'StaplerCo News', to: own('Michael Scott'),
    subject: 'Limited time offer: 20% off red staplers', body: 'This week only. Order ten red staplers and get a tape dispenser for free.',
    link: ['See the offer', 'https://staplerco.example/offers/red'],
    risk: 0.16, verdict: 'safe', signals: [['urgent_language', 0.08, '"Limited time offer" is common in sales emails'], ...note('A known vendor. SPF and DKIM pass')],
  },
  {
    key: 'd3', employee_id: 'E010', day: '12-04', time: '14:20:00',
    from: 'michael.scott@dundermifflin.example', name: 'Mikey Scott, World\'s Best Boss', to: own('Angela Martin'),
    subject: 'Fwd: Chair order for the conference room', body: 'Angela, please read below. I want the one that spins. Thanks, M.',
    risk: 0.09, verdict: 'safe', signals: [['display_name_changed', 0.05, 'The display name is a nickname, but the address is the correct one'], ...note('The real address of Michael Scott')],
  },
  // Ordinary mail
  {
    key: 'o1', employee_id: 'E010', day: '12-07', time: '10:02:00', from: own('Kevin Malone'), name: 'Kevin Malone', to: own('Angela Martin'),
    subject: 'Month end numbers', body: 'The totals match now. I found the missing invoice under my lunch.', risk: 0.02, verdict: 'safe', signals: note('A colleague you often write with'),
  },
  {
    key: 'o2', employee_id: 'E003', day: '12-07', time: '09:26:00', from: own('Dwight Schrute'), name: 'Dwight Schrute', to: own('Jim Halpert'),
    subject: 'Someone moved my desk again', body: 'It is four centimetres to the left. I measured. This is your final warning.', risk: 0.03, verdict: 'safe', signals: note('A colleague you often write with'),
  },
  {
    key: 'o3', employee_id: 'E016', day: '12-04', time: '10:12:00', from: own('Sanjay Pillai'), name: 'Sanjay Pillai', to: own('Meera Joshi'),
    subject: 'Thank you for the report', body: 'Good catch on that email. Let us reset the password after lunch, just in case.', risk: 0.02, verdict: 'safe', signals: note('A colleague you often write with'),
  },
  {
    key: 'o4', employee_id: 'E011', day: '12-02', time: '12:40:00', from: own('Toby Flenderson'), name: 'Toby Flenderson', to: own('Vikram Deshpande'),
    subject: 'Leave balance for December', body: 'You have six days left this year. Please use them before the 31st.', risk: 0.02, verdict: 'safe', signals: note('A colleague you often write with'),
  },
];

export const CAMPAIGNS = [
  { campaign_id: 'CAMP-001', kind: 'phishing_campaign', mails: TARGETS.map(([key]) => key), risk: 0.96 },
  { campaign_id: 'CAMP-002', kind: 'impersonation', mails: ['m9'], risk: 0.91 },
];
