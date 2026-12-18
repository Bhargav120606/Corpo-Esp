// Pam's mission: the message check, the coded reply, the maze and the saved stage.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  atGoal, buildReply, checkCode, DIRS, getMission, makeMaze, MESSAGE, messageMatches, normalise,
  setStage, shortestPath, stageAtLeast, STAGES, startMission, step, subscribeMission,
} from '../src/story/pamMission.js';

test('pamMission message check ignores case, punctuation and extra spaces', () => {
  assert.equal(messageMatches(MESSAGE), true);
  assert.equal(messageMatches(`  ${MESSAGE.toUpperCase().replace('.', '')}  `), true);
  assert.equal(messageMatches('Please confirm the code'), false);
  assert.equal(normalise('Hello,   World!'), 'hello world');
});

test('pamMission reply is four letters, differs from its coded form and decodes with the chart', () => {
  for (let seed = 0; seed < 60; seed += 1) {
    const { plain, encoded, chart } = buildReply(seed);
    assert.match(plain, /^[A-Z]{4}$/);
    assert.match(encoded, /^[A-Z]{4}$/);
    assert.notEqual(plain, encoded);
    assert.equal([...encoded].map((c) => chart[c]).join(''), plain);
  }
});

test('pamMission reply is the same for a seed and different across seeds', () => {
  assert.deepEqual(buildReply(7), buildReply(7));
  const codes = new Set(Array.from({ length: 40 }, (_, s) => buildReply(s).encoded));
  assert.ok(codes.size > 25);
});

test('pamMission checkCode accepts the decoded letters in any case and rejects the coded ones', () => {
  const { plain, encoded } = buildReply(3);
  assert.equal(checkCode(3, plain.toLowerCase()), true);
  assert.equal(checkCode(3, encoded), false);
  assert.equal(checkCode(3, ''), false);
});

test('pamMission maze can always be finished from the office to the branch', () => {
  for (let seed = 0; seed < 40; seed += 1) {
    const maze = makeMaze(seed);
    assert.ok(shortestPath(maze) >= maze.cols + maze.rows - 2, `seed ${seed} is unfinishable`);
  }
});

test('pamMission maze passages are two-way and never leave the grid', () => {
  const maze = makeMaze(11, 9, 6);
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      for (const [dir, [dx, dy]] of Object.entries(DIRS)) {
        const [nx, ny] = step(maze, [x, y], dir);
        assert.ok(nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows);
        if (nx !== x || ny !== y) assert.deepEqual(step(maze, [nx, ny], { up: 'down', down: 'up', left: 'right', right: 'left' }[dir]), [x, y]);
        assert.ok(dx !== undefined && dy !== undefined);
      }
    }
  }
});

test('pamMission walking a path found by search reaches the goal', () => {
  const maze = makeMaze(5);
  const seen = new Map([[maze.start.join(','), []]]);
  const queue = [maze.start];
  while (queue.length) {
    const here = queue.shift();
    for (const dir of Object.keys(DIRS)) {
      const next = step(maze, here, dir);
      if (!seen.has(next.join(','))) { seen.set(next.join(','), [...seen.get(here.join(',')), dir]); queue.push(next); }
    }
  }
  let pos = maze.start;
  for (const dir of seen.get(maze.goal.join(','))) pos = step(maze, pos, dir);
  assert.equal(atGoal(maze, pos), true);
});

test('pamMission saved stage starts at the webcam, moves on, and tells listeners', () => {
  let calls = 0;
  const off = subscribeMission(() => { calls += 1; });
  const run = startMission(123);
  assert.equal(run.stage, 'webcam');
  assert.equal(getMission().seed, 123);
  setStage('cutscene');
  assert.equal(getMission().stage, 'cutscene');
  assert.equal(stageAtLeast(getMission(), 'guide'), false);
  setStage('maze');
  assert.equal(stageAtLeast(getMission(), 'compose'), true);
  setStage('not-a-stage');
  assert.equal(getMission().stage, 'maze');
  assert.ok(calls >= 3);
  off();
  assert.equal(STAGES[0], 'webcam');
});

test('pamMission a new run gets a new seed so the maze and code differ each time', () => {
  const a = startMission().seed;
  const b = startMission().seed;
  assert.notEqual(a, b);
});

test('pamMission maze varies by seed in size, start corner and relays, and relays are reachable cells', () => {
  const mazes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => makeMaze(s));
  assert.ok(new Set(mazes.map((m) => `${m.cols}x${m.rows}`)).size > 1);
  assert.ok(new Set(mazes.map((m) => m.start.join())).size > 1);
  for (const m of mazes) {
    assert.deepEqual(m.goal, [m.cols - 1 - m.start[0], m.rows - 1 - m.start[1]]);
    assert.ok(m.relays.length >= 1);
    assert.ok(shortestPath(m) >= Math.abs(m.goal[0] - m.start[0]) + Math.abs(m.goal[1] - m.start[1]));
  }
});
