/* equal-suits <N> <seed> <show>: random hands with two equally long suits, one with the ace (and perhaps the ten), the
 * other without both. Which one should be trump? One random skat and deal per hand, both suits played out on the same
 * deal. */
#include "play.h"
#define C(s, r) ((s) * 8 + (r))
static inline int suitn(u32 h, int s) { return POP((h >> (8 * s)) & 0x7F); }
static inline int hasc(u32 h, int c) { return h >> c & 1; }
static double chance(u32 ten, int g, int fore) {
  double sum = 0;
  int n = 0;
  u32 rest = ~ten;
  for (u32 a = rest; a; a &= a - 1)
    for (u32 b = a & (a - 1); b; b &= b - 1) {
      u32 sk = (a & -a) | (b & -b);
      sum += sigmoid(best_discard(ten | sk, g, fore, NULL));
      n++;
    }
  return sum / n;
}
int main(int argc, char **argv) {
  if (weights_load("lab/weights.txt")) return 1;
  long N = atol(argv[1]);
  u64 seed = atol(argv[2]);
  int show = atoi(argv[3]);
  /* cat 0: one suit has ace and ten, the other neither; cat 1: one has the ace, the other neither ace nor ten */
  double d[2] = {0}, dd[2] = {0};
  long n[2] = {0}, low[2] = {0}, wa[2] = {0}, wb[2] = {0}, up[2] = {0}, dn[2] = {0};
  Solver *sv = solver_new(18);
  Skill K = SKILL_DEFAULT;
  for (long i = 0, got = 0; got < N; i++) {
    Rng r = rng_for(seed, i);
    u32 ten = rng_subset(&r, ~0u, 10);
    int j = POP(ten & 0x80808080u);
    int fore = rng_below(&r, 3) == 0;
    int s1 = -1, s2 = -1;
    for (int s = 0; s < 4; s++)
      if (suitn(ten, s) + j >= 5 && suitn(ten, s) >= 3) {
        if (s1 < 0)
          s1 = s;
        else if (s2 < 0)
          s2 = s;
      }
    if (s2 < 0 || suitn(ten, s1) != suitn(ten, s2)) continue;
    int h1 = hasc(ten, C(s1, 6)) * 2 + hasc(ten, C(s1, 5)), h2 = hasc(ten, C(s2, 6)) * 2 + hasc(ten, C(s2, 5));
    int cat = -1, hi, lo;
    if (h1 == 3 && h2 == 0)
      cat = 0, hi = s1, lo = s2;
    else if (h2 == 3 && h1 == 0)
      cat = 0, hi = s2, lo = s1;
    else if (h1 == 2 && h2 == 0)
      cat = 1, hi = s1, lo = s2;
    else if (h2 == 2 && h1 == 0)
      cat = 1, hi = s2, lo = s1;
    if (cat < 0) continue;
    double a = chance(ten, hi, fore), b = chance(ten, lo, fore);
    if (a < 0.35 && b < 0.35) continue;
    got++;
    n[cat]++;
    d[cat] += b - a;
    dd[cat] += (b - a) * (b - a);
    low[cat] += b > a;
    int leader = fore ? 0 : 1 + rng_below(&r, 2);
    u32 rest = ~ten;
    u32 skat = rng_subset(&r, rest, 2);
    rest &= ~skat;
    u32 h1x = rng_subset(&r, rest, 10), h2x = rest & ~h1x;
    int win[2];
    for (int k = 0; k < 2; k++) {
      int g = k ? lo : hi;
      u32 dc;
      best_discard(ten | skat, g, leader == 0, &dc);
      u32 hh[3] = {(ten | skat) & ~dc, h1x, h2x};
      Table t;
      table_init(&t, g, hh, dc, leader);
      win[k] = play_out(sv, &t, &K, seed * 1000003 + i);
    }
    wa[cat] += win[0];
    wb[cat] += win[1];
    up[cat] += win[1] > win[0];
    dn[cat] += win[0] > win[1];
    if (show-- > 0) {
      print_cards(stdout, ten);
      printf("  %s high %.0f%%  %s low %.0f%% fore %d\n", (const char *[]){"D", "H", "S", "C"}[hi], 100 * a,
             (const char *[]){"D", "H", "S", "C"}[lo], 100 * b, fore);
    }
  }
  for (int c = 0; c < 2; c++)
    if (n[c]) {
      printf("cat %d: n %ld, low suit better in %.0f%%, mean gain %.1f points +- %.1f\n", c, n[c],
             100.0 * low[c] / n[c], 100 * d[c] / n[c], 100 * sqrt((dd[c] / n[c] - d[c] / n[c] * d[c] / n[c]) / n[c]));
      double q = (double)(up[c] - dn[c]) / n[c];
      printf("   played: high suit %.1f%%, low suit %.1f%%, gain %.1f +- %.1f (up %ld, down %ld)\n",
             100.0 * wa[c] / n[c], 100.0 * wb[c] / n[c], 100 * q,
             100 * sqrt(((double)(up[c] + dn[c]) / n[c] - q * q) / n[c]), up[c], dn[c]);
    }
}
