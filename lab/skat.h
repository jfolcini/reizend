/*
 * Shared basics for the lab: cards, the solver's card order, random numbers.
 *
 * Outside the solver a card is numbered as in src/engine/cards.ts: suit * 8 + rank, suits D H S C,
 * ranks 7 8 9 Q K 10 A J. Inside the solver ("bits") trumps sit on top so that comparing two cards is
 * comparing two bit numbers:
 *
 *   trump games   0-6, 7-13, 14-20   side suits (7 8 9 Q K 10 A)
 *                 21-27              the trump suit, or the fourth side suit in a Grand
 *                 28-31              the jacks D H S C
 *   Null          suit * 8 + rank with ranks 7 8 9 10 J Q K A
 *
 * In every position player 0 is the declarer and play goes 0 -> 1 -> 2 -> 0.
 */
#ifndef SKAT_H
#define SKAT_H
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef uint32_t u32;
typedef uint64_t u64;
typedef uint16_t u16;
typedef uint8_t u8;

#define POP(x) __builtin_popcount(x)
#define LOW(x) __builtin_ctz(x)
#define HIGH(x) (31 - __builtin_clz(x))
#define LIKELY(x) __builtin_expect(!!(x), 1)
#define UNLIKELY(x) __builtin_expect(!!(x), 0)

enum { GRAND = 4, NULLGAME = 5 };

/* Points by solver bit in trump games. */
static const u8 BIT_PTS[32] = {0, 0, 0, 3,  4,  10, 11, 0, 0, 0, 3,  4,  10, 11, 0, 0,
                               0, 3, 4, 10, 11, 0,  0,  0, 3, 4, 10, 11, 2,  2,  2, 2};
#define M_Q 0x01020408u
#define M_K 0x02040810u
#define M_T 0x04081020u
#define M_A 0x08102040u
#define M_J 0xF0000000u
static inline int bits_points(u32 m) {
  return 3 * POP(m & M_Q) + 4 * POP(m & M_K) + 10 * POP(m & M_T) + 11 * POP(m & M_A) + 2 * POP(m & M_J);
}

/* Points of a set of cards in engine order. */
static inline int card_points(u32 m) {
  return 3 * POP(m & 0x08080808u) + 4 * POP(m & 0x10101010u) + 10 * POP(m & 0x20202020u) + 11 * POP(m & 0x40404040u) +
         2 * POP(m & 0x80808080u);
}

/* Position (0..3) of an engine suit inside the solver order. */
static const u8 SUIT_POS[5][4] = {{3, 0, 1, 2}, {0, 3, 1, 2}, {0, 1, 3, 2}, {0, 1, 2, 3}, {0, 1, 2, 3}};
static const u8 POS_SUIT[5][4] = {{1, 2, 3, 0}, {0, 2, 3, 1}, {0, 1, 3, 2}, {0, 1, 2, 3}, {0, 1, 2, 3}};
static const u8 NULL_RANK[8] = {0, 1, 2, 5, 6, 3, 7, 4}; /* engine rank -> Null rank */
static const u8 NULL_UNRANK[8] = {0, 1, 2, 5, 7, 3, 4, 6};

static inline int card_to_bit(int c, int game) {
  int s = c >> 3, r = c & 7;
  if (game == NULLGAME) return s * 8 + NULL_RANK[r];
  return r == 7 ? 28 + s : SUIT_POS[game][s] * 7 + r;
}
static inline int bit_to_card(int b, int game) {
  if (game == NULLGAME) return (b & ~7) | NULL_UNRANK[b & 7];
  return b >= 28 ? (b - 28) * 8 + 7 : POS_SUIT[game][b / 7] * 8 + b % 7;
}
static inline u32 cards_to_bits(u32 m, int game) {
  u32 out = 0;
  if (game == NULLGAME) {
    /* 7 8 9 stay, Q K move up two, 10 A J: 5->3, 6->7, 7->4 */
    return (m & 0x07070707u) | ((m & 0x18181818u) << 2) | ((m & 0x20202020u) >> 2) | ((m & 0x40404040u) << 1) |
           ((m & 0x80808080u) >> 3);
  }
  for (int s = 0; s < 4; s++) {
    u32 b = (m >> (8 * s)) & 0xFF;
    out |= (b & 0x7F) << (7 * SUIT_POS[game][s]) | (b >> 7) << (28 + s);
  }
  return out;
}
static inline u32 bits_to_cards(u32 m, int game) {
  u32 out = 0;
  if (game == NULLGAME)
    return (m & 0x07070707u) | ((m & 0x60606060u) >> 2) | ((m & 0x08080808u) << 2) | ((m & 0x80808080u) >> 1) |
           ((m & 0x10101010u) << 3);
  for (int p = 0; p < 4; p++) out |= ((m >> (7 * p)) & 0x7F) << (8 * POS_SUIT[game][p]);
  for (int s = 0; s < 4; s++) out |= ((m >> (28 + s)) & 1) << (8 * s + 7);
  return out;
}

/* splitmix64 seeded per item, so results do not depend on the number of threads. */
typedef struct {
  u64 s;
} Rng;
static inline u64 rng_next(Rng *r) {
  u64 z = (r->s += 0x9E3779B97F4A7C15ull);
  z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull;
  z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
  return z ^ (z >> 31);
}
static inline Rng rng_for(u64 seed, long item) {
  Rng r = {seed * 0x9E3779B97F4A7C15ull ^ ((u64)item + 1) * 0xD1B54A32D192ED03ull};
  rng_next(&r);
  return r;
}
/* 0 to n - 1 */
static inline int rng_below(Rng *r, int n) { return (int)(((rng_next(r) >> 32) * (u64)n) >> 32); }
/* Seed of the play of deal i, apart from the seed of its cards. */
static inline u64 play_seed(u64 seed, long i) { return seed * 1000003 + (u64)i; }
static inline double rng_unit(Rng *r) { return (double)(rng_next(r) >> 11) * (1.0 / 9007199254740992.0); }

/* n random cards out of a set. */
static inline u32 rng_subset(Rng *r, u32 set, int n) {
  u32 out = 0;
  int left = POP(set);
  while (n > 0) {
    int k = rng_below(r, left);
#ifdef __BMI2__
    u32 m = __builtin_ia32_pdep_si(1u << k, set);
#else
    u32 m = set;
    while (k--) m &= m - 1;
    m &= ~m + 1; /* the lowest card of m */
#endif
    out |= m;
    set &= ~m;
    left--;
    n--;
  }
  return out;
}

static const char *CARD_NAME[32] = {"D7", "D8", "D9",  "DQ", "DK", "D10", "DA", "DJ",  "H7", "H8", "H9",
                                    "HQ", "HK", "H10", "HA", "HJ", "S7",  "S8", "S9",  "SQ", "SK", "S10",
                                    "SA", "SJ", "C7",  "C8", "C9", "CQ",  "CK", "C10", "CA", "CJ"};
static inline void print_cards(FILE *f, u32 m) {
  int first = 1;
  for (int c = 31; c >= 0; c--)
    if (m >> c & 1) fprintf(f, first ? "%s" : " %s", CARD_NAME[c]), first = 0;
}
#endif
