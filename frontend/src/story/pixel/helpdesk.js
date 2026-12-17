// The picture behind The Fake Helpdesk: a tired man reads his mail and gets more and more annoyed. Drawn in code.
import { createGrid, toCanvas } from './grid.js';
import { edged, tone } from './portrait.js';

const PIC = { w: 160, h: 100 }; // the picture sits in the bottom right corner of the page
export const SIZE = { w: 147, h: 104 }; // dots that must fit next to the memo

// The mails he gets, with the mood each one leaves him in. The last two are from the fake helpdesk.
export const MAILS = [
  { subject: 'Month end numbers', mood: 'calm' },
  { subject: 'Someone moved my desk again', mood: 'calm' },
  { subject: '20% off red staplers', mood: 'annoyed' },
  { subject: 'Your password expires today, verify now', mood: 'annoyed' },
  { subject: 'Your password expires today, verify now', mood: 'angry' },
];
export const EACH = 26; // ticks for one mail
const READING = MAILS.length * EACH;
const SIGH = READING + 32; // he boils over, then closes his eyes
export const ROUND = SIGH + 26; // then the desk is empty and it starts again

/** What happens at a tick. mail is the number of the mail on the screen. */
export function moment(tick) {
  const t = tick % ROUND;
  if (t < READING) {
    const mail = Math.floor(t / EACH);
    return { act: 'read', mail, since: t % EACH, mood: MAILS[mail].mood, say: MAILS[mail].subject };
  }
  if (t < SIGH) return { act: 'boil', mail: MAILS.length - 1, since: t - READING, mood: 'angry', say: 'Not another one!' };
  return { act: 'sigh', mail: MAILS.length - 1, since: t - SIGH, mood: 'annoyed', say: '' };
}

const WOOD = { base: '#a8743f', light: '#bb8650', dark: '#7d5229' };
const PAGE = '#f6ecd0';

/** The office behind him: blinds, a wooden post, a dark frame and more blinds. ox and oy place the picture on the page. */
function room(w, h, ox, oy) {
  const g = createGrid(w, h).rect(0, 0, w, h, '#75705f');
  const sill = oy + 61;
  const blinds = (x, wide) => {
    g.rect(x, 0, wide, sill, '#5f5d50');
    for (let i = x - 20; i < x + wide; i += 46) g.rect(Math.max(x, i), oy + 33, Math.max(0, Math.min(30, x + wide - i, i + 30 - x)), 28, '#93683c'); // furniture behind the blinds
    for (let i = x + 6; i < x + wide; i += 58) g.rect(i, oy + 10, Math.min(16, x + wide - i), 13, '#858fa0');
    for (let y = sill - 5; y > -4; y -= 7) g.rect(x, y, wide, 3, '#b9b6a3').rect(x, y, wide, 1, '#d2cfbd').rect(x, y + 3, wide, 1, '#4b493f');
    for (let i = x + 12; i < x + wide; i += 34) g.rect(i, 0, 1, sill, '#dad7c6');
  };
  const post = (x) => {
    g.rect(x, 0, 19, h, WOOD.base).rect(x + 3, 0, 4, h, WOOD.light).rect(x + 12, 0, 1, h, WOOD.dark).rect(x + 18, 0, 1, h, WOOD.dark);
    g.rect(x + 19, 0, 8, h, '#231d20').rect(x + 21, 0, 1, h, '#40373b');
  };
  blinds(0, w);
  g.rect(0, sill, w, 3, WOOD.light).rect(0, sill + 3, w, 1, WOOD.dark).rect(0, sill + 4, w, h, '#8d6a48');
  for (let x = ox + 85; x > -30; x -= 118) post(x);
  return toCanvas(g);
}

const SUIT = '#3c4f88';
const body = () => {
  const g = createGrid(PIC.w, PIC.h);
  const dark = tone(SUIT, -0.28);
  const line = tone(SUIT, 0.12);
  const thread = tone(SUIT, -0.14);
  // The suit is checked
  const check = (x, y) => ((x + Math.floor(y / 9)) % 8 === 0 || y % 8 === 0 ? line : (x + 4 + Math.floor(y / 9)) % 8 === 0 || y % 8 === 4 ? thread : SUIT);
  g.poly([[50, 37], [46, 41], [38, 45], [30, 48], [22, 52], [17, 57], [14, 64], [13, 74], [14, 88], [16, 100], [125, 100], [126, 88], [126, 70], [124, 62], [120, 58], [112, 55], [100, 52], [89, 47], [80, 60], [62, 58]], check);
  // Sleeves
  g.poly([[30, 62], [31, 62], [35, 80], [36, 100], [34, 100], [33, 80]], dark).poly([[108, 64], [109, 64], [111, 80], [110, 100], [108, 100], [109, 80]], dark);
  g.rect(20, 70, 7, 1, dark).rect(23, 73, 6, 1, dark).rect(113, 74, 6, 1, dark);
  // Shirt with thin stripes, then the lapels
  g.poly([[56, 50], [88, 52], [89, 70], [87, 92], [70, 92], [62, 74]], (x) => (x % 4 === 0 ? '#c3cbe0' : '#e9ebf3'));
  const lapel = (x, y) => tone(check(x, y), 0.07);
  g.poly([[50, 38], [56, 49], [64, 72], [71, 92], [63, 92], [55, 78], [50, 72], [54, 68], [48, 58], [47, 46]], lapel);
  g.poly([[89, 47], [94, 54], [99, 66], [95, 70], [99, 74], [93, 92], [87, 92], [88, 70]], lapel);
  g.poly([[56, 49], [57, 49], [72, 92], [70, 92]], dark).poly([[88, 52], [89, 52], [89, 70], [88, 92], [87, 92], [88, 70]], dark).poly([[47, 46], [48, 46], [49, 58], [55, 68], [51, 72], [50, 72], [53, 68], [47, 58]], dark);
  // Gold tie with a purple pattern
  const silk = (x, y) => ((x * 3 + y * 5) % 11 < 2 ? '#8b4f8f' : (x * 5 + y * 2) % 7 < 2 ? '#e6c07a' : '#bf8a3e');
  g.poly([[72, 70], [81, 69], [84, 80], [85, 92], [71, 92], [71, 80]], silk).poly([[69, 64], [82, 63], [81, 70], [73, 71]], silk).poly([[73, 70], [81, 69], [81, 70], [73, 71]], '#7a5424');
  // Collar
  g.poly([[56, 49], [61, 54], [70, 64], [67, 71], [59, 60]], '#f5f6fb').poly([[87, 53], [81, 63], [85, 69], [89, 58]], '#f5f6fb').poly([[59, 60], [67, 70], [67, 71], [59, 61]], '#a9b2cc').poly([[81, 63], [85, 69], [85, 70], [81, 65]], '#a9b2cc');
  return toCanvas(edged(g));
};

/** His head, turned towards the screen on our right. */
function head(mood, eyes, gaze) {
  const hot = mood === 'angry';
  const skin = hot ? '#915038' : '#84503a';
  const light = tone(skin, 0.13);
  const shade = tone(skin, -0.2);
  const dark = tone(skin, -0.45);
  const black = '#1c1719';
  const g = createGrid(PIC.w, PIC.h);

  // Thick neck and chins, then the face
  g.poly([[54, 40], [87, 46], [88, 56], [80, 64], [71, 65], [62, 58], [55, 50]], shade);
  g.poly([[66, 60], [80, 62], [86, 57], [87, 55], [78, 60], [64, 57]], dark);
  g.poly([[53, 30], [53, 18], [57, 10], [64, 5], [73, 4], [80, 7], [85, 13], [87, 20], [87, 27], [89, 32], [90, 39], [91, 45], [90, 51], [86, 57], [79, 60], [70, 59], [62, 55], [56, 48], [54, 40]], skin);
  g.poly([[62, 12], [70, 8], [77, 9], [80, 13], [74, 15], [65, 16]], light); // light on his forehead
  g.poly([[60, 36], [66, 36], [69, 41], [66, 47], [60, 45]], light).poly([[86, 33], [88, 34], [89, 41], [87, 42]], light); // cheeks
  g.poly([[55, 42], [59, 49], [67, 55], [77, 57], [86, 54], [86, 55], [78, 59], [67, 57], [58, 52]], shade); // round jaw
  g.poly([[53, 20], [56, 20], [57, 34], [54, 36]], shade);

  // Hair: gone on top, short at the side and the back
  g.poly([[49, 33], [48, 24], [50, 15], [55, 8], [62, 3], [71, 1], [79, 3], [85, 9], [88, 18], [87, 21], [85, 14], [80, 8], [73, 5], [64, 6], [59, 11], [57, 18], [57, 27], [54, 29], [53, 33]], black);
  g.poly([[52, 18], [55, 11], [60, 7], [61, 8], [56, 13], [53, 21]], '#3a3033');

  // Ear
  g.poly([[51, 31], [54, 30], [57, 32], [58, 38], [56, 44], [53, 43], [51, 38]], skin).poly([[53, 33], [55, 33], [56, 37], [54, 41], [53, 39]], dark).rect(54, 35, 1, 4, shade);

  // Worried lines, then eyebrows
  if (mood !== 'calm') g.rect(66, 18, 15, 1, shade).rect(68, 15, 11, 1, shade);
  if (hot) g.poly([[63, 19], [70, 21], [76, 25], [75, 27], [69, 24], [63, 22]], black).poly([[89, 19], [84, 21], [79, 25], [80, 27], [85, 24], [89, 22]], black);
  else if (mood === 'annoyed') g.poly([[64, 22], [69, 21], [75, 24], [75, 26], [69, 23], [64, 24]], black).poly([[88, 21], [84, 21], [80, 24], [80, 26], [84, 23], [88, 23]], black);
  else g.poly([[64, 22], [69, 20], [75, 21], [75, 23], [69, 22], [64, 24]], black).poly([[87, 21], [84, 19], [80, 21], [80, 23], [84, 21], [87, 23]], black);
  if (mood !== 'calm') g.rect(77, 22, 1, 5, dark).rect(79, 23, 1, 4, dark);

  // Eyes
  for (const [x, wide] of [[66, 8], [81, 6]]) {
    if (eyes === 'closed') g.rect(x, 26, wide, 3, shade).rect(x, 29, wide, 1, black);
    else {
      const low = eyes === 'half' ? 1 : 0;
      g.rect(x, 26, wide, 4, '#f1e9dd').rect(x + Math.floor(wide / 2) + gaze, 26, 3, 4, '#2b1812').rect(x + Math.floor(wide / 2) + gaze, 27, 1, 1, '#ffffff');
      g.rect(x, 25, wide, 1 + low, shade).rect(x, 26 + low, wide, 1, black).rect(x + wide, 28, 1, 1, black);
    }
    g.rect(x, 31, wide, 1, shade).rect(x + 1, 33, wide - 2, 1, tone(skin, -0.1)); // tired bags
  }

  // Nose
  g.poly([[77, 27], [80, 27], [84, 35], [84, 38], [80, 40], [74, 39], [73, 36], [76, 33]], light).poly([[73, 36], [75, 34], [76, 38], [80, 39], [84, 37], [84, 39], [80, 41], [74, 40]], shade).rect(75, 39, 2, 1, dark).rect(81, 39, 2, 1, dark);
  g.poly([[70, 38], [71, 38], [69, 45], [68, 45]], shade);

  // Mouth and moustache
  if (hot) g.rect(74, 45, 12, 5, dark).rect(75, 46, 10, 3, '#f3eee2').rect(75, 47, 10, 1, '#cfc7b8').rect(78, 46, 1, 3, '#cfc7b8').rect(82, 46, 1, 3, '#cfc7b8');
  else g.poly([[75, 45], [85, 45], [86, 47], [83, 49], [77, 49], [74, 47]], '#a35a55').rect(74, 46, 12, 1, '#4b211e').rect(73, 47, 1, 2, dark).rect(86, 47, 1, 2, dark).rect(77, 48, 6, 1, '#bb736b');
  g.poly([[72, 44], [75, 41], [80, 42], [85, 41], [88, 44], [88, 46], [84, 44], [80, 44], [75, 45], [72, 47]], black);
  g.rect(77, 52, 7, 1, shade);
  return toCanvas(edged(g));
}

/** His screen from behind. It runs off the page on the right. */
const screen = () => toCanvas(edged(createGrid(PIC.w, PIC.h)
  .poly([[126, 54], [160, 51], [160, 97], [126, 95]], '#17171d').poly([[127, 55], [160, 52], [160, 53], [127, 56]], '#43434f')
  .poly([[133, 59], [160, 57], [160, 93], [133, 92]], '#22222a').poly([[133, 59], [160, 57], [160, 58], [133, 60]], '#34343f')
  .poly([[139, 66], [158, 65], [158, 79], [139, 79]], '#2e2e38').rect(142, 83, 14, 1, '#111116').rect(142, 86, 14, 1, '#111116')));

/** The desk with a folder and a keyboard in front of him. */
function desk(w, ox) {
  const g = createGrid(w, 20).rect(0, 8, w, 12, WOOD.base).rect(0, 8, w, 1, WOOD.light).rect(0, 14, w, 1, WOOD.dark);
  g.poly([[ox + 30, 5], [ox + 66, 4], [ox + 70, 2], [ox + 91, 1], [ox + 95, 5], [ox + 96, 11], [ox + 30, 11]], '#e3d3a4').poly([[ox + 30, 7], [ox + 95, 6], [ox + 95, 7], [ox + 30, 8]], '#b9a671').rect(ox + 33, 9, 58, 1, '#f3e8c6');
  return toCanvas(edged(g));
}

/** Envelopes with a red mark are from the fake helpdesk. */
const envelope = (fake) => {
  const g = createGrid(26, 17).rect(1, 1, 24, 15, PAGE).rect(1, 14, 24, 2, '#d9cba0');
  for (let i = 0; i < 12; i += 1) g.rect(1 + i, 1 + Math.round(i * 0.65), 1, 2, '#bba976').rect(24 - i, 1 + Math.round(i * 0.65), 1, 2, '#bba976');
  if (fake) g.rect(10, 4, 6, 10, '#c2303a').rect(12, 5, 2, 5, '#ffffff').rect(12, 11, 2, 2, '#ffffff');
  return toCanvas(edged(g));
};
const puff = () => toCanvas(edged(createGrid(13, 11).rect(3, 1, 7, 9, '#ffffff').rect(1, 3, 11, 5, '#ffffff').rect(3, 8, 6, 1, '#d8dbe6')));

// Each face is drawn once, the first time it is needed.
const kept = new Map();
function face(mood, eyes, gaze) {
  const key = `${mood} ${eyes} ${gaze}`;
  if (!kept.has(key)) kept.set(key, head(mood, eyes, gaze));
  return kept.get(key);
}

/** Builds the picture, w by h dots. */
export function createHelpdesk(w, h) {
  const ox = w - PIC.w;
  const oy = h - PIC.h;
  const art = { room: room(w, h, ox, oy), body: body(), screen: screen(), desk: desk(w, ox), mail: envelope(false), fake: envelope(true), puff: puff() };
  const from = { x: ox + 128, y: oy + 42 }; // mails come out of the screen
  const pile = (i) => ({ x: ox + 13 + [0, 2, -1, 1, 0][i], y: oy + 76 - i * 7 });

  return {
    /** The subject of the mail he reads, above the screen. */
    note: (tick) => ({ text: moment(tick).say, x: ox + 140, y: oy + 49 }),
    draw(ctx, tick) {
      const { act, mail, since, mood } = moment(tick);
      const put = (picture, x, y) => ctx.drawImage(picture, Math.round(x), Math.round(y));
      put(art.room, 0, 0);

      const boil = act === 'boil';
      const breathe = act === 'sigh' ? 1 : tick % 28 < 14 ? 0 : 1;
      const no = act === 'read' && mood === 'annoyed' && since > 12 && since < 21 ? (Math.floor(since / 2) % 2 ? 1 : -1) : 0; // he shakes his head
      const shake = boil ? (tick % 2 ? 1 : -1) : no;
      const droop = act === 'sigh' ? Math.min(4, Math.floor(since / 2)) : 0;
      const eyes = act === 'sigh' || tick % 41 < 2 ? 'closed' : mood === 'annoyed' ? 'half' : 'open';
      const gaze = act === 'read' ? (Math.floor(since / 4) % 3) - 1 : 0; // the eyes follow the lines
      put(art.body, ox, oy + breathe);
      put(face(mood, eyes, gaze), ox + shake, oy + breathe + droop);

      if (mood === 'angry') { // steam
        for (let i = 0; i < 3; i += 1) {
          const rise = (tick * 1.4 + i * 9) % 27;
          if (act === 'read' && since < rise) continue;
          put(art.puff, ox + 34 - rise * 0.35, oy + 24 - rise);
          put(art.puff, ox + 92 + rise * 0.35, oy + 20 - rise);
        }
      }
      put(art.desk, 0, h - 20);
      put(art.screen, ox, oy);

      // Mails fly over his head and land on the pile. They jump when he is angry, and fall off at the end.
      const count = act === 'sigh' && since > 18 ? 0 : mail + 1;
      for (let i = 0; i < count; i += 1) {
        const end = pile(i);
        const fly = act === 'read' && i === mail ? Math.min(1, since / 10) : 1;
        const hop = boil && since % 8 < 3 ? (i + 1) * 1.2 : 0;
        const fall = act === 'sigh' ? since * since * 0.35 : 0;
        put(i > 2 ? art.fake : art.mail, from.x + (end.x - from.x) * fly - fall * (0.2 + i * 0.12), from.y + (end.y - from.y) * fly - Math.sin(fly * Math.PI) * 76 - hop + fall);
      }
    },
  };
}
