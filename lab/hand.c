/* One hand under the microscope, for the examples in the lessons.
 *
 *   hand open <ten> <skat> <game> <leader> <deals> [seed]     how often it wins if everybody sees all cards
 *   hand play <ten> <skat> <game> <leader> <deals> [seed]     how often it wins with the three simulated players
 *   hand disc <twelve> <game> <leader> <deals> [seed]         the same for every pair of cards to put away, on the same
 * deals
 *
 * Cards CJ,SJ,HA; game D H S C G N; leader 0 the declarer, 1 his left neighbor (he is rearhand), 2 his right neighbor
 * (he is middlehand). In the environment: LAYOUTS per decision, for open and play
 *   TRUMPS    only deals in which one defender holds at least so many trumps
 * and for disc
 *   PLAYED    the simulated players instead of open cards
 *   ONLY      just these pairs, "CQ,D10;H9,H8"
 *   TOP       lines to print
 *   AUCTION   only deals that fit the auction of the annotated game in lesson 3, see fits_auction
 */
#include "cards.h"

/* The count of a hand's best suit. Of two equal ones the higher suit is taken. */
static double best_count(u32 ten, int fore, int *suit) {
  double best = 0;
  for (int s = 0; s < 4; s++) {
    double points = club_count(ten, s, fore);
    if (points >= best) best = points, *suit = s;
  }
  return best;
}

/* The right neighbor has bid 20: hearts, one step, with a hand that is worth a bid but no more. The left one has
 * passed. */
static int fits_auction(u32 left, u32 right) {
  enum { HEARTS = 1 };
  int suit = 0;
  if (matadors(right, HEARTS) != 1) return 0;
  double points = best_count(right, 0, &suit);
  return suit == HEARTS && points >= 7 && points <= 10 && best_count(left, 1, &suit) <= 7.5;
}

/* How many trumps the defender with more of them holds. */
static int most_trumps(u32 left, u32 right, int game) {
  int a = suit_length(left, game) + jacks(left), b = suit_length(right, game) + jacks(right);
  return a > b ? a : b;
}

static int one_deal(Solver *s, int game, u32 ten, u32 skat, int leader, const char *mode, long deals, u64 seed,
                    char *const *names) {
  Skill skill = SKILL_DEFAULT;
  skill.layouts = env_int("LAYOUTS", skill.layouts);
  int trumps = env_int("TRUMPS", 0);
  if (ten & skat) fail("a card cannot be in the hand and in the skat", "");
  if (trumps && game >= GRAND) fail("TRUMPS is for suit games", "");
  if (trumps && trumps > most_trumps(~(ten | skat), 0, game)) fail("so many trumps are not out", "");
  double start = cpu();
  long won = 0;
  for (long i = 0; i < deals; i++) {
    Rng r = rng_for(seed, i);
    u32 left = 0, right = 0;
    do deal_others(&r, ten | skat, &left, &right);
    while (trumps && most_trumps(left, right, game) < trumps);
    won += mode[0] == 'o' ? wins_open(s, game, ten, skat, left, right, leader)
                          : wins_played(s, game, ten, skat, left, right, leader, &skill, play_seed(seed, i));
  }
  double p = share(won, deals);
  printf("%-5s %s | %s | %s lead %d: win %.1f%% +- %.1f  (%ld deals, %.1f ms each)\n", mode, names[0], names[1],
         names[2], leader, 100 * p, 100 * share_error(p, deals), deals, 1000 * (cpu() - start) / (double)deals);
  return 0;
}

/* Two cards to put away, and what became of the hand without them, deal by deal. */
typedef struct {
  u32 cards;
  long won;
  u8 *result;
} Pair;

static int read_pairs(Pair pairs[66], u32 twelve) {
  int n = 0;
  const char *only = getenv("ONLY");
  if (only) {
    char copy[1024];
    snprintf(copy, sizeof copy, "%s", only);
    for (char *rest = NULL, *t = strtok_r(copy, ";", &rest); t && n < 66; t = strtok_r(NULL, ";", &rest))
      pairs[n++].cards = parse_cards(t, 2);
  } else
    for (u32 a = twelve; a; a &= a - 1)
      for (u32 b = a & (a - 1); b; b &= b - 1) pairs[n++].cards = (a & -a) | (b & -b);
  return n;
}

static void sort_by_wins(Pair *pairs, int n) {
  for (int i = 0; i < n; i++) {
    int best = i;
    for (int j = i + 1; j < n; j++)
      if (pairs[j].won > pairs[best].won) best = j;
    Pair t = pairs[i];
    pairs[i] = pairs[best];
    pairs[best] = t;
  }
}

static int discards(Solver *s, int game, u32 twelve, int leader, long deals, u64 seed, char *const *names) {
  Skill skill = SKILL_DEFAULT;
  skill.layouts = env_int("LAYOUTS", skill.layouts);
  int played = getenv("PLAYED") != NULL, auction = getenv("AUCTION") != NULL;
  Pair pairs[66] = {0};
  int n = read_pairs(pairs, twelve);
  for (int j = 0; j < n; j++) pairs[j].result = calloc((size_t)deals, 1);
  double start = cpu();
  for (long i = 0; i < deals; i++) {
    Rng r = rng_for(seed, i);
    u32 left = 0, right = 0;
    do deal_others(&r, twelve, &left, &right);
    while (auction && !fits_auction(left, right));
    for (int j = 0; j < n; j++) {
      u32 away = pairs[j].cards, ten = twelve & ~away;
      int ok = played ? wins_played(s, game, ten, away, left, right, leader, &skill, play_seed(seed, i))
                      : wins_open(s, game, ten, away, left, right, leader);
      pairs[j].won += ok;
      pairs[j].result[i] = (u8)ok;
    }
  }
  sort_by_wins(pairs, n);
  printf("disc %s | %s lead %d (%ld layouts, %.1f s)%s%s\n", names[0], names[1], leader, deals, cpu() - start,
         played ? " PLAYED" : "", auction ? " conditional on the auction" : "");
  int lines = env_int("TOP", 12);
  for (int j = 0; j < n && j < lines; j++) {
    /* How far behind the best pair, and how sure is that? The deals are the same, so the differences count. */
    double sum = 0, squares = 0;
    for (long i = 0; i < deals; i++) {
      double d = (double)pairs[0].result[i] - pairs[j].result[i];
      sum += d;
      squares += d * d;
    }
    double mean = sum / (double)deals, error = sqrt((squares / (double)deals - mean * mean) / (double)deals);
    char text[16];
    snprintf(text, sizeof text, "%s %s", CARD_NAME[HIGH(pairs[j].cards)], CARD_NAME[LOW(pairs[j].cards)]);
    printf("  %-9s %5.1f%%   behind %.1f +- %.1f\n", text, 100 * share(pairs[j].won, deals), 100 * mean, 100 * error);
  }
  for (int j = 0; j < n; j++) free(pairs[j].result);
  return 0;
}

int main(int argc, char **argv) {
  const char *mode = argc > 1 ? argv[1] : "";
  int open = !strcmp(mode, "open"), play = !strcmp(mode, "play"), disc = !strcmp(mode, "disc");
  if (!(((open || play) && argc >= 7) || (disc && argc >= 6)))
    fail("usage: hand open|play <ten> <skat> <game> <leader> <deals> [seed]\n"
         "       hand disc <twelve> <game> <leader> <deals> [seed]",
         "");
  if (weights_load("lab/weights.txt")) fail("cannot read lab/weights.txt", "");
  Solver *s = solver_new(18);
  if (disc)
    discards(s, parse_game(argv[3]), parse_cards(argv[2], 12), atoi(argv[4]), atol(argv[5]),
             argc > 6 ? strtoull(argv[6], NULL, 10) : 1, argv + 2);
  else
    one_deal(s, parse_game(argv[4]), parse_cards(argv[2], 10), parse_cards(argv[3], 2), atoi(argv[5]), mode,
             atol(argv[6]), argc > 7 ? strtoull(argv[7], NULL, 10) : 1, argv + 2);
  solver_free(s);
  return 0;
}
