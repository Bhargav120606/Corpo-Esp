// The words of the opening cutscenes. To change what someone says, edit `text`. To change who says it, edit `who`.
// `shot` picks the picture (the names are in story/pixel/filmShots.js).
// A line with no `text` is a silent moment: give it `wait`, the milliseconds it lasts.
// Optional: `wait` to hold longer or shorter, `cam` to change the camera, `eyes` and `after` for Pam's face.

/** Chapter 1, before the boss scene: Dwight finds the stapler in the jello. */
export const CHAPTER_1_ACTS = [
  { shot: 'deskSit', wait: 2800 },
  { shot: 'jello', who: 'Dwight', text: 'My stapler. In a dessert.' },
  { shot: 'whoDidThis', who: 'Dwight', text: 'WHO DID THIS?!' },
  { shot: 'lookUp', wait: 2000 },
  { shot: 'askStanley', who: 'Dwight', text: 'Stanley! Was it you?' },
  { shot: 'stanleyReply', who: 'Stanley', text: 'Do I look like I cook?' },
  { shot: 'jimCall', who: 'Dwight', text: 'Jim!' },
  { shot: 'jimDesk', who: 'Jim', text: 'Terrible. Who would do that?' },
  { shot: 'michaelCall', who: 'Dwight', text: 'MICHAEL!', wait: 2400 },
  { shot: 'run', wait: 1700 },
  { shot: 'cabinEnter', who: 'Dwight', text: 'Michael! Jim did it again!' },
  { shot: 'cabinFourth', who: 'Dwight', text: 'This is the FOURTH time!' },
  { shot: 'jimLaugh', who: 'Jim', text: '...', wait: 1400 },
  { shot: 'jimLaugh', wait: 2600 },
  { shot: 'jimLaugh', who: 'Jim', text: 'That was so funny.' },
  { shot: 'jimLaugh', who: 'Jim', text: "That's the fourth time I've done this to him this month." },
  { shot: 'cabinNotNow', who: 'Michael Scott', text: 'Not now, Dwight.' },
  { shot: 'cabinStapler', who: 'Dwight', text: 'He put my stapler in...' },
  { shot: 'cabinLater', who: 'Michael Scott', text: 'Later.', wait: 1700 },
  { shot: 'cabinBreach', who: 'Dwight', text: 'This is a security breach! If they can take a stapler, they can take any...' },
  { shot: 'cabinOut', who: 'Michael Scott', text: 'Dwight. Stop. Out.' },
  { shot: 'cabinLeave', wait: 2800 },
];

/** Chapter 2, before the Fake Helpdesk page: Jim and Pam at reception, then Michael's phone call. */
export const CHAPTER_2_ACTS = [
  { shot: 'jimOverPam', who: 'Jim', text: 'He asked Stanley first. Stanley.' },
  { shot: 'pamClose', who: 'Pam', text: 'He asked me for an alibi. For a stapler.', after: 'laugh' },
  { shot: 'jimOverPam', who: 'Jim', text: 'What did you say?' },
  { shot: 'pamClose', who: 'Pam', text: 'That I saw a suspicious man with a spoon.', after: 'smile' },
  { shot: 'twoLaugh', wait: 2400 },
  { shot: 'pamLaugh', wait: 2200 },
  { shot: 'pamClose', who: 'Pam', text: "I still can't believe it was _____.", eyes: 'half' },
  { shot: 'jimOverPam', who: 'Jim', text: 'I know. I did not expect them to be the imposter.' },
  { shot: 'emptyDesk', who: 'Pam', text: 'Selling our prices to PaperPlex. They sat right there.' },
  { shot: 'jimOverPam', who: 'Jim', text: 'And Dwight thought the stapler was the big crime.' },
  { shot: 'phoneRings', who: 'Pam', text: 'Oh wait, I need to take this.' },
  { shot: 'glassPam', who: 'Pam', text: 'Dunder Mifflin, this is Pam.' },
  { shot: 'glassMichael', who: 'Michael Scott', text: 'Get on your PC. Right now.' },
  { shot: 'glassPamAgain', who: 'Pam', text: 'Michael, I can see you through the glass.' },
  { shot: 'glassNow', who: 'Michael Scott', text: 'NOW, Pam!' },
  { shot: 'putDown', wait: 2200 },
  { shot: 'screen', wait: 2000 },
];
