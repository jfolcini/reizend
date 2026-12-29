/*
 * Random declarer hands with an open-card result, for fitting the evaluator.
 *
 *   gen --kind suit|grand|null|open --n 100000 --seed 1 --weights lab/weights.txt --out file.bin
 *
 * With --play 1 the game is played out by the sampling players of play.h; `win` is then the played result and `extra`
 * the open-card one.
 *
 * A hand is drawn at random, twelve cards at a time. The current evaluator picks the game and the discard, with
 * some noise so that second-best choices are seen as well, and hopeless hands are mostly skipped.
 */
#include "play.h"

typedef struct {
  int kind, play, width;
  Skill skill;
  u64 seed;
  double temp, accept;
  Sample *out;
  Solver *solver[MAX_THREADS];
} Gen;

static float pick_discard(Rng *r, u32 twelve, int game, int fore, double temp, u32 *skat, float *best) {
  int g = rule_game(game);
  u32 all = cards_to_bits(twelve, g);
  float v[66] = {0};
  u32 d[66];
  int n = 0;
  *best = -1e9f;
  for (u32 a = all; a; a &= a - 1)
    for (u32 b = a & (a - 1); b; b &= b - 1) {
      d[n] = (a & -a) | (b & -b);
      v[n] = game == OPEN_NULL ? eval_null(all & ~d[n], fore, 1) : eval_bits(all & ~d[n], d[n], g, fore);
      if (v[n] > *best) *best = v[n];
      n++;
    }
  double sum = 0, w[66];
  for (int i = 0; i < n; i++) sum += w[i] = exp((double)(v[i] - *best) / temp);
  double x = rng_unit(r) * sum;
  int k = 0;
  while (k < n - 1 && (x -= w[k]) > 0) k++;
  *skat = bits_to_cards(d[k], g);
  return v[k];
}

static void gen_item(void *ctx, int t, long i) {
  Gen *g = ctx;
  Rng r = rng_for(g->seed, i);
  Sample s;
  for (;;) {
    u32 twelve = rng_subset(&r, 0xFFFFFFFFu, 12);
    int leader = rng_below(&r, 3), fore = leader == 0;
    int game = g->kind;
    float logit, best = -1e9f;
    u32 skat = 0;
    if (g->kind == 0) {
      float bv = -1e9f;
      for (int k = 0; k < 4; k++) {
        float b;
        u32 sk;
        float v = pick_discard(&r, twelve, k, fore, g->temp, &sk, &b);
        float noisy = b + 0.5f * (float)rng_unit(&r);
        if (noisy > bv) bv = noisy, best = b, game = k, skat = sk, logit = v;
      }
    } else
      logit = pick_discard(&r, twelve, game, fore, g->temp, &skat, &best);
    (void)logit;
    double keep = sigmoid(1.3 * ((double)best + g->accept));
    if (rng_unit(&r) > keep) continue;
    s.ten = twelve & ~skat;
    s.skat = skat;
    s.game = (u8)game;
    s.leader = (u8)leader;
    s.extra = 0;
    break;
  }
  int rg = rule_game(s.game);
  Pos p = {{cards_to_bits(s.ten, rg), 0, 0}, s.leader, 0, {0, 0}};
  deal_rest(&r, s.ten | s.skat, p.h, rg);
  Solver *sv = g->solver[t];
  solver_width(sv, g->width);
  solver_layout(sv, rg, &p);
  if (rg == NULLGAME)
    s.win = (u8)solve_null(sv, &p);
  else {
    int need = 61 - card_points(s.skat);
    s.win = solve_bound(sv, &p, need) >= need;
  }
  if (g->play) {
    s.extra = s.win;
    u32 h[3] = {s.ten, bits_to_cards(p.h[1], rg), bits_to_cards(p.h[2], rg)};
    Table tb;
    table_init(&tb, rg, h, s.skat, s.leader);
    tb.open = s.game == OPEN_NULL;
    s.win = (u8)play_out(sv, &tb, &g->skill, play_seed(g->seed, i));
  }
  g->out[i] = s;
}

int main(int argc, char **argv) {
  const char *kind = arg_str(argc, argv, "--kind", "suit");
  Gen g = {0};
  g.kind = !strcmp(kind, "suit") ? 0 : !strcmp(kind, "grand") ? 4 : !strcmp(kind, "null") ? 5 : 6;
  long n = arg_int(argc, argv, "--n", 20000);
  int threads = arg_threads(argc, argv, 2);
  g.seed = arg_seed(argc, argv, 1);
  g.temp = arg_num(argc, argv, "--temp", 0.7);
  g.accept = arg_num(argc, argv, "--accept", 1.0);
  if (weights_load(arg_str(argc, argv, "--weights", "lab/weights.txt"))) return fprintf(stderr, "no weights\n"), 1;
  /* Before the work, not after it: a wrong path should show at once. */
  const char *out = arg_str(argc, argv, "--out", NULL);
  FILE *f = out ? fopen(out, "wb") : NULL;
  if (out && !f) return fprintf(stderr, "cannot write %s\n", out), 1;
  g.out = calloc((size_t)n, sizeof(Sample));
  g.play = (int)arg_int(argc, argv, "--play", 0);
  g.width = arg_int(argc, argv, "--exact", 0) ? WIDTH_EXACT : WIDTH_WIDE; /* for the open-card result */
  g.skill = SKILL_DEFAULT;
  for (int i = 0; i < threads; i++)
    g.solver[i] = solver_new((int)arg_int(argc, argv, "--tt", g.width == WIDTH_EXACT ? 17 : 14));
  double t0 = now(), c0 = cpu();
  parallel(n, threads, g.play ? 4 : 64, gen_item, &g);
  double dt = now() - t0, dc = cpu() - c0;
  u64 nodes = 0;
  long win = 0, open = 0;
  for (int i = 0; i < threads; i++) nodes += solver_nodes(g.solver[i]);
  for (long i = 0; i < n; i++) win += g.out[i].win, open += g.out[i].extra;
  if (g.play) fprintf(stderr, "open cards %.3f, played %.3f; ", share(open, n), share(win, n));
  fprintf(stderr, "%s: %ld deals, declarer wins %.3f, %.1f s, %.3f ms CPU per deal, %.0f nodes per deal\n", kind, n,
          share(win, n), dt, dc / (double)n * 1e3, (double)nodes / (double)n);
  if (f) {
    fwrite(g.out, sizeof(Sample), (size_t)n, f);
    fclose(f);
  }
  for (int i = 0; i < threads; i++) solver_free(g.solver[i]);
  free(g.out);
  return 0;
}
