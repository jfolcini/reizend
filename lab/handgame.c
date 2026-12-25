/* handgame <N> <seed>: random hands with a club count of 8.5 or more, sorted by count. Every hand is played twice on
 * the same deal, once with the skat picked up, once as a hand game. Win rates and average pub score (+value, or twice
 * the value lost). */
#include "play.h"
#define C(s, r) ((s) * 8 + (r))
static inline int suitn(u32 h, int s) { return POP((h >> (8 * s)) & 0x7F); }
static inline int hasc(u32 h, int c) { return h >> c & 1; }
static inline int jacks(u32 h) { return POP(h & 0x80808080u); }
static double count_suit(u32 h, int g, int fore) {
  double p = suitn(h, g) + jacks(h);
  if (hasc(h, C(g, 6))) p++;
  if (hasc(h, C(g, 5))) p++;
  int debt = 0;
  for (int s = 3; s >= 0; s--) {
    if (!hasc(h, C(s, 7)))
      debt++;
    else if (debt)
      debt--;
    else
      p++;
  }
  for (int s = 0; s < 4; s++) {
    if (s == g) continue;
    int a = hasc(h, C(s, 6)), t = hasc(h, C(s, 5)), k = hasc(h, C(s, 4)), q = hasc(h, C(s, 3));
    int low = (h >> (8 * s)) & 7;
    if (a && t && k)
      p += 2.5;
    else if (a && t)
      p += 2;
    else if (a)
      p += 1;
    else if (t && k)
      p += 1;
    else if (t)
      p += .5;
    else if (k && q && low)
      p += .5;
  }
  return p + (fore ? .5 : 0);
}
static int res(Solver *s, u32 mine, u32 away, u32 h1, u32 h2, int g, int leader) {
  u32 h[3] = {mine, h1, h2};
  Table t;
  table_init(&t, g, h, away, leader);
  Pos p = t.pos;
  solver_layout(s, g, &p);
  int need = 61 - card_points(away);
  return solve_bound(s, &p, need) >= need;
}
static Skill K;
static int res2(Solver *s, u32 mine, u32 away, u32 h1, u32 h2, int g, int leader, u64 sd) {
  u32 h[3] = {mine, h1, h2};
  Table t;
  table_init(&t, g, h, away, leader);
  return play_out(s, &t, &K, sd);
}
static int mats(u32 h, int g) {
  int o[11] = {C(3, 7), C(2, 7), C(1, 7), C(0, 7), C(g, 6), C(g, 5), C(g, 4), C(g, 3), C(g, 2), C(g, 1), C(g, 0)};
  int w = hasc(h, o[0]), n = 0;
  while (n < 11 && hasc(h, o[n]) == w) n++;
  return n;
}
int main(int argc, char **argv) {
  K = SKILL_DEFAULT;
  static double sp[40], sh[40];
  if (weights_load("lab/weights.txt")) return 1;
  long N = atol(argv[1]);
  u64 seed = atol(argv[2]);
  Solver *s = solver_new(18);
  solver_width(s, WIDTH_WIDE);
  static long n[40], w[40], hw[40];
  long cap = N;
  long quota[40] = {0};
  for (long i = 0, tot = 0; tot < N; i++) {
    Rng r = rng_for(seed, i);
    u32 ten = rng_subset(&r, ~0u, 10);
    int leader = rng_below(&r, 3);
    int g = 0;
    double c = 0;
    for (int q = 0; q < 4; q++) {
      double x = count_suit(ten, q, leader == 0);
      if (x >= c) c = x, g = q;
    }
    if (c < 8.5) continue;
    int b = (int)(c * 2);
    if (b > 25) b = 25;
    if (++quota[b] > N / 9) continue;
    tot++;
    u32 rest = ~ten;
    u32 skat = rng_subset(&r, rest, 2);
    rest &= ~skat;
    u32 h1 = rng_subset(&r, rest, 10), h2 = rest & ~h1;
    u32 d;
    best_discard(ten | skat, g, leader == 0, &d);
    u32 mine = (ten | skat) & ~d;
    n[b]++;
    int a1 = res2(s, mine, d, h1, h2, g, leader, seed * 1000003 + i),
        a2 = res2(s, ten, skat, h1, h2, g, leader, seed * 1000003 + i);
    w[b] += a1;
    hw[b] += a2;
    int base = 9 + g, m = mats(ten | skat, g);
    sp[b] += a1 ? base * (m + 1) : -2 * base * (m + 1);
    sh[b] += a2 ? base * (m + 2) : -2 * base * (m + 2);
    if (tot > cap * 3) break;
  }
  for (int b = 0; b < 40; b++)
    if (n[b])
      printf("count %4.1f n %5ld pickup %.1f%% hand %.1f%% (+- %.1f)  average %.1f / %.1f\n", b / 2.0, n[b],
             100.0 * w[b] / n[b], 100.0 * hw[b] / n[b], 100 * sqrt(0.2 / n[b]), sp[b] / n[b], sh[b] / n[b]);
}
