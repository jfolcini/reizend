/*
 * Whole deals with an auction.
 *
 *   sim deals --n N   three players bid, the winner picks up the skat, declares and the hand is played out
 *   sim kontra --n N  the same deals; every line also says what the defenders held and whether they refused 18
 *     --ten CJ,H9,... --game H   one hand is dealt again and again, to each seat in turn, and only the deals are played
 *                                out in which somebody else ends up with this game against these ten cards
 *   sim tells --n N   how far does a hand bid, and what was behind it (no card play)
 *
 * Bidding model: for every possible skat (or a sample) the player looks up the best discard for every game with
 * the evaluator and takes the game with the best expected score among those worth at least the bid. He goes up to
 * the highest number at which the average over all skats still beats passing. Scores are tournament scores
 * (value + 50, or -2 x value - 50). Hand games and Schneider are left out.
 */
#include "cards.h"
#include "play.h"

static const int BASE[5] = {9, 10, 11, 12, 24};
static int BID[64], BIDS;
static void init_bids(void) {
  u8 is[400] = {0};
  is[23] = is[35] = is[46] = is[59] = 1;
  for (int g = 0; g < 4; g++)
    for (int v = 2 * BASE[g]; v <= 18 * BASE[g] && v <= 144; v += BASE[g]) is[v] = 1;
  for (int v = 48; v <= 144; v += 24) is[v] = 1;
  for (int v = 18; v < 400; v++)
    if (is[v]) BID[BIDS++] = v;
}
static int bid_index(int value) { /* largest bid not above value */
  int i = BIDS - 1;
  while (i >= 0 && BID[i] > value) i--;
  return i;
}

typedef struct {
  int game; /* 0..6 */
  int value;
  double p, score;
  u32 skat;
} Option;

static double score_of(double p, int v) { return p * (v + 50) - (1 - p) * (2 * v + 50); }

/* Best discard per game. Returns the number of options. */
static int options(u32 twelve, int fore, Option out[7]) {
  int n = 0;
  int n_jacks = POP(twelve & 0x80808080u);
  for (int g = 0; g < 5; g++) {
    if (g < 4 && n_jacks + POP(twelve >> (8 * g) & 0x7F) < 5) continue;
    if (g == 4 && n_jacks + POP(twelve & 0x40404040u) < 3) continue;
    Option *o = &out[n++];
    o->game = g;
    o->p = sigmoid((double)best_discard(twelve, g, fore, &o->skat));
    o->value = BASE[g] * (matadors(twelve, g) + 1);
    o->score = score_of(o->p, o->value);
  }
  u32 all = cards_to_bits(twelve, NULLGAME);
  float best[2] = {-1e9f, -1e9f};
  u32 pick[2] = {0, 0};
  for (u32 a = all; a; a &= a - 1)
    for (u32 b = a & (a - 1); b; b &= b - 1) {
      u32 d = (a & -a) | (b & -b);
      for (int open = 0; open < 2; open++) {
        float v = eval_null(all & ~d, fore, open);
        if (v > best[open]) best[open] = v, pick[open] = d;
      }
    }
  for (int open = 0; open < 2; open++) {
    Option *o = &out[n++];
    o->game = NULLGAME + open;
    o->p = sigmoid((double)best[open]);
    o->value = open ? 46 : 23;
    o->score = score_of(o->p, o->value);
    o->skat = bits_to_cards(pick[open], NULLGAME);
  }
  return n;
}

typedef struct {
  int limit;      /* highest bid worth saying, 0 = pass */
  double suit[4]; /* average chance per suit game */
  double use[7];  /* how often each game would be chosen at the limit */
} Plan;

#define PASS_VALUE 5.0 /* what passing is worth: now and then the others lose and one gets 40 */

static Plan make_plan(Rng *r, u32 ten, int fore, int skats) {
  Plan pl;
  memset(&pl, 0, sizeof pl);
  u32 rest = ~ten;
  static __thread Option opt[231][7];
  static __thread int cnt[231];
  double ev[64] = {0};
  u32 pairs[231];
  int m = 0;
  for (u32 a = rest; a; a &= a - 1)
    for (u32 b = a & (a - 1); b; b &= b - 1) pairs[m++] = (a & -a) | (b & -b);
  if (skats < m) {
    for (int i = 0; i < skats; i++) {
      int j = i + rng_below(r, m - i);
      u32 t = pairs[i];
      pairs[i] = pairs[j];
      pairs[j] = t;
    }
    m = skats;
  }
  for (int i = 0; i < m; i++) {
    cnt[i] = options(ten | pairs[i], fore, opt[i]);
    double at[64];
    for (int b = 0; b < BIDS; b++) at[b] = -1e9;
    for (int k = 0; k < cnt[i]; k++) {
      const Option *o = &opt[i][k];
      int b = bid_index(o->value);
      if (o->score > at[b]) at[b] = o->score;
      if (o->game < 4) pl.suit[o->game] += o->p / m;
    }
    double best = -1e9;
    for (int b = BIDS - 1; b >= 0; b--) {
      if (at[b] > best) best = at[b];
      /* nothing covers the bid: overbid, lost at the next multiple of the cheapest suit that gets there */
      ev[b] += best > -1e8 ? best : -2.0 * (BID[b] + 6) - 50;
    }
  }
  int lim = -1;
  for (int b = 0; b < BIDS; b++)
    if (ev[b] / m > PASS_VALUE) lim = b;
  if (lim < 0) {
    pl.limit = 0;
    return pl;
  }
  pl.limit = BID[lim];
  for (int i = 0; i < m; i++) {
    int pick = -1;
    for (int k = 0; k < cnt[i]; k++)
      if (opt[i][k].value >= pl.limit && (pick < 0 || opt[i][k].score > opt[i][pick].score)) pick = k;
    if (pick >= 0) pl.use[opt[i][pick].game] += 1.0 / m;
  }
  return pl;
}

static int next_bid(int v) {
  for (int i = 0; i < BIDS; i++)
    if (BID[i] > v) return BID[i];
  return 999;
}

typedef struct {
  u64 seed;
  int skats;
  Skill skill;
  Solver *s[MAX_THREADS];
  int defenders; /* also write down what the defenders held */
  u32 ten;       /* the hand that is always dealt, or 0 */
  int game;      /* with it: the only game to play out */
  FILE *out;
  pthread_mutex_t lock;
} Sim;

static void item_deal(void *ctx, int th, long i) {
  Sim *e = ctx;
  Rng r = rng_for(e->seed, i);
  u32 h[3], left = ~e->ten;
  int mine = e->ten ? (int)(i % 3) : -1;
  for (int p = 0; p < 3; p++) h[p] = p == mine ? e->ten : rng_subset(&r, left, 10), left &= ~h[p];
  int lim[3] = {0}; /* forehand, middlehand, rearhand */
  for (int p = 0; p < 3; p++) lim[p] = make_plan(&r, h[p], p == 0, e->skats).limit;
  int who, bid;
  if (lim[1] == 0)
    who = 0, bid = 0;
  else if (lim[0] >= lim[1])
    who = 0, bid = lim[1];
  else
    who = 1, bid = next_bid(lim[0]);
  if (lim[2] >= next_bid(bid)) {
    if (lim[who] >= lim[2])
      bid = lim[2];
    else
      bid = next_bid(lim[who] > bid ? lim[who] : bid), who = 2;
  }
  char line[256];
  if (bid == 0) {
    if (lim[0] == 0) {
      if (e->ten) return;
      snprintf(line, sizeof line, "deal,%ld,-1,0,0,0,0,0,0,%d,%d,%d,0,0,0\n", i, lim[0], lim[1], lim[2]);
      pthread_mutex_lock(&e->lock);
      fputs(line, e->out);
      pthread_mutex_unlock(&e->lock);
      return;
    }
    bid = 18;
  }
  Option o[7];
  u32 twelve = h[who] | left;
  int n = options(twelve, who == 0, o), pick = -1;
  for (int k = 0; k < n; k++)
    if (o[k].value >= bid && (pick < 0 || o[k].score > o[pick].score)) pick = k;
  int over = pick < 0;
  if (over)
    for (int k = 0; k < n; k++)
      if (pick < 0 || o[k].score > o[pick].score) pick = k;
  const Option *c = &o[pick];
  int g = rule_game(c->game);
  if (e->ten && (who == mine || c->game != e->game)) return;
  /* players in order of play after the declarer */
  u32 hands[3] = {twelve & ~c->skat, h[(who + 1) % 3], h[(who + 2) % 3]};
  Table t;
  table_init(&t, g, hands, c->skat, (3 - who) % 3);
  t.open = c->game == OPEN_NULL;
  int win = over ? 0 : play_out(e->s[th], &t, &e->skill, play_seed(e->seed, i));
  int len = snprintf(line, sizeof line, "deal,%ld,%d,%d,%d,%d,%.4f,%d,%d,%d,%d,%d,%u,%u,%d", i, who, c->game, c->value,
                     bid, c->p, win, over, lim[0], lim[1], lim[2], twelve & ~c->skat, c->skat, t.first);
  if (e->defenders) {
    /* Forehand and middlehand speak about 18 first. Rearhand does so only if middlehand has passed. */
    const int refused[3] = {lim[0] < 18, lim[1] < 18, lim[2] < 18 && lim[1] < 18};
    int a = (who + 1) % 3, b = (who + 2) % 3;
    len += snprintf(line + len, sizeof line - (size_t)len, ",%u,%d,%u,%d", h[a], refused[a], h[b], refused[b]);
  }
  snprintf(line + len, sizeof line - (size_t)len, "\n");
  pthread_mutex_lock(&e->lock);
  fputs(line, e->out);
  pthread_mutex_unlock(&e->lock);
}

static void item_tell(void *ctx, int th, long i) {
  Sim *e = ctx;
  (void)th;
  Rng r = rng_for(e->seed, i);
  u32 ten = rng_subset(&r, 0xFFFFFFFFu, 10);
  int seat = (int)(i % 3);
  Plan p = make_plan(&r, ten, seat == 0, e->skats);
  int suit = 0, game = 0;
  for (int s = 1; s < 4; s++)
    if (p.suit[s] > p.suit[suit]) suit = s;
  for (int g = 1; g < 7; g++)
    if (p.use[g] > p.use[game]) game = g;
  char line[256];
  int len = 0, longest = 0;
  for (int s = 0; s < 4; s++) {
    int k = POP(ten >> (8 * s) & 0x7F);
    if (k >= len) len = k, longest = s;
  }
  snprintf(line, sizeof line, "tell,%ld,%d,%d,%d,%d,%d,%.3f,%.3f,%d,%.3f\n", i, seat, p.limit, suit,
           p.limit ? game : -1, longest, p.suit[suit], p.limit ? p.use[game] : 0, POP(ten & 0x80808080u), p.use[suit]);
  pthread_mutex_lock(&e->lock);
  fputs(line, e->out);
  pthread_mutex_unlock(&e->lock);
}

int main(int argc, char **argv) {
  if (argc < 2) return fprintf(stderr, "usage: sim deals|kontra|tells --n N --out file.csv\n"), 1;
  int threads = arg_threads(argc, argv, 2);
  Sim e = {0};
  init_bids();
  e.seed = arg_seed(argc, argv, 9);
  e.skats = (int)arg_int(argc, argv, "--skats", 231);
  e.skill = SKILL_DEFAULT;
  e.out = stdout;
  pthread_mutex_init(&e.lock, NULL);
  if (weights_load(arg_str(argc, argv, "--weights", "lab/weights.txt"))) return fprintf(stderr, "no weights\n"), 1;
  const char *out = arg_str(argc, argv, "--out", NULL);
  if (out) e.out = fopen(out, "w");
  if (!e.out) return fprintf(stderr, "cannot write %s\n", out), 1;
  setvbuf(e.out, NULL, _IOLBF, 0);
  for (int i = 0; i < threads; i++) e.s[i] = solver_new(14);
  long n = arg_int(argc, argv, "--n", 100);
  double t0 = now(), c0 = cpu();
  e.defenders = !strcmp(argv[1], "kontra");
  const char *ten = arg_str(argc, argv, "--ten", NULL);
  if (ten) e.ten = parse_cards(ten, 10), e.game = parse_game(arg_str(argc, argv, "--game", "C"));
  int deals = e.defenders || !strcmp(argv[1], "deals");
  parallel(n, threads, deals ? 2 : 32, deals ? item_deal : item_tell, &e);
  fprintf(stderr, "%s: %ld items, %.0f s, %.0f s CPU\n", argv[1], n, now() - t0, cpu() - c0);
  if (out) fclose(e.out);
  for (int i = 0; i < threads; i++) solver_free(e.s[i]);
  return 0;
}
