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

/** Checkpoint 5, Case Closed: Michael thanks Pam and the whole office. Only a cutscene. `char` is who the close-up shows.
 * 'culprit' and {culprit} become whoever leaked the price plan in Checkpoint 1 (see views/story/Finale.jsx). */
export const FINALE_ACTS = [
  { shot: 'confWide', who: 'Michael Scott', text: 'Okay, everybody. Conference room. Gather round.' },
  { shot: 'close', char: 'michael', bg: 'board', who: 'Michael Scott', text: 'As you know, it has been a crazy few weeks. Scams. A fake helpdesk. A spy. A vault. A stapler in jello.' },
  { shot: 'closeLoud', char: 'dwight', mood: 'angry', loud: true, who: 'Dwight', text: 'Identity theft is not a joke, Michael! Millions of families suffer every year!' },
  { shot: 'close', char: 'michael', bg: 'board', mood: 'annoyed', who: 'Michael Scott', text: 'Thank you, Dwight. Sit down.' },
  { shot: 'close', char: 'michael', bg: 'board', mouth: 'smile', who: 'Michael Scott', text: 'But today I have good news. We caught them. All of them.' },
  { shot: 'close', char: 'pam', mouth: 'smile', gaze: 1, who: 'Michael Scott', text: 'And we could not have done it without Pam.' },
  { shot: 'crowdPan', who: 'Michael Scott', text: 'And without all of you. Every single one of you.', wait: 4600 },
  { shot: 'closeSnap', char: 'kevin', who: 'Kevin', text: 'Even me?' },
  { shot: 'close', char: 'michael', bg: 'board', mouth: 'smile', who: 'Michael Scott', text: 'Even you, Kevin.' },
  { shot: 'close', char: 'kevin', mouth: 'smile', who: 'Kevin', text: 'I brought my famous chili to celebrate.' },
  { shot: 'chili', wait: 2200 },
  { shot: 'closeSnap', char: 'kevin', eyes: 'ouch', mouth: 'talk', wait: 1600 },
  { shot: 'close', char: 'culprit', bg: 'wall', eyes: 'half', who: '{culprit}', text: 'I have to say something. I was the spy from Checkpoint 1. I leaked the price plan.' },
  { shot: 'crowdEnd', wait: 1800 },
  { shot: 'closeSnap', char: 'michael', bg: 'board', mood: 'annoyed', who: 'Michael Scott', text: 'We know, {culprit}. We caught you.' },
  { shot: 'toby', who: 'Toby', text: 'Hey, everyone. HR just wanted to say great job, and-' },
  { shot: 'closeLoud', char: 'michael', bg: 'board', mood: 'angry', loud: true, who: 'Michael Scott', text: 'NO! GOD! NO, GOD, PLEASE, NO! NO! NOOOOO!' },
  { shot: 'jimLook', wait: 2200 },
  { shot: 'close', char: 'pam', gaze: 1, who: 'Pam', text: 'That was a lot of hard work, Michael.' },
  { shot: 'closeSnap', char: 'michael', bg: 'board', who: 'Michael Scott', text: "That's what she said!" },
  { shot: 'banner', who: 'Dwight', text: 'I made a banner.' },
  { shot: 'banner', who: 'Michael Scott', text: 'Would I rather be feared or loved? Easy. Both. But today, I am loved.' },
  { shot: 'scoreNote', holder: 'jim', who: 'Jim Halpert', text: 'Your score card.', lines: [] }, // Jim holds up the SCORE CARD. Finale.jsx fills `lines` and `text` with the player's score, misses included.
];
