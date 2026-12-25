/* pick <ten> <game> <leader> <N> [seed]: random skat, best discard by the fitted evaluation, open-card result. Also the
 * hand game. */
#include "play.h"
static int parse1(const char *p, int *len) {
  const char *S = "DHSC";
  const char *R = "789QKTAJ";
  int s = strchr(S, p[0]) - S;
  int r;
  if (p[1] == '1') {
    r = 5;
    *len = 3;
  } else {
    r = strchr(R, p[1]) - R;
    *len = 2;
  }
  return s * 8 + r;
}
static u32 parse(const char *t) {
  u32 m = 0;
  while (*t) {
    if (*t == ',' || *t == ' ') {
      t++;
      continue;
    }
    int l;
    int c = parse1(t, &l);
    if (m >> c & 1) {
      fprintf(stderr, "dup %s\n", t);
      exit(1);
    }
    m |= 1u << c;
    t += l;
  }
  return m;
}
static int gameof(const char *g) {
  return g[0] == 'D' ? 0 : g[0] == 'H' ? 1 : g[0] == 'S' ? 2 : g[0] == 'C' ? 3 : g[0] == 'G' ? 4 : 5;
}
int main(int argc, char **argv) {
  if (weights_load("lab/weights.txt")) return 1;
  Solver *s = solver_new(18);
  if (getenv("WIDE")) solver_width(s, WIDTH_WIDE);
  u32 ten = parse(argv[1]);
  int g = gameof(argv[2]), leader = atoi(argv[3]);
  long N = atol(argv[4]);
  u64 seed = argc > 5 ? atol(argv[5]) : 1;
  if (POP(ten) != 10) return fprintf(stderr, "need 10\n"), 1;
  int top = getenv("REFINE") ? atoi(getenv("REFINE")) : 0;
  long w = 0, hw = 0;
  long nh[4] = {0}, wh[4] = {0};
  u32 use = getenv("USE") ? parse(getenv("USE")) : 0;
  int played = getenv("PLAYED") != NULL;
  Skill k = SKILL_DEFAULT;
  for (long i = 0; i < N; i++) {
    Rng r = rng_for(seed, i);
    u32 rest = ~ten;
    u32 skat = rng_subset(&r, rest, 2);
    rest &= ~skat;
    u32 h1 = rng_subset(&r, rest, 10), h2 = rest & ~h1;
    u32 d;
    best_discard(ten | skat, g, leader == 0, &d);
    if (top) { /* refine: best of the top discards by a small sample of other layouts */
      u32 tw = ten | skat;
      u32 dd[66];
      float v[66];
      int n = 0;
      for (u32 a = tw; a; a &= a - 1)
        for (u32 b = a & (a - 1); b; b &= b - 1) {
          u32 p = (a & -a) | (b & -b);
          dd[n] = p;
          v[n++] = eval_cards(tw & ~p, p, g, leader == 0);
        }
      for (int a = 0; a < top; a++) {
        int b = a;
        for (int c = a + 1; c < n; c++)
          if (v[c] > v[b]) b = c;
        float t = v[a];
        v[a] = v[b];
        v[b] = t;
        u32 u = dd[a];
        dd[a] = dd[b];
        dd[b] = u;
      }
      int best = -1;
      for (int a = 0; a < top; a++) {
        int c = 0;
        for (int j = 0; j < 24; j++) {
          Rng q = rng_for(seed + 77, i * 100 + j);
          u32 x1 = rng_subset(&q, ~tw, 10);
          u32 h[3] = {tw & ~dd[a], x1, ~tw & ~x1};
          Table t;
          table_init(&t, g, h, dd[a], leader);
          Pos p = t.pos;
          solver_layout(s, g, &p);
          int need = 61 - card_points(dd[a]);
          c += solve_bound(s, &p, need) >= need;
        }
        if (c > best) best = c, d = dd[a];
      }
    }
    for (int hand = 0; hand < 2; hand++) {
      u32 mine = hand ? ten : (ten | skat) & ~d, away = hand ? skat : d;
      u32 h[3] = {mine, h1, h2};
      Table t;
      table_init(&t, g, h, away, leader);
      int ok;
      if (played)
        ok = play_out(s, &t, &k, seed * 1000003 + i);
      else {
        Pos p = t.pos;
        solver_layout(s, g, &p);
        int need = 61 - card_points(away);
        ok = g == 5 ? solve_null(s, &p) : solve_bound(s, &p, need) >= need;
      }
      if (hand)
        hw += ok;
      else {
        w += ok;
        int q = POP(skat & use);
        nh[q]++;
        wh[q] += ok;
      }
      if (!hand && getenv("NOHAND")) break;
    }
  }
  double p = (double)w / N, q = (double)hw / N;
  printf("%-34s %s lead %d: pick up %.1f%% +- %.1f, hand game %.1f%%  (%ld%s)\n", argv[1], argv[2], leader, 100 * p,
         100 * sqrt(p * (1 - p) / N), 100 * q, N, played ? " played" : " open");
  if (use)
    for (int q = 0; q < 3; q++)
      if (nh[q])
        printf("   %d useful cards in the skat: %.1f%% of deals, won %.1f%%\n", q, 100.0 * nh[q] / N,
               100.0 * wh[q] / nh[q]);
  return 0;
}
