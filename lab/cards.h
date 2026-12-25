/* What the small programs share: cards and games from the command line, a look at a hand, the club count, one deal.
 * Cards in engine order (skat.h). */
#ifndef CARDS_H
#define CARDS_H
#include "play.h"

enum { R7, R8, R9, RQ, RK, R10, RA, RJ };
#define JACKS 0x80808080u

static inline int has(u32 hand, int suit, int rank) { return hand >> (suit * 8 + rank) & 1; }
/* Cards of a suit without the jack. */
static inline int suit_length(u32 hand, int suit) { return POP(hand >> (8 * suit) & 0x7F); }
static inline int jacks(u32 hand) { return POP(hand & JACKS); }

static inline void fail(const char *what, const char *detail) {
  fprintf(stderr, "%s%s\n", what, detail);
  exit(1);
}

/* "CJ,SA,S10" or "CJ SA S10". Stops the program at anything that is no card, at a card named twice, and if the number
 * of cards is not `expected` (0: any). */
static inline u32 parse_cards(const char *text, int expected) {
  char copy[256];
  u32 cards = 0;
  snprintf(copy, sizeof copy, "%s", text);
  for (char *rest = NULL, *t = strtok_r(copy, ", ", &rest); t; t = strtok_r(NULL, ", ", &rest)) {
    int c = 0;
    while (c < 32 && strcmp(CARD_NAME[c], t) != 0) c++;
    if (c == 32) fail("not a card: ", t);
    if (cards >> c & 1) fail("twice the same card: ", t);
    cards |= 1u << c;
  }
  if (expected && POP(cards) != expected) fail("wrong number of cards: ", text);
  return cards;
}

static const char GAME_LETTERS[] = "DHSCGN";
/* D H S C G N -> 0..5 */
static inline int parse_game(const char *text) {
  const char *at = text[0] ? strchr(GAME_LETTERS, text[0]) : NULL;
  if (!at || text[1]) fail("not a game (D H S C G N): ", text);
  return (int)(at - GAME_LETTERS);
}

/* A number from the environment, for the settings that are rarely changed. */
static inline int env_int(const char *name, int otherwise) {
  const char *s = getenv(name);
  return s ? (int)strtol(s, NULL, 10) : otherwise;
}

/* The unbroken run of top trumps held, or missing, from the jack of clubs down. */
static inline int matadors(u32 twelve, int game) {
  int order[11], n = 0, run = 0;
  for (int s = 3; s >= 0; s--) order[n++] = 8 * s + RJ;
  if (game < GRAND)
    for (int r = RA; r >= 0; r--) order[n++] = 8 * game + r;
  int with = twelve >> order[0] & 1;
  while (run < n && (int)(twelve >> order[run] & 1) == with) run++;
  return run;
}

/* The count of the clubs (Kinback), see src/ai/handcount.ts: one per trump, one on top for ace and ten of trumps and
 * for each jack trick nobody can take, up to two and a half for a side suit, a half for the lead. */
static inline double club_count(u32 ten, int game, int fore) {
  double points = suit_length(ten, game) + jacks(ten) + has(ten, game, RA) + has(ten, game, R10);
  int missing = 0;
  for (int s = 3; s >= 0; s--) {
    if (!has(ten, s, RJ))
      missing++;
    else if (missing)
      missing--;
    else
      points++;
  }
  for (int s = 0; s < 4; s++) {
    if (s == game) continue;
    int a = has(ten, s, RA), t = has(ten, s, R10), k = has(ten, s, RK), q = has(ten, s, RQ), low = ten >> (8 * s) & 7;
    if (a && t)
      points += k ? 2.5 : 2;
    else if (a || (t && k))
      points += 1;
    else if (t || (k && q && low))
      points += 0.5;
  }
  return points + (fore ? 0.5 : 0);
}

/* Deals the twenty cards that are not in `twelve`. */
static inline void deal_others(Rng *r, u32 twelve, u32 *left, u32 *right) {
  *left = rng_subset(r, ~twelve, 10);
  *right = ~twelve & ~*left;
}

/* Does the declarer win with `mine` in his hand and `away` in the skat? Open cards: everybody sees everything. */
static inline int wins_open(Solver *s, int game, u32 mine, u32 away, u32 left, u32 right, int leader) {
  Pos p = {{cards_to_bits(mine, game), cards_to_bits(left, game), cards_to_bits(right, game)}, leader, 0, {0, 0}};
  solver_layout(s, game, &p);
  if (game == NULLGAME) return solve_null(s, &p);
  int need = 61 - card_points(away);
  return solve_bound(s, &p, need) >= need;
}
/* The same, played by three players who see only their own cards. */
static inline int wins_played(Solver *s, int game, u32 mine, u32 away, u32 left, u32 right, int leader, const Skill *k,
                              u64 seed) {
  const u32 hands[3] = {mine, left, right};
  Table t;
  table_init(&t, game, hands, away, leader);
  return play_out(s, &t, k, seed);
}

/* Seed of the play of deal i, apart from the seed of its cards. */
static inline u64 play_seed(u64 seed, long i) { return seed * 1000003 + (u64)i; }
#endif
