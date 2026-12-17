// The picture behind the start page: a stakeout in a parked car. One man looks at us through binoculars, the driver shouts. Drawn in code.
import { createGrid, toCanvas } from './grid.js';
import { edged, tone } from './portrait.js';

export const CAR = { w: 213, h: 100, people: 52 }; // size in dots, and where the two men start from the left
const FAR = 400; // far outside the page, so the picture has no edges on tall or wide screens
const LENS = [{ x: 65, y: 72, r: 10 }, { x: 100, y: 70, r: 10 }];

const leaf = (x, y) => ['#6d8442', '#86994f', '#566d36', '#a3b066'][Math.abs((x >> 2) * 7 + (y >> 2) * 13 + ((x >> 2) * (y >> 2))) % 4];

/** The inside of the car. ox and oy move the picture on the page. */
function car(w, h, ox, oy) {
  const g = createGrid(w, h).rect(0, 0, w, h, '#471420');
  const poly = (points, colour) => g.poly(points.map(([x, y]) => [x + ox, y + oy]), typeof colour === 'function' ? (x, y) => colour(x - ox, y - oy) : colour);
  const ribs = (base, light, dark, step) => (x) => (((x % step) + step) % step === 0 ? dark : ((x % step) + step) % step === 1 ? light : base);

  // Roof
  poly([[-FAR, -FAR], [FAR, -FAR], [FAR, 7], [172, 8], [135, 14], [105, 17], [60, 19], [35, 24], [18, 32], [-FAR, 34]], '#9a5638');
  poly([[-FAR, -FAR], [FAR, -FAR], [FAR, -4], [170, -2], [120, 4], [70, 7], [30, 12], [-FAR, 20]], '#8a4a30');
  poly([[18, 32], [35, 24], [60, 19], [105, 17], [135, 14], [172, 8], [172, 10], [135, 16], [105, 19], [60, 21], [35, 26], [18, 35]], '#5c2a22');

  // Back window: trees, a house and a bright road
  poly([[15, 38], [23, 27], [40, 21], [72, 18], [106, 18], [114, 21], [113, 29], [107, 34], [86, 37], [50, 43], [24, 50], [13, 48]], '#22141a');
  poly([[17, 38], [24, 29], [41, 23], [72, 20], [105, 20], [112, 22], [111, 28], [106, 32], [86, 35], [50, 41], [24, 48], [15, 46]], (x, y) => {
    const road = 33 - (x - 60) * 0.05;
    if (y > road) return (x + y) % 17 === 0 ? '#c3c8c4' : '#dfe2dc';
    if (y > road - 2) return '#a9ad9c';
    if (x > 74 && x < 100 && y > 23) return y < 26 ? '#8a5f48' : (x - 76) % 8 < 3 && y < 30 ? '#4e5a68' : '#c9bda2';
    return leaf(x, y);
  });

  // Side window on the right, with a hedge
  poly([[139, 12], [172, 7], [FAR, 2], [FAR, 40], [185, 38], [174, 36], [149, 31]], '#22141a');
  poly([[142, 13], [172, 9], [FAR, 4], [FAR, 38], [186, 36], [175, 34], [151, 29]], (x, y) => (y > 31 ? '#dfe2dc' : leaf(x, y)));
  poly([[114, 20], [139, 13], [149, 32], [152, 46], [118, 48], [112, 32]], '#6a1d27');
  poly([[125, 17], [132, 15], [146, 33], [140, 35]], '#b5504a').poly([[125, 17], [126, 17], [141, 35], [140, 35]], '#d27a6c');

  // Red back seat
  poly([[10, 58], [26, 50], [60, 45], [98, 39], [114, 34], [122, 40], [124, FAR], [6, FAR]], ribs('#7d1b2b', '#93283a', '#5d1320', 13));
  poly([[16, 56], [30, 51], [38, 54], [40, 92], [20, 96], [14, 74]], '#942638').poly([[42, 54], [58, 48], [72, 49], [76, 92], [46, 94]], '#942638').poly([[18, 57], [30, 52], [37, 55], [37, 57], [30, 55], [19, 60]], '#b23c4c').poly([[43, 55], [58, 49], [71, 50], [71, 52], [58, 52], [44, 58]], '#b23c4c');
  poly([[27, 24], [34, 22], [39, 60], [41, 100], [32, 100], [31, 60]], '#b5504a').poly([[27, 24], [28, 24], [33, 60], [34, 100], [32, 100], [31, 60]], '#d27a6c');
  poly([[25, 54], [38, 50], [41, 58], [29, 64]], '#8a352f');

  // Front seat with its headrest, where the other man sits
  poly([[123, 46], [126, 38], [134, 35], [150, 34], [157, 38], [160, 56], [170, 70], [190, 84], [FAR, 90], [FAR, FAR], [116, FAR], [118, 66]], ribs('#8d1f30', '#a53244', '#68152a', 15));
  poly([[126, 40], [134, 37], [149, 36], [155, 39], [155, 41], [148, 39], [135, 40], [128, 43]], '#c24a5b');

  // Door and front pillar on the left
  poly([[-FAR, -FAR], [4, -FAR], [10, 0], [2, 18], [-4, 38], [-4, 64], [-FAR, 64]], (x, y) => (y > 44 ? '#dfe2dc' : leaf(x, y)));
  poly([[10, -FAR], [24, -FAR], [22, 2], [12, 20], [6, 40], [6, 62], [11, 84], [20, 102], [34, 124], [60, FAR], [-FAR, FAR], [-FAR, 66], [-4, 66], [-4, 38], [2, 18], [10, 0]], '#2c2d3b');
  poly([[21, -FAR], [24, -FAR], [22, 2], [12, 20], [6, 40], [6, 62], [11, 84], [20, 102], [34, 124], [60, FAR], [57, FAR], [31, 124], [17, 102], [8, 84], [3, 62], [3, 40], [9, 20], [19, 2]], '#5a5d74');
  return toCanvas(g);
}

const SKIN = { base: '#e3ae8a', light: '#f2c8a6', shade: '#bf8260', dark: '#8d5640' };
const SUIT = '#54413b';

function man(tall) {
  const g = createGrid(CAR.w, tall);
  const { base, light, shade, dark } = SKIN;
  const pin = (x, y) => ((x + y) % 7 === 0 ? tone(SUIT, 0.08) : SUIT);

  // Shirt, tie and jacket
  g.poly([[82, 84], [108, 80], [122, 84], [148, 112], [172, 150], [172, tall], [96, tall], [98, 112]], '#efe9da');
  g.poly([[100, 90], [108, 104], [122, 128], [138, tall], [134, tall], [116, 124], [98, 94]], '#cfc6b2');
  g.poly([[104, 93], [113, 91], [134, 108], [160, 142], [168, tall], [134, tall], [124, 128]], (x, y) => ((x - y + 400) % 9 < 2 ? '#b86a42' : '#97452b'));
  g.poly([[100, 85], [110, 82], [114, 91], [105, 95]], '#a9532f').poly([[105, 94], [114, 90], [114, 92], [105, 96]], '#6d2c1b');
  g.poly([[84, 84], [76, 84], [60, 92], [48, 106], [44, tall], [112, tall], [106, 118], [96, 100]], pin).poly([[84, 84], [88, 88], [98, 104], [108, 122], [113, tall], [106, tall], [98, 124], [84, 104], [78, 92]], tone(SUIT, 0.12));
  g.poly([[112, 78], [126, 76], [150, 82], [170, 96], [178, 116], [184, tall], [170, tall], [156, 120], [136, 98], [118, 86]], pin).poly([[112, 78], [118, 80], [140, 96], [160, 120], [172, tall], [166, tall], [152, 122], [132, 100], [114, 86]], tone(SUIT, 0.12));

  // Neck, head and the thin hair on top
  g.poly([[84, 78], [107, 76], [110, 84], [102, 90], [90, 89]], shade);
  g.poly([[80, 52], [81, 43], [86, 37], [95, 35], [104, 38], [109, 46], [110, 60], [109, 72], [106, 81], [99, 87], [91, 87], [84, 82], [80, 72]], base);
  g.poly([[84, 46], [90, 41], [99, 41], [104, 46], [96, 49], [88, 50]], light).poly([[106, 48], [110, 56], [109, 72], [106, 81], [99, 87], [101, 82], [105, 72]], shade);
  g.poly([[79, 54], [79, 44], [84, 37], [92, 33], [101, 34], [108, 40], [111, 50], [111, 58], [108, 56], [107, 47], [102, 41], [95, 38], [88, 40], [83, 45], [82, 53]], '#9a7048');
  g.poly([[86, 37], [93, 34], [101, 35], [101, 36], [93, 36], [87, 39]], '#b98d5e');
  for (const x of [88, 92, 96, 100]) g.rect(x, 38, 1, 4, '#9a7048');
  g.rect(88, 50, 14, 1, shade).rect(90, 53, 10, 1, shade);

  // Nose and an open mouth under the binoculars
  g.poly([[80, 70], [86, 68], [88, 75], [82, 76]], shade).poly([[86, 77], [94, 77], [95, 81], [88, 82]], '#5b2622').rect(87, 77, 7, 1, '#f3eee2').rect(88, 82, 6, 1, '#b5655a');

  // Sleeves, white cuffs and a watch
  g.poly([[44, 104], [66, 100], [70, 112], [72, tall], [38, tall]], pin).poly([[44, 104], [66, 100], [67, 102], [44, 106]], tone(SUIT, -0.35));
  g.poly([[49, 79], [65, 81], [66, 101], [44, 105]], '#f6f2e6').poly([[49, 79], [52, 79], [48, 104], [44, 105]], '#d3cbb8').rect(58, 88, 2, 2, '#b9ae95');
  g.poly([[134, 68], [146, 72], [170, 88], [176, 104], [160, 104], [130, 86]], pin).poly([[134, 68], [136, 68], [132, 86], [130, 86]], tone(SUIT, -0.35));
  g.poly([[126, 80], [132, 72], [137, 74], [140, 84], [132, 87]], '#f6f2e6');

  // Arms and hands
  g.poly([[56, 78], [54, 64], [60, 55], [70, 51], [80, 52], [84, 57], [82, 64], [74, 66], [66, 80]], base);
  g.poly([[92, 56], [100, 51], [112, 53], [122, 60], [132, 70], [130, 78], [120, 80], [108, 72], [100, 64], [92, 62]], base);

  // Binoculars
  g.poly([[74, 58], [92, 56], [96, 64], [90, 74], [78, 76], [72, 70]], '#262b26').poly([[80, 55], [88, 54], [89, 60], [81, 61]], '#3c4339').rect(82, 63, 5, 8, '#161916');
  for (const { x, y, r } of LENS) {
    g.oval(x + (x < 80 ? 4 : -4), y - 5, r, r, '#39443a').oval(x, y, r + 1, r + 1, '#1a1f1a').oval(x, y, r, r, '#83946f').oval(x, y, r - 2, r - 2, '#2a2118');
    g.oval(x, y, r - 3, r - 3, (px, py) => (py < y - 3 ? '#8e2410' : py < y + 1 ? '#d9541a' : (px * 5 + py * 3) % 7 < 2 ? '#ffc04d' : '#f07d22'));
  }

  // Fingers in front of them
  for (const [x, y] of [[56, 60], [61, 56], [67, 53], [73, 52]]) g.poly([[x, y], [x + 5, y - 1], [x + 9, y + 8], [x + 5, y + 10]], light).poly([[x + 5, y - 1], [x + 6, y - 1], [x + 10, y + 8], [x + 9, y + 8]], dark);
  for (const [x, y] of [[93, 52], [98, 50], [104, 51], [110, 54]]) g.poly([[x, y], [x + 5, y], [x + 9, y + 8], [x + 3, y + 9]], light).poly([[x + 5, y], [x + 6, y], [x + 10, y + 8], [x + 9, y + 8]], dark);
  g.poly([[112, 66], [120, 68], [124, 78], [118, 79]], shade);
  g.poly([[124, 66], [130, 64], [137, 80], [131, 84]], '#23232c').oval(130, 74, 5, 5, '#d5d9de').oval(130, 74, 3, 3, '#23232c');
  return toCanvas(edged(g));
}

/** The driver: glasses, yellow shirt and dark suit, turned to the right. */
function driver(tall, shouting, blink) {
  const g = createGrid(CAR.w, tall);
  const suit = '#3d3b3d';
  const dark = '#272528';
  const { base, light, shade, dark: deep } = SKIN;
  const hair = '#50382c';

  // Jacket, yellow shirt, striped tie and the seat belt
  g.poly([[128, 48], [138, 42], [151, 36], [166, 40], [179, 31], [186, 35], [192, 41], [213, 46], [213, tall], [160, tall], [150, 92], [134, 76], [127, 62]], suit);
  g.poly([[188, 46], [213, 56], [213, 58], [188, 48]], dark).poly([[190, 50], [191, 50], [197, 90], [195, 90]], dark).poly([[136, 48], [137, 48], [146, 72], [144, 72]], dark);
  g.poly([[151, 36], [157, 46], [171, 48], [177, 40], [182, 60], [193, 74], [190, 84], [178, 100], [166, 92], [158, 66]], '#d3ae38');
  g.poly([[176, 62], [182, 62], [193, 74], [190, 84], [180, 98], [178, 80]], '#b08d26').poly([[158, 60], [160, 60], [168, 88], [166, 90]], '#b08d26');
  g.poly([[151, 36], [149, 40], [150, 56], [158, 74], [166, 94], [168, 92], [159, 64], [155, 44]], '#504d50');
  g.poly([[152, 36], [156, 40], [165, 48], [162, 54], [154, 46]], '#e6c654').poly([[176, 40], [171, 47], [173, 53], [179, 46]], '#e6c654');
  const tie = (x, y) => ((x + y * 2) % 9 < 2 ? '#aab4c4' : (x + y * 2) % 9 < 4 ? '#2f3646' : '#566178');
  g.poly([[164, 48], [171, 47], [173, 54], [176, 72], [171, 80], [166, 73], [166, 54]], tie).rect(166, 53, 6, 1, '#20242f');
  g.poly([[176, 44], [182, 41], [186, 60], [186, tall], [178, tall], [179, 60]], '#8c3038').poly([[176, 44], [177, 43], [180, 60], [180, tall], [178, tall], [179, 60]], '#b5504a');

  // His hand on the shoulder of the other man
  g.poly([[120, 64], [121, 56], [124, 56], [126, 62], [126, 56], [129, 55], [131, 62], [134, 57], [137, 58], [136, 65], [131, 72], [123, 72]], base).rect(125, 60, 1, 4, deep).rect(130, 60, 1, 4, deep);

  // Neck and face
  g.poly([[153, 32], [172, 40], [172, 47], [164, 50], [155, 44]], shade);
  g.poly([[152, 30], [152, 19], [157, 12], [166, 10], [174, 13], [177, 20], [177, 26], [179, 32], [177, 35], [177, 40], [173, 46], [167, 48], [160, 45], [155, 38]], base);
  g.poly([[160, 18], [167, 15], [174, 17], [174, 20], [163, 21]], light).poly([[154, 34], [160, 43], [167, 46], [173, 44], [173, 46], [167, 48], [160, 45], [155, 38]], shade);
  g.poly([[151, 26], [154, 25], [156, 29], [155, 34], [152, 33]], base).rect(153, 28, 1, 4, deep);
  g.poly([[151, 29], [148, 24], [147, 16], [152, 10], [160, 7], [169, 7], [176, 11], [179, 17], [178, 23], [175, 17], [171, 14], [165, 17], [159, 18], [157, 23], [156, 27], [153, 26]], hair);
  g.poly([[154, 12], [161, 9], [168, 9], [168, 10], [161, 11], [155, 14]], '#71523f').poly([[163, 8], [164, 8], [162, 16], [161, 16]], '#39271e').poly([[171, 10], [172, 10], [174, 15], [173, 15]], '#71523f');

  // Angry eyebrows, eyes and thin metal glasses
  g.poly([[159, 21], [167, 24], [167, 26], [159, 23]], hair).poly([[178, 21], [171, 24], [171, 26], [178, 23]], hair).rect(168, 21, 1, 4, deep);
  for (const [x, wide] of [[161, 5], [172, 5]]) {
    if (blink) g.rect(x, 28, wide, 1, shade).rect(x, 29, wide, 1, deep);
    else g.rect(x, 27, wide, 4, '#f7f4ea').rect(x + 2, 27, 2, 4, '#3f6f9c').rect(x + 2, 28, 2, 2, '#1b1d3a').rect(x, 27, wide, 1, deep);
  }
  for (const [x, wide] of [[159, 9], [170, 9]]) g.rect(x, 25, wide, 1, '#a9a592').rect(x, 32, wide, 1, '#a9a592').rect(x, 26, 1, 6, '#a9a592').rect(x + wide - 1, 26, 1, 6, '#a9a592');
  g.rect(168, 27, 2, 1, '#a9a592').rect(154, 27, 5, 1, '#a9a592');

  // Nose and mouth
  g.poly([[169, 28], [171, 28], [173, 34], [172, 36], [168, 36]], light).rect(168, 36, 5, 1, shade).rect(168, 35, 1, 1, deep).rect(172, 36, 1, 1, deep).rect(163, 35, 1, 4, shade);
  if (shouting) g.poly([[165, 39], [174, 38], [175, 41], [172, 45], [167, 45], [164, 42]], '#5b2622').rect(166, 39, 8, 2, '#f3eee2').rect(168, 43, 4, 2, '#c0605a');
  else g.rect(165, 40, 10, 3, '#5b2622').rect(166, 41, 8, 1, '#f3eee2');
  return toCanvas(edged(g));
}

/** Builds the picture, w by h dots. ox and oy say where its top left corner is on the page. */
export function createStakeout(w, h, ox, oy) {
  const back = car(w, h, ox, oy);
  const tall = Math.max(CAR.h, h - oy);
  const front = man(tall);
  const drivers = [false, true].map((shouting) => [false, true].map((blink) => driver(tall, shouting, blink)));
  return {
    draw(ctx, tick) {
      ctx.drawImage(back, 0, 0);
      // The driver shouts for a while, then stops for breath
      const shouts = tick % 64 < 40;
      const open = shouts && tick % 6 < 4;
      ctx.drawImage(drivers[Number(open)][Number(tick % 45 < 2)], ox + (shouts && tick % 12 < 2 ? 1 : 0), oy + (open ? 0 : 1));
      // He looks slowly from side to side
      const x = ox + Math.round(Math.sin(tick / 22) * 2);
      const y = oy + (tick % 30 < 15 ? 0 : 1);
      ctx.drawImage(front, x, y);
      // Light runs over the lenses
      const at = (tick % 60) - 8;
      for (const lens of LENS) {
        for (let dy = -6; dy <= 6; dy += 1) {
          for (const [dx, alpha] of [[0, 0.85], [1, 0.85], [4, 0.45]]) {
            const px = at - dy * 0.5 + dx;
            if (px * px + dy * dy > 42) continue;
            ctx.fillStyle = `rgba(255, 246, 214, ${alpha})`;
            ctx.fillRect(Math.round(x + lens.x + px), y + lens.y + dy, 1, 1);
          }
        }
      }
    },
  };
}
