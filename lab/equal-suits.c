/* Two suits of the same length, one with the ace and perhaps the ten, the other without both: which one should be
 * trump?
 *
 *   equal-suits <hands> <seed> [show]     show: print the first hands
 *
 * Random hands with a chance worth playing. One random skat and one deal per hand, and both suits played out on it. */
#include "cards.h"

/* What the evaluator expects from ten cards, averaged over every possible skat. */
static double chance(u32 ten, int game, int fore) {
  double sum = 0;
  int n = 0;
  for (u32 a = ~ten; a; a &= a - 1)
    for (u32 b = a & (a - 1); b; b &= b - 1) {
      sum += sigmoid((double)best_discard(ten | (a & -a) | (b & -b), game, fore, NULL));
      n++;
    }
  return sum / n;
}

/* The hands of one kind. */
typedef struct {
  long n, lower_better, won_high, won_low, up, down;
  double gain, squares;
} Tally;

/* The two longest suits, if they are equally long and long enough to be trumps. */
static int equal_pair(u32 ten, int *one, int *two) {
  int n = 0, suit[4];
  for (int s = 0; s < 4; s++)
    if (suit_length(ten, s) + jacks(ten) >= 5 && suit_length(ten, s) >= 3) suit[n++] = s;
  if (n < 2 || suit_length(ten, suit[0]) != suit_length(ten, suit[1])) return 0;
  *one = suit[0];
  *two = suit[1];
  return 1;
}

/* 2 for the ace, 1 for the ten. */
static int tops(u32 ten, int suit) { return 2 * has(ten, suit, RA) + has(ten, suit, R10); }

static void print_tally(int kind, const Tally *t) {
  if (!t->n) return;
  double n = (double)t->n, mean = t->gain / n, q = (double)(t->up - t->down) / n;
  printf("cat %d: n %ld, low suit better in %.0f%%, mean gain %.1f points +- %.1f\n", kind, t->n,
         100 * share(t->lower_better, t->n), 100 * mean, 100 * sqrt((t->squares / n - mean * mean) / n));
  printf("   played: high suit %.1f%%, low suit %.1f%%, gain %.1f +- %.1f (up %ld, down %ld)\n",
         100 * share(t->won_high, t->n), 100 * share(t->won_low, t->n), 100 * q,
         100 * sqrt(((double)(t->up + t->down) / n - q * q) / n), t->up, t->down);
}

int main(int argc, char **argv) {
  if (argc < 3) fail("usage: equal-suits <hands> <seed> [show]", "");
  if (weights_load("lab/weights.txt")) fail("cannot read lab/weights.txt", "");
  long hands = atol(argv[1]);
  u64 seed = strtoull(argv[2], NULL, 10);
  int show = argc > 3 ? atoi(argv[3]) : 0;
  /* 0: one suit has ace and ten, the other neither; 1: one has the ace, the other neither ace nor ten */
  Tally tally[2] = {0};
  Solver *s = solver_new(18);
  Skill skill = SKILL_DEFAULT;
  for (long i = 0, got = 0; got < hands; i++) {
    Rng r = rng_for(seed, i);
    u32 ten = rng_subset(&r, ~0u, 10);
    int fore = rng_below(&r, 3) == 0, high = 0, low = 0;
    if (!equal_pair(ten, &high, &low)) continue;
    if (tops(ten, high) < tops(ten, low)) {
      int t = high;
      high = low;
      low = t;
    }
    if (tops(ten, low) != 0 || tops(ten, high) < 2) continue;
    Tally *t = &tally[tops(ten, high) == 3 ? 0 : 1];
    double a = chance(ten, high, fore), b = chance(ten, low, fore);
    if (a < 0.35 && b < 0.35) continue;
    got++;
    t->n++;
    t->gain += b - a;
    t->squares += (b - a) * (b - a);
    t->lower_better += b > a;
    int leader = fore ? 0 : 1 + rng_below(&r, 2), won[2];
    u32 skat = rng_subset(&r, ~ten, 2), left = 0, right = 0;
    deal_others(&r, ten | skat, &left, &right);
    for (int k = 0; k < 2; k++) {
      int game = k ? low : high;
      u32 away = 0;
      best_discard(ten | skat, game, leader == 0, &away);
      won[k] = wins_played(s, game, (ten | skat) & ~away, away, left, right, leader, &skill, play_seed(seed, i));
    }
    t->won_high += won[0];
    t->won_low += won[1];
    t->up += won[1] > won[0];
    t->down += won[0] > won[1];
    if (show-- > 0) {
      print_cards(stdout, ten);
      printf("  %c high %.0f%%  %c low %.0f%% fore %d\n", GAME_LETTERS[high], 100 * a, GAME_LETTERS[low], 100 * b,
             fore);
    }
  }
  for (int k = 0; k < 2; k++) print_tally(k, &tally[k]);
  solver_free(s);
  return 0;
}
