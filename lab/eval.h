/*
 * Hand evaluation: log-odds that the declarer wins with ten cards after discarding. The model is a sum of
 * table entries (in Null: of risks), see docs/lab.md; src/ai/handEval.ts is the same thing in TypeScript and
 * tests/lab-eval.test.ts keeps the two in step.
 *
 * Input sets are in solver order (skat.h), i.e. trumps in bits 21-31 (suit games) or 28-31 (Grand).
 */
#ifndef EVAL_H
#define EVAL_H
#include "skat.h"
#include <math.h>

/* Every table is a flat float array with a name; lab/fit.py writes them to lab/weights.txt. */
#define TABLES(X)                                                                         \
  X(s_cnt, 12)       /* number of trumps */                                               \
  X(s_jack, 6 * 16)  /* [trump bucket][jacks held, bit 3 = clubs] */                      \
  X(s_own, 128)      /* the cards of the trump suit held (7 8 9 Q K 10 A) */              \
  X(s_side, 6 * 128) /* [trump bucket][cards held in a side suit] */                      \
  X(s_lose, 6 * 10)  /* [trump bucket][side losers] */                                    \
  X(s_fore, 6)       /* [trump bucket] forehand */                                        \
  X(s_pts, 6)        /* [trump bucket] per ten points in the skat */                      \
  X(g_jack, 2 * 16)  /* [forehand][jacks held] */                                         \
  X(g_side, 4 * 128) /* [jack bucket][cards held in a suit] */                            \
  X(g_sidef, 128)    /* extra when on lead */                                             \
  X(g_lose, 4 * 12)  /* [jack bucket][losers] */                                          \
  X(g_pts, 4)        /* [jack bucket] per ten points in the skat */                       \
  X(g_noace, 1)      /* no ace in any suit */                                             \
  X(n_suit, 256)     /* Null: risk of a suit, cards held in the order 7 8 9 10 J Q K A */ \
  X(n_misc, 4)       /* base risk, factor for forehand, extra risk for forehand, 0 */     \
  X(o_suit, 256)     /* open Null */                                                      \
  X(o_misc, 4)

typedef struct {
#define X(name, n) float name[n];
  TABLES(X)
#undef X
} Weights;

extern Weights W;
extern u8 LOSERS[128];
int weights_load(const char *path); /* 0 = ok */
void eval_init(void);

static inline int trump_bucket(int n) { return n <= 4 ? 0 : n >= 9 ? 5 : n - 4; }
static inline int jack_bucket(int n) { return n <= 1 ? 0 : n - 1; }

/* A card in the skat is out of the game, so everything below it moves up one step. */
static inline u32 promote(u32 hand, u32 skat) {
  while (skat) {
    u32 below = (1u << HIGH(skat)) - 1;
    hand = (hand & ~below) | (hand & below) << 1;
    skat = (skat & below) << 1;
  }
  return hand & 127;
}

/* skat may be 0 when unknown; pts are the card points lying in it. */
static inline float eval_suit(u32 ten, u32 skat, int pts, int fore) {
  int n = POP(ten >> 21);
  int b = trump_bucket(n);
  float v = W.s_cnt[n] + W.s_jack[b * 16 + (int)(ten >> 28)] + W.s_own[(ten >> 21) & 127];
  int lose = 0;
  for (int s = 0; s < 21; s += 7) {
    u32 m = (ten >> s) & 127, k = (skat >> s) & 127;
    if (k) m = promote(m, k);
    v += W.s_side[b * 128 + (int)m];
    lose += LOSERS[m];
  }
  v += W.s_lose[b * 10 + (lose > 9 ? 9 : lose)];
  v += W.s_pts[b] * (float)pts * 0.1f;
  if (fore) v += W.s_fore[b];
  return v;
}
static inline float eval_grand(u32 ten, u32 skat, int pts, int fore) {
  int b = jack_bucket(POP(ten >> 28));
  float v = W.g_jack[(fore ? 16 : 0) + (ten >> 28)];
  int lose = 0;
  u32 any = 0;
  for (int s = 0; s < 28; s += 7) {
    u32 m = (ten >> s) & 127, k = (skat >> s) & 127;
    if (k) m = promote(m, k);
    v += W.g_side[b * 128 + (int)m];
    if (fore) v += W.g_sidef[m];
    lose += LOSERS[m];
    any |= m;
  }
  if (!(any & 64)) v += W.g_noace[0];
  v += W.g_lose[b * 12 + (lose > 11 ? 11 : lose)];
  return v + W.g_pts[b] * (float)pts * 0.1f;
}
/* Null: each suit with a hole carries its own risk; P(win) = exp(-sum of risks). */
static inline float eval_null(u32 ten, int fore, int open) {
  const float *t = open ? W.o_suit : W.n_suit, *m = open ? W.o_misc : W.n_misc;
  float r = 0;
  for (int s = 0; s < 32; s += 8) r += t[(ten >> s) & 255];
  r = r * (fore ? m[1] : 1) + m[0] + (fore ? m[2] : 0);
  return -logf(expm1f(r > 1e-3f ? r : 1e-3f));
}
/* Solver-order sets. */
static inline float eval_bits(u32 ten, u32 skat, int game, int fore) {
  if (game == NULLGAME) return eval_null(ten, fore, 0);
  int pts = bits_points(skat);
  return game == GRAND ? eval_grand(ten, skat, pts, fore) : eval_suit(ten, skat, pts, fore);
}
static inline float eval_cards(u32 ten, u32 skat, int game, int fore) {
  return eval_bits(cards_to_bits(ten, game), cards_to_bits(skat, game), game, fore);
}
static inline double sigmoid(double x) { return 1.0 / (1.0 + exp(-x)); }

/* Cards worth putting away, solver order: never a trump, unless there is nothing else. */
u32 discard_pool(u32 twelve, int game);
/* Best discard for a given game out of twelve cards (engine order). Returns the log-odds. */
float best_discard(u32 twelve, int game, int fore, u32 *skat);
#endif
