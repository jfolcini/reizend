/* One hand under the microscope, used for the examples in the lessons.
 * usage: hand mode args...
 *   open  <ten> <skat> <game> <leader> <N> [seed]     open-card win rate and mean points
 *   play  <ten> <skat> <game> <leader> <N> [seed]     playing model win rate + mean points of played out deals
 *   disc  <twelve> <game> <leader> <N> [seed]         open-card win rate of all 66 discards on common layouts
 * cards as text without spaces separated by commas: CJ,SJ,HA ; leader: 0 declarer leads (forehand), 1 = left neighbour
 * leads (declarer is rearhand), 2 = right neighbour leads (declarer is middlehand). */
#include "play.h"
#define C(s, r) ((s) * 8 + (r))
enum { D, H, S, K };
static inline int suitn(u32 h, int s) { return POP((h >> (8 * s)) & 0x7F); }
static inline int hasc(u32 h, int c) { return h >> c & 1; }
static inline int jacks(u32 h) { return POP(h & 0x80808080u); }
static inline int trumps(u32 h, int s) { return suitn(h, s) + jacks(h); }
static int aces_out(u32 h, int t) {
  int n = 0;
  for (int s = 0; s < 4; s++)
    if (s != t) n += hasc(h, C(s, 6));
  return n;
}
static double count_suit(u32 h, int g, int fore) {
  double p = trumps(h, g);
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
static double best_count(u32 h, int fore, int *g) {
  double b = 0;
  for (int s = 0; s < 4; s++) {
    double c = count_suit(h, s, fore);
    if (c >= b) b = c, *g = s;
  }
  return b;
}
static int mult(u32 h, int g) { /* matadors */
  int order[11];
  int n = 0;
  for (int s = 3; s >= 0; s--) order[n++] = C(s, 7);
  for (int r = 6; r >= 0; r--) order[n++] = C(g, r);
  int w = hasc(h, order[0]);
  int k = 0;
  while (k < 11 && hasc(h, order[k]) == w) k++;
  return k + 1;
}

static int cond(int which, u32 h1, u32 h2) {
  if (!which) return 1;
  int g;
  if (which == 1) { /* right: diamonds one step without ♣J; left passed */
    if (!hasc(h2, C(S, 7))) return 0;
    double c2 = best_count(h2, 1, &g);
    if (g != D || c2 < 7 || c2 > 10) return 0;
    if (best_count(h1, 0, &g) > 7.5) return 0;
    return 1;
  }
  if (which == 2) { /* right: hearts one step with ♣J or without; left passed at once */
    if (mult(h2, H) != 2) return 0;
    double c2 = best_count(h2, 0, &g);
    if (g != H || c2 < 7 || c2 > 10) return 0;
    if (best_count(h1, 1, &g) > 7.5) return 0;
    return 1;
  }
  return 1;
}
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
    if (*t == ',' || *t == ' ' || *t == '-') {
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
static void show(u32 m, char *o) {
  const char *S = "DHSC";
  const char *R[] = {"7", "8", "9", "Q", "K", "10", "A", "J"};
  o[0] = 0;
  for (int c = 31; c >= 0; c--)
    if (m >> c & 1) {
      char b[8];
      sprintf(b, "%s%c%s", o[0] ? " " : "", S[c >> 3], R[c & 7]);
      strcat(o, b);
    }
}
static int gameof(const char *g) {
  return g[0] == 'D' ? 0 : g[0] == 'H' ? 1 : g[0] == 'S' ? 2 : g[0] == 'C' ? 3 : g[0] == 'G' ? 4 : 5;
}
static int full_points(Solver *s, Table *t, const Skill *k, u64 seed) {
  /* play to the end (all ten tricks) to get final points; after the result is fixed players still try for it, fine for
   * a mean */
  while (t->pos.h[0] | t->pos.h[1] | t->pos.h[2]) {
    Rng r = rng_for(seed, 1000 + POP(t->played));
    table_play(t, choose_card(s, t, k, &r, 0, NULL));
  }
  return t->taken + bits_points(t->skat);
}
int main(int argc, char **argv) {
  if (weights_load("lab/weights.txt")) return fprintf(stderr, "weights\n"), 1;
  Solver *s = solver_new(18);
  if (getenv("WIDE")) solver_width(s, WIDTH_WIDE);
  const char *mode = argv[1];
  if (!strcmp(mode, "open") || !strcmp(mode, "play")) {
    u32 ten = parse(argv[2]), skat = parse(argv[3]);
    int g = gameof(argv[4]), leader = atoi(argv[5]);
    long N = atol(argv[6]);
    u64 seed = argc > 7 ? atol(argv[7]) : 1;
    if (POP(ten) != 10 || POP(skat) != 2 || (ten & skat)) return fprintf(stderr, "need 10 + 2 cards\n"), 1;
    long w = 0;
    double sum = 0, sq = 0;
    double c0 = cpu();
    Skill k = SKILL_DEFAULT;
    if (getenv("LAYOUTS")) k.layouts = atoi(getenv("LAYOUTS"));
    int hist[121] = {0};
    for (long i = 0; i < N; i++) {
      Rng r = rng_for(seed, i);
      u32 rest = ~(ten | skat);
      u32 h[3] = {ten, 0, 0};
      h[1] = rng_subset(&r, rest, 10);
      h[2] = rest & ~h[1];
      Table t;
      table_init(&t, g, h, skat, leader);
      if (mode[0] == 'o') {
        Pos p = t.pos;
        solver_layout(s, g, &p);
        if (g == 5) {
          int v = solve_null(s, &p);
          w += v;
        } else {
          int need = 61 - card_points(skat);
          int ok;
          if (getenv("EXACT")) {
            int v = solve_exact(s, &p, need) + card_points(skat);
            sum += v;
            hist[v]++;
            ok = v >= 61;
          } else
            ok = solve_bound(s, &p, need) >= need;
          w += ok;
        }
      } else if (getenv("EXACT") && g != 5) {
        int v = full_points(s, &t, &k, seed * 1000003 + i);
        sum += v;
        sq += v * v;
        hist[v]++;
        w += v >= 61;
      } else
        w += play_out(s, &t, &k, seed * 1000003 + i);
    }
    double p = (double)w / N;
    printf("%-5s %s | %s | %s lead %d: win %.1f%% +- %.1f", mode, argv[2], argv[3], argv[4], leader, 100 * p,
           100 * sqrt(p * (1 - p) / N));
    if (getenv("EXACT") && g != 5) printf(", mean %.1f points", sum / N);
    printf("  (%ld deals, %.1f ms each)\n", N, 1000 * (cpu() - c0) / N);
  } else if (!strcmp(mode, "disc")) {
    u32 tw = parse(argv[2]);
    int g = gameof(argv[3]), leader = atoi(argv[4]);
    long N = atol(argv[5]);
    u64 seed = argc > 6 ? atol(argv[6]) : 1;
    if (POP(tw) != 12) return fprintf(stderr, "need 12 cards\n"), 1;
    u32 d[66];
    int n = 0;
    long w[66] = {0};
    static u8 res[66][4000];
    int id[66];
    if (getenv("ONLY")) {
      char buf[400];
      strcpy(buf, getenv("ONLY"));
      for (char *q = strtok(buf, ";"); q; q = strtok(NULL, ";")) d[n++] = parse(q);
    } else
      for (u32 a = tw; a; a &= a - 1)
        for (u32 b = a & (a - 1); b; b &= b - 1) d[n++] = (a & -a) | (b & -b);
    int play = getenv("PLAYED") != NULL;
    Skill k = SKILL_DEFAULT;
    if (getenv("LAYOUTS")) k.layouts = atoi(getenv("LAYOUTS"));
    double c0 = cpu();
    for (long i = 0; i < N; i++) {
      Rng r = rng_for(seed, i);
      u32 rest = ~tw;
      u32 h1, h2;
      int cc = getenv("COND") ? atoi(getenv("COND")) : 0;
      do {
        h1 = rng_subset(&r, rest, 10);
        h2 = rest & ~h1;
      } while (!cond(cc, h1, h2));
      for (int j = 0; j < n; j++) {
        u32 h[3] = {tw & ~d[j], h1, h2};
        Table t;
        table_init(&t, g, h, d[j], leader);
        if (play) {
          int ok = play_out(s, &t, &k, seed * 1000003 + i);
          w[j] += ok;
          res[j][i] = ok;
          continue;
        }
        Pos p = t.pos;
        solver_layout(s, g, &p);
        if (g == 5)
          w[j] += solve_null(s, &p);
        else {
          int need = 61 - card_points(d[j]);
          {
            int ok = solve_bound(s, &p, need) >= need;
            w[j] += ok;
            res[j][i] = ok;
          }
        }
      }
    }
    for (int i = 0; i < n; i++) id[i] = i;
    for (int i = 0; i < n; i++) {
      int b = i;
      for (int j = i + 1; j < n; j++)
        if (w[j] > w[b]) b = j;
      long tmp = w[i];
      w[i] = w[b];
      w[b] = tmp;
      u32 td = d[i];
      d[i] = d[b];
      d[b] = td;
      int ti = id[i];
      id[i] = id[b];
      id[b] = ti;
    }
    char o[80];
    int top = getenv("TOP") ? atoi(getenv("TOP")) : 12;
    printf("disc %s | %s lead %d (%ld layouts, %.1f s)%s%s\n", argv[2], argv[3], leader, N, cpu() - c0,
           play ? " PLAYED" : "", getenv("COND") ? " conditional on the auction" : "");
    for (int i = 0; i < n && i < top; i++) {
      show(d[i], o);
      double m = 0, q = 0;
      for (long x = 0; x < N; x++) {
        double y = (double)res[id[0]][x] - res[id[i]][x];
        m += y;
        q += y * y;
      }
      m /= N;
      q = sqrt((q / N - m * m) / N);
      printf("  %-9s %5.1f%%   behind %.1f +- %.1f\n", o, 100.0 * w[i] / N, 100 * m, 100 * q);
    }
  }
  return 0;
}
