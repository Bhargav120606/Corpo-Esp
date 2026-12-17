// Scripted answers, confessional thoughts, and coworker chatter for demo mode and fallback.
// Each character has topics; the first topic whose words match the question gives the answer.
const TOPICS = [
  ['rival', /paper ?plex|rival|competitor|undercut|bid|contract|price/i],
  ['usb', /usb|drive|stick|plug/i],
  ['print', /print|pages|copier|toner/i],
  ['login', /log ?in|login|password|account|address|vpn|remote|desk/i],
  ['email', /e-?mail|sent|send|photos|attach|message|helpdesk|phish/i],
  ['files', /file|download|copy|copied|folder|client|archive|upload|dropcrate|delete/i],
  ['leaving', /resign|notice|quit|leav|hr\b/i],
  ['night', /night|where|when|2 ?am|late|evening|home|time|\d{1,2}[:.]\d{2}/i],
];

export const OFFICE_COWORKERS = [
  { employee_id: 'E001', name: 'Michael', role: 'Sales Manager', department: 'Sales' },
  { employee_id: 'E002', name: 'Dwight', role: 'Sales Representative', department: 'Sales' },
  { employee_id: 'E003', name: 'Jim', role: 'Sales Representative', department: 'Sales' },
  { employee_id: 'E009', name: 'Oscar', role: 'Senior Accountant', department: 'Finance' },
  { employee_id: 'E010', name: 'Angela', role: 'Finance Manager', department: 'Finance' },
  { employee_id: 'E012', name: 'Kevin', role: 'Accountant', department: 'Finance' },
  { employee_id: 'E021', name: 'Toby', role: 'HR Manager', department: 'HR' },
];

export const CHARACTER_QUIRKS = {
  E001: {
    bio: 'Regional manager who owns a "World\'s Best Boss" mug and treats every crisis like an improv warm-up.',
    openingThought: 'If I solve this mystery before lunch, maybe corporate will let me expense a fog machine.',
  },
  E002: {
    bio: 'Assistant (to the) Regional Manager. Keeps a laminated emergency protocol binder under his desk.',
    openingThought: 'I have already dusted the copier for prints. Nobody asked me to, which makes me a hero.',
  },
  E003: {
    bio: 'Sits across from Dwight, stares straight into invisible cameras whenever someone says "cybersecurity".',
    openingThought: 'Dwight put yellow crime tape around the water cooler at 8 AM. It has been a long Tuesday.',
  },
  E009: {
    bio: 'Senior accountant who corrects everyone\'s spreadsheets and grammar in the same breath.',
    openingThought: 'Actually, if you check the timestamps in UTC instead of guessing, half the rumors fall apart.',
  },
  E010: {
    bio: 'Head of the party planning committee and finance. Disapproves of open-toe shoes and loose USB drives.',
    openingThought: 'Proper office decorum would prevent 90 percent of these incidents. Also, keep your voice down.',
  },
  E012: {
    bio: 'Accountant who keeps emergency M&Ms in his drawer and simplifies every spreadsheet into snacks.',
    openingThought: 'Wait, are we getting extra break time while you check the computers? Please say yes.',
  },
  E021: {
    bio: 'HR manager in the annex. Quietly files incident forms while everyone blames him for the mood.',
    openingThought: 'Please tell me nobody clicked another fake prize link. My binder cannot hold more forms.',
  },
  E007: {
    bio: 'Top seller three quarters running. Knows every client by first name and talks fast under pressure.',
    openingThought: 'Keep it breezy. Nobody checks metadata on a Tuesday, right?',
  },
  E008: {
    bio: 'Runs the bid folders and labels everything, including the office stapler.',
    openingThought: 'I logged every shared folder in my notebook. Good thing I keep receipts.',
  },
  E011: {
    bio: 'Finance analyst who built the paper cost model and feels overlooked after nine years.',
    openingThought: 'Nine years here and they still misspell my name on the birthday cake.',
  },
  E013: {
    bio: 'Closes the month-end books and borrows free desks when her laptop updates.',
    openingThought: 'I just wanted to finish the month-end sheet and go home. Why is my login on that desk?',
  },
  E016: {
    bio: 'IT administrator who keeps the servers running and spotted the spoofed helpdesk domain.',
    openingThought: 'I reported that phishing mail as soon as the domain felt off. Check the headers.',
  },
  E018: {
    bio: 'Travelling support engineer who logs in from a different branch every week.',
    openingThought: 'Every hotel Wi-Fi makes my login look like a spy movie.',
  },
  E020: {
    bio: 'Systems engineer and unofficial poster designer for branch parties.',
    openingThought: 'I was printing party flyers, not secrets. Honest.',
  },
};

export function getCharacterProfile(employeeId, storyCharacters = []) {
  const fromStory = storyCharacters.find((x) => x.employee_id === employeeId);
  const quirk = CHARACTER_QUIRKS[employeeId];
  const coworker = OFFICE_COWORKERS.find((x) => x.employee_id === employeeId);
  return {
    name: coworker?.name ?? employeeId,
    role: coworker?.role ?? '',
    department: coworker?.department ?? '',
    bio: quirk?.bio ?? fromStory?.bio ?? '',
    speakingStyle: fromStory?.speaking_style ?? '',
    openingThought: quirk?.openingThought ?? 'Just trying to get through the shift without another IT ticket.',
  };
}

// Each entry: [mood, answer, answer_check, thought]
const SUSPECTS = {
  E001: {
    rival: ['angry', 'PaperPlex? They are the Shelbyville of paper! Wait, no, Scranton is better. Did someone leak our bid? Because I explicitly told everyone "Do not leak" in my Monday rap.', 'Defensive', 'Should I call a mandatory conference room meeting right now? Yes.'],
    email: ['nervous', 'If an email says "Free Pretzel Day VIP", of course I clicked it. You cannot expect a manager to turn down pretzels.', 'Nervous partial', 'Hope IT does not check my spam folder from yesterday.'],
    files: ['calm', 'I do not touch spreadsheets. That is why we have Oscar, Angela, and the big guy who drops chili.', 'Consistent', 'Honestly I do not even know where the Q1 folder lives.'],
    usb: ['calm', 'My only USB stick holds my screenplay, "Threat Level Midnight: Paper Cut". Do not lose it.', 'Consistent', 'Maybe I should cast the investigator as a rogue agent.'],
    night: ['calm', 'At 2 AM? Sleeping in my bed, dreaming about closing a million-ream deal.', 'Consistent', 'Plus Ryan does not text me back after 10 PM anymore.'],
    other: ['cooperative', 'I am an open book, detective. Just remember: people say I am the best boss, and also sometimes a detective myself.', 'Consistent', 'I wonder if they have a spare badge I can wear.'],
  },
  E002: {
    rival: ['angry', 'PaperPlex spies operate with zero honor. I proposed installing biometric locks on the paper shredder months ago. Denied by Toby.', 'Defensive', 'I keep a backup price ledger in code inside a hollowed beet.', ],
    usb: ['cooperative', 'Any unregistered USB drive is a treasonous weapon. Mine is encrypted and kept on a lanyard around my neck.', 'Consistent', 'I also carry a decoy drive filled with turnip recipes.'],
    login: ['cooperative', 'I sign in at 07:58 sharp, log off at 17:02, and monitor the parking lot until 17:15.', 'Consistent', 'The security log will confirm my unmatched punctuality.'],
    email: ['calm', 'I inspect every sender domain down to the hyphen. Only amateurs fall for fake helpdesk domains.', 'Consistent', 'I sent Jim three fake phishing tests last month. He ignored all of them.'],
    files: ['nervous', 'Wait, did someone access my beet farm yield projections? Oh, only the sales bid. Still serious.', 'Consistent', 'Nobody better touch my desk drawers while I am at the door.'],
    night: ['calm', 'At night I am patrolling my property perimeter. I have an alibi signed by Mose.', 'Consistent', 'Mose does not own a phone, so you will have to visit the farm.'],
    other: ['cooperative', 'Ask away, investigator. I have already ranked everyone in the office by suspicion level.', 'Consistent', 'Toby is number one. Obviously.'],
  },
  E003: {
    rival: ['calm', 'PaperPlex undercut us by one rupee? That feels way too exact to be a lucky guess.', 'Consistent', 'Someone definitely saw the final sheet before the bid closed.'],
    usb: ['calm', 'I barely use a mouse, let alone an unregistered USB drive. Try checking who printed half a forest.', 'Consistent', 'Wait, did Dwight actually tape a lanyard to his neck today?'],
    email: ['cooperative', 'Got the same helpdesk email everyone else did, saw the weird hyphen in the domain, and closed it.', 'Consistent', 'Honestly I just assumed it was another Dwight prank at first.'],
    print: ['calm', 'Last thing I printed was a fake memo telling Dwight his stapler moved to Costa Rica.', 'Consistent', 'Worth every page of toner.'],
    night: ['calm', 'Home watching basketball. Check my badge swipe, I was out the door by 17:05.', 'Consistent', 'Pam already asked why I was smiling at the lobby camera.'],
    other: ['cooperative', 'Look, I am happy to help, as long as this does not turn into a three-hour Michael conference room seminar.', 'Consistent', 'Please do not give Michael a megaphone.'],
  },
  E009: {
    rival: ['calm', 'A one-rupee undercut on a city contract is statistically impossible without seeing our cost model.', 'Consistent', 'Follow the spreadsheet exports and the outbound mail sizes.'],
    files: ['cooperative', 'I reviewed the final margin numbers during regular hours. Any 2 AM export from sales was not Finance.', 'Consistent', 'Why does everyone keep naming secret archives "photos.zip"?'],
    email: ['cooperative', 'Check the SPF and domain registration date. Fake domains registered two days prior are textbook.', 'Consistent', 'IT should quarantine the whole campaign immediately.'],
    print: ['calm', 'I keep my models digital. Someone else printed dozens of supplier cost pages right before resigning.', 'Consistent', 'Check the print spooler around closing time.'],
    other: ['cooperative', 'If you want clean facts without office drama, ask about the timestamps and file sizes.', 'Consistent', 'At least someone here finally reads the audit logs.'],
  },
  E010: {
    rival: ['angry', 'Someone in this office has no morals, and I will not name names, though Sales is remarkably careless.', 'Defensive', 'Save the cats first, audit the spreadsheets second.'],
    files: ['calm', 'My ledger reconciles to the paisa. Whoever exported client sheets at night did not get permission from me.', 'Consistent', 'I lock my workstation every time I stand up. Even for two seconds.'],
    usb: ['angry', 'An unregistered drive? Unacceptable. People leave snacks and drives lying around like animals.', 'Defensive', 'I keep antiseptic wipes next to the USB ports for a reason.'],
    print: ['calm', 'Finance prints only approved vouchers. Check who sent 38 pages to the floor printer.', 'Consistent', 'I count the reams every Friday.'],
    other: ['calm', 'Make it quick. I have three reconciliations and a committee banner to iron.', 'Consistent', 'Why is this door conversation taking longer than two minutes?'],
  },
  E012: {
    rival: ['nervous', 'PaperPlex? Oh, wait, are they the ones with the cheaper paper? I thought we liked our paper.', 'Evasive', 'Just do not ask about the mistake with the Keleven formula.'],
    files: ['nervous', 'I only open the snack budget sheet and sometimes the fantasy football folder. Is that bad?', 'Nervous partial', 'Nobody saw me download the sandwich menu PDF, right?'],
    email: ['calm', 'I got an email saying I won a free toaster, so I asked Oscar if it was real. He sighed very loudly.', 'Consistent', 'Oscar sighs a lot.'],
    night: ['calm', 'At 2 AM I am eating cold pizza in my recliner. Definitely not doing computer math.', 'Consistent', 'Wait, what time is lunch today?'],
    other: ['cooperative', 'Hi! Did you bring donuts to the door, or just questions?', 'Consistent', 'I really hope there are donuts in the break room.'],
  },
  E021: {
    rival: ['calm', 'I have the HR compliance binder ready if someone really shared our bid numbers outside.', 'Consistent', 'Michael already blamed me twice before noon.'],
    leaving: ['cooperative', 'Yes, I process resignation notices. Check who submitted one right after printing supplier sheets.', 'Consistent', 'I tried to do an exit interview, but they walked straight out.'],
    email: ['calm', 'We sent an awareness reminder last month. Only two people read past the first sentence.', 'Consistent', 'One of them was Oscar correcting a comma.'],
    other: ['cooperative', 'I am just glad someone is looking at actual evidence instead of yelling in the bullpen.', 'Consistent', 'Honestly, the hallway by the door is the quietest spot in this building.'],
  },
  E007: {
    rival: ['angry', 'PaperPlex? Half of sales has a contact there. That is called networking, detective.', 'Defensive', 'Careful, do not sound rattled about the PaperPlex contact.'],
    usb: ['calm', 'That is a company drive. Check the sticker. I even labelled it.', 'Consistent', 'At least I put a label on something this week.'],
    print: ['nervous', 'I print my contacts. I am old school. Is paper a crime at a paper company?', 'Nervous partial', 'Okay, maybe printing the full client sheet looked a bit sketchy.'],
    login: ['nervous', 'I got the password wrong once. It was late. My thumbs are not at their best at 2 AM.', 'Nervous partial', 'Stop talking about 2 AM. Pivot to bad lighting or tired thumbs.'],
    email: ['nervous', 'Photos.zip? Ha. Team lunch photos. Big ones. Very... high resolution.', 'Evasive', 'Please tell me nobody opens photos.zip and checks the file headers.'],
    files: ['nervous', 'I had a pitch coming up. I like to read my client list at night. Some people read novels.', 'Evasive', 'Six confidential files in thirty minutes was definitely too fast.'],
    leaving: ['calm', 'Everyone thinks about leaving. Have you tasted the coffee here?', 'Evasive', 'Change the subject to the break-room coffee. Works every time.'],
    night: ['nervous', 'At 2 AM? At home. Asleep. Well, mostly asleep. I may have checked one or two things.', 'Nervous partial', 'Why did I say mostly asleep? Just stop talking.'],
    other: ['calm', 'Ask me anything. I have a client call in ten minutes, but ask away.', 'Evasive', 'Keep checking my watch so they wrap this up fast.'],
  },
  E008: {
    rival: ['calm', 'I only know them from the bid list. Their prices were always higher than ours. Until this time.', 'Consistent', 'Look at who asked me for folder access the day before.'],
    files: ['cooperative', 'Yes, I shared the client folder with Karthik on the 2nd. It was for the bid. The request is in my mail.', 'Consistent', 'Everything I shared was logged before 5 PM.'],
    email: ['cooperative', 'One message, at 11:26, to say the folder was open. You can read it.', 'Consistent', 'My inbox is cleaner than the supply closet.'],
    night: ['calm', 'I was at home. My last file that day was before lunch, I believe.', 'Consistent', 'I never work past six without filing an overtime note.'],
    other: ['cooperative', 'I keep notes on every shared folder. Tell me what you need.', 'Consistent', 'Happy to walk through the bid folder timestamps.'],
  },
  E011: {
    rival: ['calm', 'No. Next question.', 'Evasive', 'Keep answers under five words.'],
    usb: ['nervous', 'I was saving my own templates. Years of work. I did not know the drive had to be registered.', 'Nervous partial', 'I built those formulas myself. Why should the company keep all of them?'],
    print: ['nervous', 'Supplier costs. I wanted to check the numbers on paper. All 38 pages, yes.', 'Nervous partial', 'Do not mention the 38 pages again unless they bring up the copier log.'],
    login: ['calm', 'D011 is my machine. Sneha borrows it at month end. Ask about that too.', 'Consistent', 'Check the exact hour Sneha used my desk versus when the USB was plugged in.'],
    files: ['nervous', 'I built that price model. Opening my own work is not suspicious.', 'Defensive', 'Still stings that nobody credited my margin model last quarter.'],
    leaving: ['angry', 'I resigned. People do. Nine years and no one learned how to spell my name.', 'Defensive', 'Nine years and not even a proper goodbye card.'],
    night: ['calm', 'I stayed until about twenty to eight. Then I sent a letter and went home.', 'Consistent', 'Once the resignation email went out, I was done.'],
    other: ['calm', 'Be specific, please.', 'Evasive', 'Let them ask the exact question before volunteering anything.'],
  },
  E013: {
    usb: ['nervous', 'I never saw a USB drive. If it was plugged in, it was after I left the desk.', 'Nervous partial', 'Wait, could Vikram have plugged that in right after I logged off?'],
    login: ['cooperative', 'I logged in there at about six to close one sheet. My own laptop was updating.', 'Consistent', 'Windows updates always pick month-end evening.'],
    files: ['cooperative', 'Only the month-end report. It is an internal file. I can show you.', 'Consistent', 'I hope my timestamps match my story.'],
    night: ['cooperative', 'I was done in half an hour. Vikram needed the desk back.', 'Consistent', 'I packed up by 6:30 and caught the early train.'],
    other: ['cooperative', 'I want to help. Am I in trouble?', 'Nervous partial', 'Deep breath. Just tell the exact truth about borrowing D011.'],
  },
  E016: {
    rival: ['angry', 'I run servers. I do not sell paper, and I do not sell secrets.', 'Defensive', 'Check the outbound firewall rules, not my job title.'],
    login: ['cooperative', 'That address is not mine. I sign in from my desk at nine. Please look at the four failed tries before it.', 'Consistent', 'Someone brute-forced or phished my token from outside the VPN.'],
    email: ['nervous', 'The helpdesk email? I clicked it. It looked like ours. Then the address felt wrong, so I reported it.', 'Nervous partial', 'I wish I had spotted the look-alike hyphen two seconds earlier.'],
    usb: ['calm', 'A registered drive, for a printer update. The ticket is in the system.', 'Consistent', 'Ticket IT-409 has the asset tag right there.'],
    print: ['calm', 'Two pages, the network map. I was fixing a switch.', 'Consistent', 'Rack B was dropping packets all afternoon.'],
    files: ['angry', 'I did not copy the bid archives. I have no reason to open them.', 'Defensive', 'My session was stolen right after that phishing click.'],
    night: ['calm', 'Home by six, asleep by eleven. I was not at a keyboard at 23:40.', 'Consistent', 'Look at the source IP on the 23:40 login.'],
    other: ['cooperative', 'Check where the logins came from. The logs will tell you more than I can.', 'Consistent', 'Please check Mail and Campaigns in ShieldOS so you see the fake helpdesk domain.'],
  },
};

const QUIET = ['calm', 'I do not have much to say about that.', 'Evasive', 'Better to keep quiet until they ask something specific.'];

export function inferAnswerCheck(mood, answer = '') {
  if (mood === 'cooperative') return 'Consistent';
  if (mood === 'nervous') return /maybe|mostly|ha|well/i.test(answer) ? 'Evasive' : 'Nervous partial';
  if (mood === 'angry') return 'Defensive';
  return /no\.|specific|not much/i.test(answer) ? 'Evasive' : 'Consistent';
}

export function defaultThought(employeeId, mood = 'calm') {
  if (mood === 'nervous') return 'Keep calm. Do not over-explain the timestamps.';
  if (mood === 'angry') return 'Why are they grilling me when the logs are right there?';
  if (mood === 'cooperative') return 'Hope my details line up with the server logs.';
  return CHARACTER_QUIRKS[employeeId]?.openingThought ?? 'Just another normal day at Dunder Mifflin.';
}

export function scriptedAnswer(employeeId, question) {
  const lines = SUSPECTS[employeeId] ?? {};
  const topic = TOPICS.find(([name, words]) => lines[name] && words.test(question))?.[0] ?? 'other';
  const [mood, answer, answer_check, thought] = lines[topic] ?? QUIET;
  return {
    answer,
    mood,
    source: 'scripted',
    answer_check: answer_check ?? inferAnswerCheck(mood, answer),
    thought: thought ?? defaultThought(employeeId, mood),
  };
}

export function demoOfficeThoughts(caseId = 'CASE-001') {
  const byCase = {
    'CASE-001': [
      { employee_id: 'E001', name: 'Michael', role: 'Sales Manager', thought: 'If Karthik really sent lunch photos at 2:52 AM, why was I not invited to lunch?', tag: 'Break Room' },
      { employee_id: 'E002', name: 'Dwight', role: 'Sales Rep', thought: '18.4 MB of "photos.zip" is clearly a compressed client dossier. I measured the byte count myself.', tag: 'Desk Patrol' },
      { employee_id: 'E003', name: 'Jim', role: 'Sales Rep', thought: 'Neha labeled her shared folder better than most banks, and Karthik still emailed PaperPlex at 9:20.', tag: 'Bullpen' },
      { employee_id: 'E009', name: 'Oscar', role: 'Senior Accountant', thought: 'Compare the 02:41 download burst with the 02:52 outbound mail. Eleven minutes apart.', tag: 'Finance' },
      { employee_id: 'E010', name: 'Angela', role: 'Finance Manager', thought: 'Deleting two local files after sending them is guilty behavior, plain and simple.', tag: 'Finance' },
    ],
    'CASE-002': [
      { employee_id: 'E002', name: 'Dwight', role: 'Sales Rep', thought: 'An unregistered USB stick on D011? This violates three sections of my security binder.', tag: 'Copier Watch' },
      { employee_id: 'E021', name: 'Toby', role: 'HR Manager', thought: 'Vikram handed in a resignation notice right after printing 38 supplier cost pages.', tag: 'HR Annex' },
      { employee_id: 'E009', name: 'Oscar', role: 'Senior Accountant', thought: 'Check the exact clock gap between Sneha logging off D011 and the USB copy starting.', tag: 'Finance' },
      { employee_id: 'E012', name: 'Kevin', role: 'Accountant', thought: '38 pages is a lot of paper. Wait, did anyone check if the printer is out of yellow toner?', tag: 'Copier' },
    ],
    'CASE-003': [
      { employee_id: 'E003', name: 'Jim', role: 'Sales Rep', thought: 'Everyone got that fake IT helpdesk email. Meera clicked it, caught herself, and actually reported it.', tag: 'Bullpen' },
      { employee_id: 'E001', name: 'Michael', role: 'Sales Manager', thought: 'Wait, was that IT password reset email fake? Asking for a friend who definitely did not click.', tag: 'Conference Room' },
      { employee_id: 'E009', name: 'Oscar', role: 'Senior Accountant', thought: 'Look at the source IP after the phishing click. Meera was home asleep; an intruder used her account.', tag: 'Finance' },
      { employee_id: 'E010', name: 'Angela', role: 'Finance Manager', thought: 'The fake helpdesk sender still has not been quarantined in ShieldOS Mail & Campaigns.', tag: 'Finance' },
    ],
  };
  return byCase[caseId] ?? [
    { employee_id: 'E001', name: 'Michael', role: 'Sales Manager', thought: 'I declare an official investigation! Also, has anyone seen my mug?', tag: 'Office' },
    { employee_id: 'E002', name: 'Dwight', role: 'Sales Rep', thought: 'Trust no one, especially anyone carrying an unlabelled flash drive.', tag: 'Bullpen' },
    { employee_id: 'E003', name: 'Jim', role: 'Sales Rep', thought: 'Check the HTML computer on the desk if you want the clean timeline.', tag: 'Desk' },
    { employee_id: 'E009', name: 'Oscar', role: 'Senior Accountant', thought: 'Verify the SHA-256 chain before making your final call.', tag: 'Finance' },
  ];
}
