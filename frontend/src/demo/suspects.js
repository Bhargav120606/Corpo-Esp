// Scripted answers for demo mode, so the interview room works with no backend and no AI key.
// Each suspect has topics; the first topic whose words match the question gives the answer.
const TOPICS = [
  ['rival', /paper ?plex|rival|competitor|undercut|bid|contract/i],
  ['usb', /usb|drive|stick|plug/i],
  ['print', /print|pages/i],
  ['login', /log ?in|login|password|account|address|vpn|remote/i],
  ['email', /e-?mail|sent|send|photos|attach|message/i],
  ['files', /file|download|copy|copied|folder|client|price|archive|upload|dropcrate|delete/i],
  ['leaving', /resign|notice|quit|leav|hr\b/i],
  ['night', /night|where|when|2 ?am|late|evening|home|time|\d{1,2}[:.]\d{2}/i],
];

const SUSPECTS = {
  E007: {
    rival: ['angry', 'PaperPlex? Half of sales has a contact there. That is called networking, detective.'],
    usb: ['calm', 'That is a company drive. Check the sticker. I even labelled it.'],
    print: ['nervous', 'I print my contacts. I am old school. Is paper a crime at a paper company?'],
    login: ['nervous', 'I got the password wrong once. It was late. My thumbs are not at their best at 2 AM.'],
    email: ['nervous', 'Photos.zip? Ha. Team lunch photos. Big ones. Very... high resolution.'],
    files: ['nervous', 'I had a pitch coming up. I like to read my client list at night. Some people read novels.'],
    leaving: ['calm', 'Everyone thinks about leaving. Have you tasted the coffee here?'],
    night: ['nervous', 'At 2 AM? At home. Asleep. Well, mostly asleep. I may have checked one or two things.'],
    other: ['calm', 'Ask me anything. I have a client call in ten minutes, but ask away.'],
  },
  E008: {
    rival: ['calm', 'I only know them from the bid list. Their prices were always higher than ours. Until this time.'],
    files: ['cooperative', 'Yes, I shared the client folder with Karthik on the 2nd. It was for the bid. The request is in my mail.'],
    email: ['cooperative', 'One message, at 11:26, to say the folder was open. You can read it.'],
    night: ['calm', 'I was at home. My last file that day was before lunch, I believe.'],
    other: ['cooperative', 'I keep notes on every shared folder. Tell me what you need.'],
  },
  E011: {
    rival: ['calm', 'No. Next question.'],
    usb: ['nervous', 'I was saving my own templates. Years of work. I did not know the drive had to be registered.'],
    print: ['nervous', 'Supplier costs. I wanted to check the numbers on paper. All 38 pages, yes.'],
    login: ['calm', 'D011 is my machine. Sneha borrows it at month end. Ask about that too.'],
    files: ['nervous', 'I built that price model. Opening my own work is not suspicious.'],
    leaving: ['angry', 'I resigned. People do. Nine years and no one learned how to spell my name.'],
    night: ['calm', 'I stayed until about twenty to eight. Then I sent a letter and went home.'],
    other: ['calm', 'Be specific, please.'],
  },
  E013: {
    usb: ['nervous', 'I never saw a USB drive. If it was plugged in, it was after I left the desk.'],
    login: ['cooperative', 'I logged in there at about six to close one sheet. My own laptop was updating.'],
    files: ['cooperative', 'Only the month-end report. It is an internal file. I can show you.'],
    night: ['cooperative', 'I was done in half an hour. Vikram needed the desk back.'],
    other: ['cooperative', 'I want to help. Am I in trouble?'],
  },
  E016: {
    rival: ['angry', 'I run servers. I do not sell paper, and I do not sell secrets.'],
    login: ['cooperative', 'That address is not mine. I sign in from my desk at nine. Please look at the four failed tries before it.'],
    email: ['nervous', 'The helpdesk email? I clicked it. It looked like ours. Then the address felt wrong, so I reported it.'],
    usb: ['calm', 'A registered drive, for a printer update. The ticket is in the system.'],
    print: ['calm', 'Two pages, the network map. I was fixing a switch.'],
    files: ['angry', 'I did not copy the bid archives. I have no reason to open them.'],
    night: ['calm', 'Home by six, asleep by eleven. I was not at a keyboard at 23:40.'],
    other: ['cooperative', 'Check where the logins came from. The logs will tell you more than I can.'],
  },
};

const QUIET = ['calm', 'I do not have much to say about that.'];

export function scriptedAnswer(employeeId, question) {
  const lines = SUSPECTS[employeeId] ?? {};
  const topic = TOPICS.find(([name, words]) => lines[name] && words.test(question))?.[0] ?? 'other';
  const [mood, answer] = lines[topic] ?? QUIET;
  return { answer, mood, source: 'scripted' };
}
