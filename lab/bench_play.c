/* Speed and plausibility of the playing model on hands somebody would play. */
#include "play.h"

typedef struct {
  Sample *in;
  Skill k;
  u64 seed;
  Solver *s[MAX_THREADS];
} Job;
static void item(void *ctx, int th, long i) {
  Job *j = ctx;
  Sample *a = &j->in[i];
  Rng r = rng_for(j->seed, i);
  u32 rest = ~(a->ten | a->skat);
  u32 h[3] = {a->ten, 0, 0};
  h[1] = rng_subset(&r, rest, 10);
  h[2] = rest & ~h[1];
  Table t;
  int g = rule_game(a->game);
  table_init(&t, g, h, a->skat, a->leader);
  t.open = a->game == OPEN_NULL;
  Pos p = t.pos;
  solver_width(j->s[th], WIDTH_EXACT);
  solver_layout(j->s[th], g, &p);
  int need = 61 - card_points(a->skat);
  a->extra = (u8)(g == NULLGAME ? solve_null(j->s[th], &p) : solve_bound(j->s[th], &p, need) >= need);
  a->win = (u8)play_out(j->s[th], &t, &j->k, play_seed(j->seed, i));
}
int main(int argc, char **argv) {
  long n = arg_int(argc, argv, "--n", 200);
  int th = arg_threads(argc, argv, 1);
  if (weights_load(arg_str(argc, argv, "--weights", "lab/weights.txt"))) return 1;
  FILE *f = fopen(arg_str(argc, argv, "--in", ""), "rb");
  if (!f) return fprintf(stderr, "no input\n"), 1;
  Job j = {0};
  j.in = calloc((size_t)n, sizeof(Sample));
  n = (long)fread(j.in, sizeof(Sample), (size_t)n, f);
  fclose(f);
  j.k = SKILL_DEFAULT;
  j.k.layouts = (int)arg_int(argc, argv, "--layouts", j.k.layouts);
  j.k.candidates = (int)arg_int(argc, argv, "--candidates", j.k.candidates);
  if (arg_int(argc, argv, "--exact", 0)) j.k.width = WIDTH_EXACT;
  j.seed = arg_seed(argc, argv, 1);
  for (int i = 0; i < th; i++) j.s[i] = solver_new((int)arg_int(argc, argv, "--tt", 17));
  double c0 = cpu();
  parallel(n, th, 4, item, &j);
  double dc = cpu() - c0;
  long w = 0, o = 0, both = 0;
  for (long i = 0; i < n; i++) w += j.in[i].win, o += j.in[i].extra, both += j.in[i].win && j.in[i].extra;
  printf("%ld games: played %.3f, open cards %.3f, both %.3f, %.1f ms CPU per game\n", n, share(w, n), share(o, n),
         share(both, n), dc / (double)n * 1e3);
  for (int i = 0; i < th; i++) solver_free(j.s[i]);
  free(j.in);
  return 0;
}
