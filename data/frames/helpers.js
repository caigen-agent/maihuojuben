// 爆款桥段的公共写法：统一时间轴与分镜行格式。
const pick = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];

const T45 = [
  [0, 4],
  [4, 10],
  [10, 19],
  [19, 28],
  [28, 38],
  [38, 45]
];

const T60 = [
  [0, 3],
  [3, 10],
  [10, 21],
  [21, 32],
  [32, 43],
  [43, 53],
  [53, 60]
];

const T30 = [
  [0, 1],
  [1, 6],
  [6, 13],
  [13, 20],
  [20, 26],
  [26, 30]
];

const S = (t, shot, act, sfx, cap, say = "") => ({
  t0: t[0],
  t1: t[1],
  shot,
  act,
  sfx,
  cap,
  say
});

const tail = (ind, k) => ({
  truth: pick(ind.truths, k),
  closing: pick(ind.closings, k + 1)
});

module.exports = { pick, T45, T60, T30, S, tail };
