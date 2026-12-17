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
  { employee_id: 'E002', name: 'Dwight Schrute', role: 'Sales Representative', department: 'Sales', device_id: 'D002', status: 'active' },
  { employee_id: 'E003', name: 'Jim Halpert', role: 'Sales Representative', department: 'Sales', device_id: 'D003', status: 'active' },
  { employee_id: 'E007', name: 'Ryan Howard', role: 'Sales Representative', department: 'Sales', device_id: 'D007', status: 'resigned' },
  { employee_id: 'E016', name: 'Pam Beesly', role: 'IT Administrator', department: 'IT', device_id: 'D016', status: 'active' },
];

// Every employee, as in data/generated/employees.csv. The ID card and the cast read from here.
export const EMPLOYEE_DIRECTORY = {
  E001: { name: 'Michael Scott', role: 'Sales Manager', department: 'Sales', device_id: 'D001', personal_email: 'michael.scott91@mailbox.example', status: 'active' },
  E002: { name: 'Dwight Schrute', role: 'Sales Representative', department: 'Sales', device_id: 'D002', personal_email: 'dwight.schrute27@mailbox.example', status: 'active' },
  E003: { name: 'Jim Halpert', role: 'Sales Representative', department: 'Sales', device_id: 'D003', personal_email: 'jim.halpert21@mailbox.example', status: 'active' },
  E004: { name: 'Phyllis Vance', role: 'Sales Representative', department: 'Sales', device_id: 'D004', personal_email: 'phyllis.vance39@mailbox.example', status: 'active' },
  E005: { name: 'Stanley Hudson', role: 'Sales Representative', department: 'Sales', device_id: 'D005', personal_email: 'stanley.hudson93@mailbox.example', status: 'active' },
  E006: { name: 'Andy Bernard', role: 'Sales Representative', department: 'Sales', device_id: 'D006', personal_email: 'andy.bernard45@mailbox.example', status: 'active' },
  E007: { name: 'Ryan Howard', role: 'Sales Representative', department: 'Sales', device_id: 'D007', personal_email: 'ryan.howard99@mailbox.example', status: 'resigned', resignation_date: '2026-12-06' },
  E008: { name: 'Karen Filippelli', role: 'Sales Representative', department: 'Sales', device_id: 'D008', personal_email: 'karen.filippelli53@mailbox.example', status: 'active' },
  E009: { name: 'Oscar Martinez', role: 'Senior Accountant', department: 'Finance', device_id: 'D009', personal_email: 'oscar.martinez54@mailbox.example', status: 'active' },
  E010: { name: 'Angela Martin', role: 'Finance Manager', department: 'Finance', device_id: 'D010', personal_email: 'angela.martin78@mailbox.example', status: 'active' },
  E011: { name: 'Creed Bratton', role: 'Finance Analyst', department: 'Finance', device_id: 'D011', personal_email: 'creed.bratton47@mailbox.example', status: 'active' },
  E012: { name: 'Kevin Malone', role: 'Accountant', department: 'Finance', device_id: 'D012', personal_email: 'kevin.malone83@mailbox.example', status: 'active' },
  E013: { name: 'Erin Hannon', role: 'Finance Analyst', department: 'Finance', device_id: 'D013', personal_email: 'erin.hannon47@mailbox.example', status: 'active' },
  E014: { name: 'Gabe Lewis', role: 'Accountant', department: 'Finance', device_id: 'D014', personal_email: 'gabe.lewis58@mailbox.example', status: 'active' },
  E015: { name: 'Nick Figuero', role: 'IT Administrator', department: 'IT', device_id: 'D015', personal_email: 'nick.figuero57@mailbox.example', status: 'active' },
  E016: { name: 'Pam Beesly', role: 'IT Administrator', department: 'IT', device_id: 'D016', personal_email: 'pam.beesly97@mailbox.example', status: 'active' },
  E017: { name: 'Kelly Kapoor', role: 'Systems Engineer', department: 'IT', device_id: 'D017', personal_email: 'kelly.kapoor41@mailbox.example', status: 'active' },
  E018: { name: 'Clark Green', role: 'Support Engineer', department: 'IT', device_id: 'D018', personal_email: 'clark.green91@mailbox.example', status: 'active' },
  E019: { name: 'Pete Miller', role: 'Support Engineer', department: 'IT', device_id: 'D019', personal_email: 'pete.miller17@mailbox.example', status: 'active' },
  E020: { name: 'Nellie Bertram', role: 'Systems Engineer', department: 'IT', device_id: 'D020', personal_email: 'nellie.bertram44@mailbox.example', status: 'active' },
  E021: { name: 'Toby Flenderson', role: 'HR Manager', department: 'HR', device_id: 'D021', personal_email: 'toby.flenderson50@mailbox.example', status: 'active' },
  E022: { name: 'Holly Flax', role: 'HR Executive', department: 'HR', device_id: 'D022', personal_email: 'holly.flax92@mailbox.example', status: 'active' },
  E023: { name: 'Robert California', role: 'Recruiter', department: 'HR', device_id: 'D023', personal_email: 'robert.california81@mailbox.example', status: 'active' },
  E024: { name: 'Meredith Palmer', role: 'HR Executive', department: 'HR', device_id: 'D024', personal_email: 'meredith.palmer84@mailbox.example', status: 'active' },
  E025: { name: 'Darryl Philbin', role: 'Operations Manager', department: 'Operations', device_id: 'D025', personal_email: 'darryl.philbin75@mailbox.example', status: 'active' },
  E026: { name: 'Nate Nickerson', role: 'Operations Executive', department: 'Operations', device_id: 'D026', personal_email: 'nate.nickerson29@mailbox.example', status: 'active' },
  E027: { name: 'Hank Tate', role: 'Logistics Coordinator', department: 'Operations', device_id: 'D027', personal_email: 'hank.tate18@mailbox.example', status: 'active' },
  E028: { name: 'Roy Anderson', role: 'Warehouse Lead', department: 'Operations', device_id: 'D028', personal_email: 'roy.anderson42@mailbox.example', status: 'active' },
  E029: { name: 'Val Johnson', role: 'Operations Executive', department: 'Operations', device_id: 'D029', personal_email: 'val.johnson24@mailbox.example', status: 'active' },
  E030: { name: 'Mose Schrute', role: 'Logistics Coordinator', department: 'Operations', device_id: 'D030', personal_email: 'mose.schrute92@mailbox.example', status: 'active' },
};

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
  const meta = EMPLOYEE_DIRECTORY[employeeId];
  return {
    name: meta?.name ?? employeeId,
    role: meta?.role ?? '',
    department: meta?.department ?? '',
    bio: quirk?.bio ?? fromStory?.bio ?? '',
    openingThought: quirk?.openingThought ?? 'Just trying to get through the shift without another IT ticket.',
  };
}

/** The work address, as it appears in the mail logs: first.last@dundermifflin.example */
export function workEmail(name) {
  const parts = name.toLowerCase().trim().split(/\s+/);
  return `${parts.length >= 2 ? `${parts[0]}.${parts[parts.length - 1]}` : parts[0]}@dundermifflin.example`;
}

/** The facts on an employee ID card, all taken from the employee records. */
export function getEmployeeBadge(employeeId, person = {}) {
  const meta = EMPLOYEE_DIRECTORY[employeeId] ?? {};
  const name = meta.name || person.name || employeeId;
  return {
    employee_id: employeeId,
    name,
    role: meta.role || '',
    department: meta.department || '',
    device_id: meta.device_id || '',
    email: workEmail(name),
    personal_email: meta.personal_email || '',
    resigned: meta.status === 'resigned',
    resignation_date: meta.resignation_date || '',
  };
}

// What each person says as they walk in to the manager. Written for this game in each character's manner.
const GREETINGS = {
  E002: ['cooperative', 'You summoned me, boss? Excellent. I have already prepared a list of suspects. I am not on it.'],
  E003: ['calm', 'Hey, boss. You wanted to see me? Is this about the thing Dwight taped to the water cooler?'],
  E004: ['calm', 'Oh, hello, Michael. Is everything alright? I brought my knitting in case this takes a while.'],
  E005: ['angry', 'What is it, Michael? I have a crossword with four clues left and a pretzel waiting.'],
  E006: ['cooperative', 'Big Tuna, no wait, wrong guy. Boss! What can I do for you? I am all ears, all heart.'],
  E007: ['nervous', 'What happened, boss? You want to talk to me? I am kind of in the middle of something big.'],
  E008: ['calm', 'You wanted to see me, Michael? I have the bid folder notes here if this is about that.'],
  E009: ['calm', 'You called, Michael? If this is about the numbers, I already checked them twice. You are welcome.'],
  E010: ['angry', 'Make this quick, Michael. I have a committee meeting and you are standing on my carpet square.'],
  E011: ['calm', 'Boss. Good to see you. Do not tell anyone I was in the annex. Or that I was not.'],
  E012: ['cooperative', 'Hi, Michael! Am I in trouble? Is there food at this meeting? There should be food.'],
  E013: ['cooperative', 'Oh! Hi, Michael! You wanted me? I hope I did not do the thing again. Which thing is it?'],
  E014: ['nervous', 'Michael. You wanted a word? I am happy to help, within reason and within policy.'],
  E015: ['calm', 'You needed IT, boss? Have you tried turning the investigation off and on again?'],
  E016: ['nervous', 'Hey, Michael. You wanted to see me? Is this about the helpdesk email? Because I reported it.'],
  E017: ['cooperative', 'Oh my God, Michael, is this a secret meeting? I love secret meetings. Who is it about?'],
  E018: ['calm', 'Boss, hi. I just got back from the other branch. What did I miss? Something, by the look of you.'],
  E019: ['calm', 'You wanted to see me, Michael? Sure. I was only fixing the printer. Again.'],
  E020: ['cooperative', 'Michael, darling. You called? I do adore a dramatic private meeting.'],
  E021: ['calm', 'Michael. You asked for me? That is new. Should I bring the incident binder?'],
  E022: ['cooperative', 'Hi, Michael! What is up? You look like you have a story. I am listening.'],
  E023: ['calm', 'Michael. Sit down. Oh, this is your office. Then tell me what you want.'],
  E024: ['calm', 'What is it, boss? Make it quick. It is almost Friday somewhere.'],
  E025: ['calm', 'What is going on, Mike? You pulled me up from the warehouse, so it must be serious.'],
  E026: ['cooperative', 'Hey, boss man! You need something lifted, moved, or explained? I can do two of those.'],
  E027: ['calm', 'Mr. Scott. Front desk says you need me. I am here, I am on the clock, go ahead.'],
  E028: ['calm', 'You wanted me, Michael? Make it quick, the truck is backing in.'],
  E029: ['calm', 'You wanted to see me, Michael? I have shipping logs if you need them.'],
  E030: ['nervous', 'Mose came. Mose was told to come. Is this about the beets?'],
};

/** What a person says when they step through the door, before any question. */
export function greetingLine(employeeId) {
  const said = GREETINGS[employeeId] ?? SUSPECTS[employeeId]?.other;
  if (said) return { mood: said[0], text: said[1] };
  return { text: 'What happened, boss? You wanted to talk to me about something?', mood: 'calm' };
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
    email: ['nervous', 'Photos.zip? Ha. Team lunch photos. Huge ones. Wait, why are you zooming in on that attachment name?', 'Evasive', 'Please tell me nobody opened photos.zip and checked the file headers.'],
    files: ['nervous', 'I had a pitch coming up, okay? Wait, nobody said reading client lists at 2 AM is illegal!', 'Evasive', 'Why did I mention 2 AM when he only asked about files?'],
    leaving: ['nervous', 'I handed in my notice weeks ago, totally unrelated! Have you tasted the breakroom coffee?', 'Evasive', 'Change the subject fast. Check my phone, look busy.'],
    night: ['nervous', 'At 2 AM? Home asleep. Well, mostly asleep. Look, ask me something specific if you think I logged in!', 'Evasive', 'Stop sweating on camera. Why did I say mostly asleep?'],
    other: ['nervous', 'Whoa, why are you staring at me like that, Michael? I am just hitting my numbers. Ask something specific!', 'Evasive', 'Act normal, glance at my phone, do not mention photos.zip.'],
  },
  E008: {
    rival: ['calm', 'I only know them from the bid list. Their prices were always higher than ours. Until this time.', 'Consistent', 'Look at who asked me for folder access the day before.'],
    files: ['cooperative', 'Yes, I shared the client folder with Ryan on the 2nd. It was for the bid. The request is in my mail.', 'Consistent', 'Everything I shared was logged before 5 PM.'],
    email: ['cooperative', 'One message, at 11:26, to say the folder was open. You can read it.', 'Consistent', 'My inbox is cleaner than the supply closet.'],
    night: ['calm', 'I was at home. My last file that day was before lunch, I believe.', 'Consistent', 'I never work past six without filing an overtime note.'],
    other: ['cooperative', 'I keep notes on every shared folder. Tell me what you need.', 'Consistent', 'Happy to walk through the bid folder timestamps.'],
  },
  E011: {
    rival: ['calm', 'No. Next question.', 'Evasive', 'Keep answers under five words.'],
    usb: ['nervous', 'I was saving my own templates. Wait, who even checks if a flash drive is registered around here?', 'Nervous partial', 'If Michael sees the unlabeled drive in my desk, blame quality assurance.'],
    print: ['nervous', 'Supplier costs. Thirty-eight pages of crisp paper. Nobody tells Creed Bratton not to print.', 'Nervous partial', 'Do not mention the 38 pages again unless they show the copier log.'],
    login: ['calm', 'D011 is my machine. Erin borrows it at month end when hers updates. Ask her.', 'Consistent', 'Check the exact hour Erin used my desk versus when the USB was plugged in.'],
    files: ['nervous', 'I built half these cost models when Bob was still in charge. Opening them is not weird.', 'Defensive', 'Nobody notices the annex until files start vanishing.'],
    leaving: ['angry', 'Resignation? People vanish all the time. Wait, you found an exit email from me?', 'Defensive', 'Play cool and act like HR misfiled the date.'],
    night: ['calm', 'I stayed until about twenty to eight. Then I sent a letter and went home.', 'Consistent', 'Once the resignation email went out, I was done.'],
    other: ['nervous', 'Be specific, please. Look, I am busy with month-end spreadsheets, not answering vague rumors.', 'Evasive', 'Let Michael ask the exact question before volunteering anything.'],
  },
  E013: {
    usb: ['nervous', 'I never saw a USB drive. If it was plugged in, it was right after I left Creed\'s desk.', 'Nervous partial', 'Wait, could Creed have plugged that in right after I logged off?'],
    login: ['cooperative', 'I logged in there at about six to finish one sheet. My own laptop was updating.', 'Consistent', 'Windows updates always pick month-end evening.'],
    files: ['cooperative', 'Only the month-end report. It is an internal file. I can show you.', 'Consistent', 'I hope my timestamps match my story.'],
    night: ['cooperative', 'I was done in half an hour. Creed needed the desk back.', 'Consistent', 'I packed up by 6:30 and caught the early train.'],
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

const QUIET = ['nervous', 'Wait, why are you asking me that? I do not recall anything like that, ask something specific.', 'Evasive', 'Keep talking about work deadlines until Michael looks elsewhere.'];

export function inferAnswerCheck(mood, answer = '') {
  if (mood === 'cooperative') return 'Consistent';
  if (/don't recall|do not recall|ask me something specific|something specific|juggling calls|hit my numbers|wrong tree|proves nothing|not much to say/i.test(answer)) {
    return 'Evasive';
  }
  if (mood === 'nervous') return /maybe|mostly|ha|well|wait/i.test(answer) ? 'Evasive' : 'Nervous partial';
  if (mood === 'angry') return 'Defensive';
  return /no\.|specific|not much/i.test(answer) ? 'Evasive' : 'Consistent';
}

export function defaultThought(employeeId, mood = 'calm') {
  if (mood === 'nervous') return 'Keep calm. Do not over-explain the timestamps.';
  if (mood === 'angry') return 'Why are they grilling me when the logs are right there?';
  if (mood === 'cooperative') return 'Hope my details line up with the server logs.';
  return CHARACTER_QUIRKS[employeeId]?.openingThought ?? 'Just another normal day at Dunder Mifflin.';
}

// The culprit of each case. Cornered twice with evidence, they confess, so the case can always be cracked.
const CONFESSIONS = {
  E007: [
    'Okay, okay. You got me, Michael. I downloaded the client list and the price plan at 2 AM and mailed them out as photos.zip. PaperPlex offered me a job. I panicked about my future here.',
    'There it is. Do not even look at me, Michael. Just do not.',
  ],
  E011: [
    'Fine. It was me. I copied the supplier costs to my USB stick and printed the rest after Erin left. Creed Bratton needed a retirement plan.',
    'Nobody ever checks the annex. Except, apparently, Michael.',
  ],
};
// Topics that confront a person with real evidence, not small talk
const EVIDENCE = new Set(['rival', 'usb', 'print', 'login', 'email', 'files']);
const topicOf = (lines, text) => TOPICS.find(([name, words]) => lines[name] && words.test(text))?.[0] ?? 'other';

// When the culprit has no line for a question, they cover it up with an alibi their own log contradicts.
const COVER_UP = ['calm', 'Honestly? I was home asleep by eleven that night, phone off. Ask anyone. Next question.', 'Evasive', 'Say it with a straight face. The logs will not come up.'];
// When an innocent person has no line, they give an honest best guess.
const NO_IDEA = ['cooperative', 'Honestly, no idea about that one. Check the logs, or ask Pam, she sees everything that goes through IT.', 'Consistent', 'I hope that helped more than it sounded.'];

/**
 * A scripted reply from a person at the door. history is the talk so far ({ role, text }).
 * The culprit lies and dodges, but once two questions have confronted them with evidence, they confess.
 */
export function scriptedAnswer(employeeId, question, history = []) {
  const lines = SUSPECTS[employeeId] ?? {};
  const topic = topicOf(lines, question);
  const confession = CONFESSIONS[employeeId];
  if (confession && EVIDENCE.has(topic)) {
    const earlier = history.filter((l) => l.role === 'investigator' && EVIDENCE.has(topicOf(lines, l.text ?? ''))).length;
    if (earlier >= 1) {
      return { answer: confession[0], mood: 'nervous', source: 'scripted', answer_check: 'Consistent', thought: confession[1] };
    }
  }
  const fallback = confession ? COVER_UP : NO_IDEA;
  const [mood, answer, answer_check, thought] = lines[topic] ?? (SUSPECTS[employeeId] ? fallback : QUIET);
  let check = answer_check ?? inferAnswerCheck(mood, answer);
  if (confession && check === 'Consistent') check = 'Evasive'; // a culprit's cover story never matches the logs
  return {
    answer,
    mood,
    source: 'scripted',
    answer_check: check,
    thought: thought ?? defaultThought(employeeId, mood),
  };
}

export function demoOfficeThoughts(caseId = 'CASE-001') {
  const byCase = {
    'CASE-001': [
      { employee_id: 'E002', name: 'Dwight Schrute', role: 'Sales Representative', thought: '18.4 MB of "photos.zip" is clearly a compressed client dossier. I measured the byte count myself.', tag: 'Desk Patrol' },
      { employee_id: 'E003', name: 'Jim Halpert', role: 'Sales Representative', thought: 'Ryan checked his phone four times during Michael\'s morning speech, right before resigning.', tag: 'Bullpen' },
      { employee_id: 'E007', name: 'Ryan Howard', role: 'Sales Representative', thought: 'Keep smiling, check my phone, and never volunteer a timestamp nobody asked about.', tag: 'Sales Desk' },
      { employee_id: 'E016', name: 'Pam Beesly', role: 'IT Administrator', thought: 'Compare the 02:41 file download burst with the 02:52 outbound mail. Eleven minutes apart.', tag: 'Server Room' },
    ],
    'CASE-002': [
      { employee_id: 'E002', name: 'Dwight Schrute', role: 'Sales Representative', thought: 'An unregistered USB stick on D011? This violates three sections of my security binder.', tag: 'Copier Watch' },
      { employee_id: 'E003', name: 'Jim Halpert', role: 'Sales Representative', thought: 'Creed printed 38 supplier cost pages at dusk right before an exit email went out.', tag: 'Bullpen' },
      { employee_id: 'E007', name: 'Ryan Howard', role: 'Sales Representative', thought: 'Why is everyone staring at Finance printer logs when Sales numbers already cleared?', tag: 'Break Room' },
      { employee_id: 'E016', name: 'Pam Beesly', role: 'IT Administrator', thought: 'Check the exact clock gap between Erin logging off D011 and the USB copy starting.', tag: 'Server Room' },
    ],
    'CASE-003': [
      { employee_id: 'E002', name: 'Dwight Schrute', role: 'Sales Representative', thought: 'A spoofed helpdesk hyphen fooled two staffers. My phishing drills would have prevented this.', tag: 'Security Desk' },
      { employee_id: 'E003', name: 'Jim Halpert', role: 'Sales Representative', thought: 'Pam clicked that fake helpdesk link, spotted the typo, and reported it immediately.', tag: 'Bullpen' },
      { employee_id: 'E007', name: 'Ryan Howard', role: 'Sales Representative', thought: 'Glad people are focused on the helpdesk spam today instead of last week\'s late downloads.', tag: 'Sales Desk' },
      { employee_id: 'E016', name: 'Pam Beesly', role: 'IT Administrator', thought: 'Look at the source IP after my click. I was asleep while an intruder reused my session.', tag: 'Server Room' },
    ],
  };
  return byCase[caseId] ?? [
    { employee_id: 'E002', name: 'Dwight Schrute', role: 'Sales Representative', thought: 'Trust no one, especially anyone carrying an unlabelled flash drive.', tag: 'Bullpen' },
    { employee_id: 'E003', name: 'Jim Halpert', role: 'Sales Representative', thought: 'Check the HTML computer on Michael\'s desk for the full clean timeline.', tag: 'Desk' },
    { employee_id: 'E007', name: 'Ryan Howard', role: 'Sales Representative', thought: 'Keep it breezy. Nobody checks metadata on a Tuesday, right?', tag: 'Sales Desk' },
    { employee_id: 'E016', name: 'Pam Beesly', role: 'IT Administrator', thought: 'Verify the SHA-256 chain before making your final call, Michael.', tag: 'Server Room' },
  ];
}
