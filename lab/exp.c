/*
 * The experiments behind the tables in data/lab. Every item writes one CSV line; lab/tables.py adds them up.
 *
 *   exp hands   --n N     suit games by dealt trumps (4..9) and side aces (0..3), N deals per cell
 *   exp grands  --n N     Grand by dealt jacks (1..4), aces (0..4) and forehand / not
 *   exp weakgrands --n N  Grand with only three or four jacks and aces together, the hands that are hard to judge
 *   exp suitlead --n N    opening lead against a suit game: longest or shortest side suit
 *   exp trumplead --n N   opening lead: trump or side suit
 *   exp cardlead --n N    opening lead: ace, ten, picture, dud from length, dud from a short suit, singleton
 *   exp drawing --n N     declarer on lead: trump or side ace first
 *   exp grandlead --n N   opening lead against a Grand: ace or something else
 *   exp leave   --n N     a suit whose ace and ten are gone: go on or switch
 *   exp void    --n N     discard: empty a suit or two single cards
 *   exp ten     --n N     discard: a badly protected ten away or kept
 *   exp seats   --n N     the same hands with the declarer in forehand, rearhand and middlehand (--kind
 * suit|grand|null) exp strength --n N    does more thinking change the win rate? (24 layouts, wider search, for either
 * side)
 *
 * hands and grands with --noplay 1 write the dealt ten cards and the result of the discard as binary records
 * instead of playing; tables.py uses such a large sample to sharpen the averages.
 *
 * With --open N2 the experiments that compare two cards or two discards are also run on N2 further deals with
 * open cards after the forced choice (lines marked "open").
 */
#include "play.h"

typedef struct {
  u64 seed;
  long per;
  Skill skill;
  Solver *play[MAX_THREADS], *open[MAX_THREADS];
  FILE *out;
  pthread_mutex_t lock;
  int openmode, noplay, kind;
  long only; /* a single item, for debugging */
  int dry;   /* suitlead, void, ten: print the choices instead of playing (same deals) */
} Exp;

static __thread char LINE[512];
#define EMIT(e, ...)                          \
  do {                                        \
    snprintf(LINE, sizeof LINE, __VA_ARGS__); \
    pthread_mutex_lock(&(e)->lock);           \
    fputs(LINE, (e)->out);                    \
    pthread_mutex_unlock(&(e)->lock);         \
  } while (0)

static inline u32 cls_mask(int c, int game) {
  if (c == 4) return game < 4 ? 0xFFE00000u : 0xF0000000u;
  if (game < 4 && c == 3) return 0;
  return 0x7Fu << (7 * c);
}

/* Open cards: does the declarer win if the player to move has to choose from `only`? */
static int open_result(Solver *s, const Table *t, u32 only) {
  int me = pos_turn(&t->pos), g = t->game;
  int need = 61 - t->taken - bits_points(t->skat);
  u32 m = pos_moves(&t->pos, g);
  if (only) m = (m & only) ? m & only : pos_legal(&t->pos, g) & only;
  solver_layout(s, g, &t->pos);
  for (; m; m &= m - 1) {
    Pos q = t->pos;
    int got = pos_play(&q, LOW(m), g);
    int good = g == NULLGAME ? (got ? 0 : solve_null(s, &q)) : got + solve_bound(s, &q, need - got) >= need;
    if ((me == 0) == good) return good;
  }
  return me != 0;
}

/* Plays the deal out after choosing the next card from `only` (0 = free choice). Returns 1 if the declarer wins. */
static int forced_result(Exp *e, int th, const Table *start, u32 only, u64 seed, int *card) {
  Table t = *start;
  if (e->openmode) return open_result(e->open[th], &t, only);
  Rng r = rng_for(seed, 1000 + POP(t.played));
  int c = choose_card(e->play[th], &t, &e->skill, &r, only, NULL);
  if (card) *card = c;
  table_play(&t, c);
  return play_out(e->play[th], &t, &e->skill, seed);
}

/* A deal in which the declarer has picked up, put away the best two cards and holds a game with an estimated
 * chance between lo and hi. game -1: best suit. */
static double declared(Rng *r, int game, int leader, double lo, double hi, u32 h[3], u32 *skat, int *g) {
  for (;;) {
    u32 twelve = rng_subset(r, 0xFFFFFFFFu, 12), sk = 0, best_sk = 0;
    float best = -1e9f;
    int pick = game;
    for (int k = game < 0 ? 0 : game; k <= (game < 0 ? 3 : game); k++) {
      float v = best_discard(twelve, k, leader == 0, &sk);
      if (v > best) best = v, pick = k, best_sk = sk;
    }
    double p = sigmoid(best);
    if (p < lo || p > hi) continue;
    u32 rest = ~twelve;
    h[0] = twelve & ~best_sk;
    h[1] = rng_subset(r, rest, 10);
    h[2] = rest & ~h[1];
    *skat = best_sk;
    *g = pick;
    return p;
  }
}
#define LO 0.55
#define HI 0.98

/* ---- hands and Grands ------------------------------------------------------------------------- */

static void play_dealt(Exp *e, int th, Rng *r, u32 ten, int game, int leader, long item, const char *tag) {
  u32 rest = ~ten, sk0 = rng_subset(r, rest, 2), twelve = ten | sk0, sk;
  float v = best_discard(twelve, game, leader == 0, &sk);
  if (e->noplay) {
    Sample a = {twelve & ~sk, sk, (u8)game, (u8)leader, 0, 0};
    pthread_mutex_lock(&e->lock);
    fwrite(&ten, sizeof ten, 1, e->out);
    fwrite(&a, sizeof a, 1, e->out);
    pthread_mutex_unlock(&e->lock);
    return;
  }
  rest = ~twelve;
  u32 h[3] = {twelve & ~sk, rng_subset(r, rest, 10), 0};
  h[2] = rest & ~h[1];
  Table t;
  table_init(&t, game, h, sk, leader);
  int open = open_result(e->open[th], &t, 0);
  int win = play_out(e->play[th], &t, &e->skill, e->seed * 1000003ull + item);
  EMIT(e, "%s,%ld,%u,%u,%u,%u,%d,%d,%d,%d,%.4f\n", tag, item, ten, sk0, h[0], sk, game, leader, win, open, sigmoid(v));
}

static void item_hands(void *ctx, int th, long i) {
  Exp *e = ctx;
  int cell = (int)(i / e->per), trumps = 4 + cell / 4, aces = cell % 4;
  if (trumps + aces > 10) return; /* there is no such hand */
  Rng r = rng_for(e->seed, i);
  int game = 3; /* clubs; by symmetry the result holds for every suit */
  u32 T = 0xFF000000u | 0x80808080u, A = 0x00404040u, rest = ~(T | A);
  u32 ten = rng_subset(&r, T, trumps) | rng_subset(&r, A, aces) | rng_subset(&r, rest, 10 - trumps - aces);
  play_dealt(e, th, &r, ten, game, (int)(i % 3), i, "suit");
}
static void play_grand(Exp *e, int th, long i, int jacks, int aces) {
  Rng r = rng_for(e->seed, i);
  u32 J = 0x80808080u, A = 0x40404040u, rest = ~(J | A);
  u32 ten = rng_subset(&r, J, jacks) | rng_subset(&r, A, aces) | rng_subset(&r, rest, 10 - jacks - aces);
  /* half of the deals from forehand */
  int leader = i % 2 ? 0 : 1 + (int)((i / 2) % 2);
  play_dealt(e, th, &r, ten, GRAND, leader, i, "grand");
}
static void item_grands(void *ctx, int th, long i) {
  Exp *e = ctx;
  int cell = (int)(i / e->per), jacks = 1 + cell / 5, aces = cell % 5;
  if (jacks + aces < 3) return; /* nobody plays these */
  play_grand(e, th, i, jacks, aces);
}
/* Grands at the edge of what anybody would play. The evaluator needs many of them, because this is where bids are
 * decided. */
static void item_weakgrands(void *ctx, int th, long i) {
  static const int CELL[6][2] = {{3, 0}, {2, 1}, {1, 2}, {4, 0}, {3, 1}, {2, 2}};
  Exp *e = ctx;
  const int *c = CELL[i / e->per];
  play_grand(e, th, i, c[0], c[1]);
}

/* ---- opening leads ---------------------------------------------------------------------------- */

static void item_suitlead(void *ctx, int th, long i) {
  Exp *e = ctx;
  int leader = 1 + (int)(i & 1); /* 1: partner next, declarer last. 2: declarer next */
  for (u64 k = 0;; k++) {
    Rng r = rng_for(e->seed, (u64)i << 20 | k);
    u32 h[3], sk;
    int g;
    double p = declared(&r, -1, leader, LO, HI, h, &sk, &g);
    Table t;
    table_init(&t, g, h, sk, leader);
    int len[3], hi = 0, lo = 99;
    for (int c = 0; c < 3; c++) {
      len[c] = POP(t.pos.h[leader] & cls_mask(c, g));
      if (len[c] > hi) hi = len[c];
      if (len[c] && len[c] < lo) lo = len[c];
    }
    if (hi < 3 || lo > 2) continue;
    /* with two suits of the same length one of them at random */
    int a = rng_below(&r, 3), b = rng_below(&r, 3);
    while (len[a] != hi) a = (a + 1) % 3;
    while (len[b] != lo) b = (b + 1) % 3;
    if (e->dry) {
      EMIT(e, "holding,%s,%ld,%u,%u\n", e->openmode ? "open" : "play", i, t.pos.h[leader] >> (7 * a) & 127,
           t.pos.h[leader] >> (7 * b) & 127);
      return;
    }
    u64 seed = e->seed * 1000003ull + i;
    int w1 = forced_result(e, th, &t, cls_mask(a, g), seed, NULL);
    int w2 = forced_result(e, th, &t, cls_mask(b, g), seed, NULL);
    EMIT(e, "suitlead,%s,%ld,%d,%d,%d,%d,%d,%.4f\n", e->openmode ? "open" : "play", i, leader, hi, lo, w1, w2, p);
    return;
  }
}

static void item_trumplead(void *ctx, int th, long i) {
  Exp *e = ctx;
  int leader = 1 + (int)(i & 1);
  for (u64 k = 0;; k++) {
    Rng r = rng_for(e->seed, (u64)i << 20 | k);
    u32 h[3], sk;
    int g;
    double p = declared(&r, -1, leader, LO, HI, h, &sk, &g);
    Table t;
    table_init(&t, g, h, sk, leader);
    u32 T = cls_mask(4, g);
    int n = POP(t.pos.h[leader] & T), mine = POP(t.pos.h[0] & T);
    if (!n || n == 10) continue;
    u64 seed = e->seed * 1000003ull + i;
    int w1 = forced_result(e, th, &t, T, seed, NULL);
    int w2 = forced_result(e, th, &t, ~T, seed, NULL);
    EMIT(e, "trumplead,%s,%ld,%d,%d,%d,%d,%d,%.4f\n", e->openmode ? "open" : "play", i, leader, n, mine, w1, w2, p);
    return;
  }
}

/* Kinds of opening leads. */
enum { K_ACE, K_TEN, K_PICT, K_DUD_LONG, K_DUD_SHORT, K_SINGLE, KINDS };
static void lead_kinds(u32 hand, int g, u32 set[KINDS]) {
  memset(set, 0, sizeof(u32) * KINDS);
  for (int c = 0; c < 3; c++) {
    u32 s = hand & cls_mask(c, g);
    int n = POP(s);
    if (!n) continue;
    set[K_ACE] |= s & M_A;
    if (n == 1) {
      set[K_SINGLE] |= s & ~M_A;
      continue;
    }
    if (!(s & M_A)) set[K_TEN] |= s & M_T;
    set[K_PICT] |= s & (M_K | M_Q);
    u32 dud = s & ~(M_A | M_T | M_K | M_Q);
    set[n >= 3 ? K_DUD_LONG : K_DUD_SHORT] |= dud;
  }
}
static void item_cardlead(void *ctx, int th, long i) {
  Exp *e = ctx;
  int leader = 1 + (int)(i & 1);
  for (u64 k = 0;; k++) {
    Rng r = rng_for(e->seed, (u64)i << 20 | k);
    u32 h[3], sk, set[KINDS];
    int g;
    double p = declared(&r, -1, leader, LO, HI, h, &sk, &g);
    Table t;
    table_init(&t, g, h, sk, leader);
    lead_kinds(t.pos.h[leader], g, set);
    int have[KINDS], n = 0;
    for (int c = 0; c < KINDS; c++)
      if (set[c]) have[n++] = c;
    if (n < 2) continue;
    u64 seed = e->seed * 1000003ull + i;
    int res[KINDS];
    for (int c = 0; c < KINDS; c++) res[c] = -1;
    if (e->openmode) {
      for (int c = 0; c < n; c++) res[have[c]] = forced_result(e, th, &t, set[have[c]], seed, NULL);
    } else {
      /* two of the available kinds per deal */
      int a = rng_below(&r, n), b = rng_below(&r, n - 1);
      if (b >= a) b++;
      res[have[a]] = forced_result(e, th, &t, set[have[a]], seed, NULL);
      res[have[b]] = forced_result(e, th, &t, set[have[b]], seed, NULL);
    }
    EMIT(e, "cardlead,%s,%ld,%d,%d,%d,%d,%d,%d,%d,%.4f\n", e->openmode ? "open" : "play", i, leader, res[0], res[1],
         res[2], res[3], res[4], res[5], p);
    return;
  }
}

static void item_drawing(void *ctx, int th, long i) {
  Exp *e = ctx;
  int want = 5 + (int)(i % 3); /* 5, 6, 7 or more trumps */
  for (u64 k = 0;; k++) {
    Rng r = rng_for(e->seed, (u64)i << 20 | k);
    u32 h[3], sk;
    int g;
    double p = declared(&r, -1, 0, LO, HI, h, &sk, &g);
    Table t;
    table_init(&t, g, h, sk, 0);
    u32 mine = t.pos.h[0], T = cls_mask(4, g), aces = mine & M_A & ~T;
    int n = POP(mine & T);
    if ((want == 7 ? n < 7 : n != want) || !aces) continue;
    int jacks = mine >> 28;
    u64 seed = e->seed * 1000003ull + i;
    int w1 = forced_result(e, th, &t, T, seed, NULL);
    int w2 = forced_result(e, th, &t, aces, seed, NULL);
    EMIT(e, "drawing,%s,%ld,%d,%d,%d,%d,%d,%.4f\n", e->openmode ? "open" : "play", i, n, jacks, POP(aces), w1, w2, p);
    return;
  }
}

static void item_grandlead(void *ctx, int th, long i) {
  Exp *e = ctx;
  int leader = 1 + (int)(i & 1);
  for (u64 k = 0;; k++) {
    Rng r = rng_for(e->seed, (u64)i << 20 | k);
    u32 h[3], sk;
    int g;
    double p = declared(&r, GRAND, leader, LO, HI, h, &sk, &g);
    Table t;
    table_init(&t, g, h, sk, leader);
    u32 mine = t.pos.h[leader], aces = mine & M_A, other = mine & ~M_A & ~cls_mask(4, g);
    if (!aces || !other) continue;
    u64 seed = e->seed * 1000003ull + i;
    int w1 = forced_result(e, th, &t, aces, seed, NULL);
    int w2 = forced_result(e, th, &t, other, seed, NULL);
    EMIT(e, "grandlead,%s,%ld,%d,%d,%d,%d,%.4f\n", e->openmode ? "open" : "play", i, leader, POP(aces), w1, w2, p);
    return;
  }
}

/* A defender is on lead, ace and ten of one of his suits are gone, and he also has a suit where they are not. */
static void item_leave(void *ctx, int th, long i) {
  Exp *e = ctx;
  for (u64 k = 0;; k++) {
    Rng r = rng_for(e->seed, (u64)i << 20 | k);
    u32 h[3], sk;
    int g, leader = rng_below(&r, 3);
    double p = declared(&r, -1, leader, LO, HI, h, &sk, &g);
    Table t;
    table_init(&t, g, h, sk, leader);
    u64 seed = (e->seed * 1000003ull + i) * 64 + k;
    Skill quick = e->skill;
    quick.first = 5;
    quick.layouts = 8;
    while (table_result(&t) < 0) {
      int me = pos_turn(&t.pos);
      if (t.pos.n == 0 && me != 0 && POP(t.pos.h[me]) >= 3) {
        u32 gone = 0, fresh = 0, mine = t.pos.h[me];
        for (int c = 0; c < 3; c++) {
          u32 cl = cls_mask(c, g), seen = t.played & cl;
          if ((seen & M_A) && (seen & M_T))
            gone |= mine & cl;
          else
            fresh |= mine & cl;
        }
        if (gone && fresh) {
          int c = LOW(gone) / 7;
          gone &= cls_mask(c, g);
          int decl_void = t.voids[0] >> c & 1;
          int next = pos_turn(&t.pos) % 3 == 2; /* the declarer plays next */
          int w1 = forced_result(e, th, &t, gone, seed, NULL);
          int w2 = forced_result(e, th, &t, fresh, seed, NULL);
          EMIT(e, "leave,play,%ld,%d,%d,%d,%d,%d,%.4f\n", i, POP(t.played) / 3 + 1, decl_void, next, w1, w2, p);
          return;
        }
      }
      Rng q = rng_for(seed, 1000 + POP(t.played));
      table_play(&t, choose_card(e->play[th], &t, &quick, &q, 0, NULL));
    }
  }
}

/* ---- discards --------------------------------------------------------------------------------- */

static int after_discard(Exp *e, int th, u32 twelve, u32 sk, const u32 opp[2], int g, int leader, u64 seed) {
  u32 h[3] = {twelve & ~sk, opp[0], opp[1]};
  Table t;
  table_init(&t, g, h, sk, leader);
  return e->openmode ? open_result(e->open[th], &t, 0) : play_out(e->play[th], &t, &e->skill, seed);
}

/* NOLINTNEXTLINE(readability-function-cognitive-complexity): two experiments that differ in one condition */
static void item_discard(Exp *e, int th, long i, int ten_test) {
  int leader = (int)(i % 3);
  for (u64 k = 0;; k++) {
    Rng r = rng_for(e->seed, (u64)i << 20 | k);
    u32 h[3], sk;
    int g;
    double p = declared(&r, -1, leader, LO, HI, h, &sk, &g);
    u32 twelve = h[0] | sk, all = cards_to_bits(twelve, g), T = cls_mask(4, g);
    u32 tens = 0;
    for (int c = 0; c < 3; c++) {
      u32 s = all & cls_mask(c, g);
      if ((s & M_T) && !(s & M_A) && POP(s) <= 2) tens |= s & M_T;
    }
    if (ten_test && !tens) continue;
    /* best discard of either kind according to the evaluator */
    float best[2] = {-1e9f, -1e9f};
    u32 pick[2] = {0, 0};
    for (u32 a = all; a; a &= a - 1)
      for (u32 b = a & (a - 1); b; b &= b - 1) {
        u32 d = (a & -a) | (b & -b);
        if (d & T) continue;
        int kind;
        if (ten_test)
          kind = (d & tens) ? 0 : 1;
        else {
          if (d & M_A) continue;
          int ca = LOW(a) / 7, cb = LOW(b) / 7;
          if (ca == cb) {
            if (POP(all & cls_mask(ca, g)) != 2) continue;
            kind = 0; /* both cards of a two-card suit: void */
          } else {
            /* one card from each of two suits, neither of which becomes void */
            if (POP(all & cls_mask(ca, g)) < 2 || POP(all & cls_mask(cb, g)) < 2) continue;
            kind = 1;
          }
        }
        float v = eval_bits(all & ~d, d, g, leader == 0);
        if (v > best[kind]) best[kind] = v, pick[kind] = d;
      }
    if (!pick[0] || !pick[1]) continue;
    if (e->dry) {
      EMIT(e, "%s,%s,%ld,%d,%d,%u,%u,%u\n", ten_test ? "ten" : "void", e->openmode ? "open" : "play", i, g, leader,
           twelve, bits_to_cards(pick[0], g), bits_to_cards(pick[1], g));
      return;
    }
    u64 seed = e->seed * 1000003ull + i;
    int w1 = after_discard(e, th, twelve, bits_to_cards(pick[0], g), &h[1], g, leader, seed);
    int w2 = after_discard(e, th, twelve, bits_to_cards(pick[1], g), &h[1], g, leader, seed);
    int bare = ten_test ? POP(all & (0x7Fu << (7 * (LOW(pick[0] & tens) / 7)))) : 0;
    EMIT(e, "%s,%s,%ld,%d,%d,%d,%d,%d,%d,%.4f,%.4f,%.4f\n", ten_test ? "ten" : "void", e->openmode ? "open" : "play", i,
         leader, bare, bits_points(pick[0]), bits_points(pick[1]), w1, w2, p, sigmoid(best[0]), sigmoid(best[1]));
    return;
  }
}
static void item_void(void *ctx, int th, long i) { item_discard(ctx, th, i, 0); }
static void item_ten(void *ctx, int th, long i) { item_discard(ctx, th, i, 1); }

/* Items are visited in a scattered order, so that an unfinished run is already a fair sample, and items found in an
 * existing output file are skipped, so that a run can be continued. */
typedef struct {
  Exp *e;
  ItemFn fn;
  long n;
  u8 *done;
} Run;
static void run_item(void *ctx, int th, long j) {
  Run *r = ctx;
  long i = (long)(((u64)j * 7919 + 13) % (u64)r->n);
  if (!r->done[i] && (r->e->only < 0 || r->e->only == i)) r->fn(r->e, th, i);
}
static long run_all(Exp *e, ItemFn fn, long n, int threads, int chunk, const char *path, const char *name,
                    const char *mode) {
  Run r = {e, fn, n, calloc(n, 1)};
  long skipped = 0;
  FILE *f = path ? fopen(path, "r") : NULL;
  if (f && !e->noplay) {
    char line[512], tag[64];
    while (fgets(line, sizeof line, f)) {
      long i = -1;
      if (mode) {
        if (sscanf(line, "%*[^,],%63[^,],%ld", tag, &i) != 2 || strcmp(tag, mode) != 0) continue;
      } else if (sscanf(line, "%*[^,],%ld", &i) != 1)
        continue;
      if (i >= 0 && i < n && !r.done[i]) r.done[i] = 1, skipped++;
    }
  }
  if (f) fclose(f);
  if (skipped) fprintf(stderr, "%s: %ld items already there\n", name, skipped);
  parallel(n, threads, chunk, run_item, &r);
  free(r.done);
  return n - skipped;
}

/* One declarer's hand, discard and distribution of the other cards, played from all three seats. */
static void item_seats(void *ctx, int th, long i) {
  Exp *e = ctx;
  Rng r = rng_for(e->seed, i);
  u32 h[3], sk;
  int g, w[3], o[3];
  double p = declared(&r, e->kind, 1, LO, HI, h, &sk, &g);
  for (int leader = 0; leader < 3; leader++) {
    Table t;
    table_init(&t, g, h, sk, leader);
    o[leader] = open_result(e->open[th], &t, 0);
    w[leader] = e->openmode ? o[leader] : play_out(e->play[th], &t, &e->skill, e->seed * 1000003ull + i);
  }
  EMIT(e, "seats,%s,%ld,%d,%d,%d,%d,%d,%d,%d,%.4f\n", e->openmode ? "open" : "play", i, g < 4 ? 0 : g, w[0], w[1], w[2],
       o[0], o[1], o[2], p);
}

/* Same deals, normal and careful players on either side. Suit, Grand and Null in turn. */
static void item_strength(void *ctx, int th, long i) {
  Exp *e = ctx;
  static const int GAME[3] = {-1, GRAND, NULLGAME};
  int leader = (int)(i / 3 % 3), g;
  Rng r = rng_for(e->seed, i);
  u32 h[3], sk;
  double p = declared(&r, GAME[i % 3], leader, LO, HI, h, &sk, &g);
  Skill care = e->skill;
  care.layouts = care.first = 24;
  care.candidates = 100;
  care.width = WIDTH_WIDE;
  int w[4];
  for (int k = 0; k < 4; k++) {
    Table t;
    table_init(&t, g, h, sk, leader);
    w[k] = play_out2(e->play[th], &t, k & 1 ? &care : &e->skill, k & 2 ? &care : &e->skill, e->seed * 1000003ull + i);
  }
  Table t;
  table_init(&t, g, h, sk, leader);
  EMIT(e, "strength,play,%ld,%d,%d,%d,%d,%d,%d,%d,%.4f\n", i, g < 4 ? 0 : g, leader, w[0], w[1], w[2], w[3],
       open_result(e->open[th], &t, 0), p);
}

int main(int argc, char **argv) {
  if (argc < 2) return fprintf(stderr, "usage: exp name --n N --out file.csv\n"), 1;
  const char *name = argv[1];
  static const struct {
    const char *name;
    ItemFn fn;
    int cells, open;
  } ALL[] = {{"hands", item_hands, 24, 0},
             {"grands", item_grands, 20, 0},
             {"weakgrands", item_weakgrands, 6, 0},
             {"suitlead", item_suitlead, 1, 1},
             {"trumplead", item_trumplead, 1, 1},
             {"cardlead", item_cardlead, 1, 1},
             {"drawing", item_drawing, 1, 1},
             {"grandlead", item_grandlead, 1, 1},
             {"leave", item_leave, 1, 0},
             {"void", item_void, 1, 1},
             {"ten", item_ten, 1, 1},
             {"strength", item_strength, 1, 0},
             {"seats", item_seats, 1, 1}};
  int threads = arg_threads(argc, argv, 2);
  Exp e = {0};
  e.per = arg_int(argc, argv, "--n", 100);
  e.seed = arg_int(argc, argv, "--seed", 5);
  e.only = arg_int(argc, argv, "--only", -1);
  e.dry = (int)arg_int(argc, argv, "--dry", 0);
  e.skill = SKILL_DEFAULT;
  e.skill.layouts = (int)arg_int(argc, argv, "--layouts", e.skill.layouts);
  e.skill.first = (int)arg_int(argc, argv, "--first", e.skill.first);
  const char *kind = arg_str(argc, argv, "--kind", "suit");
  e.kind = !strcmp(kind, "grand") ? GRAND : !strcmp(kind, "null") ? NULLGAME : -1;
  e.out = stdout;
  pthread_mutex_init(&e.lock, NULL);
  if (weights_load(arg_str(argc, argv, "--weights", "lab/weights.txt"))) return fprintf(stderr, "no weights\n"), 1;
  const char *out = arg_str(argc, argv, "--out", NULL);
  e.noplay = (int)arg_int(argc, argv, "--noplay", 0);
  if (out) e.out = fopen(out, e.noplay ? "w" : "a");
  if (!e.out) return fprintf(stderr, "cannot write %s\n", out), 1;
  if (!e.noplay) setvbuf(e.out, NULL, _IOLBF, 0);
  for (int i = 0; i < threads; i++) {
    e.play[i] = solver_new(14);
    e.open[i] = solver_new(15);
    solver_width(e.open[i], WIDTH_WIDE);
  }
  for (unsigned k = 0; k < sizeof ALL / sizeof ALL[0]; k++) {
    if (strcmp(ALL[k].name, name) != 0) continue;
    double t0 = now(), c0 = cpu();
    long did = run_all(&e, ALL[k].fn, e.per * ALL[k].cells, threads, e.noplay ? 64 : 2, out, name,
                       ALL[k].cells > 1 ? NULL : "play");
    fprintf(stderr, "%s: %ld items, %.0f s, %.0f s CPU\n", name, did, now() - t0, cpu() - c0);
    long open = arg_int(argc, argv, "--open", 0);
    if (open && ALL[k].open) {
      e.openmode = 1;
      e.seed += 1000;
      t0 = now(), c0 = cpu();
      did = run_all(&e, ALL[k].fn, open, threads, 32, out, name, "open");
      fprintf(stderr, "%s, open cards: %ld items, %.0f s, %.0f s CPU\n", name, did, now() - t0, cpu() - c0);
    }
    if (out) fclose(e.out);
    return 0;
  }
  return fprintf(stderr, "unknown experiment %s\n", name), 1;
}
