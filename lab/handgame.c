/* Look into the skat, or leave it closed? Random hands with a club count of 8.5 or more, as many of every count. Each
 * is played twice on the same deal, once with the skat picked up and once as a hand game.
 *
 *   handgame <hands> <seed>     hands: a multiple of nine, because there are nine counts from 8.5 to 12.5 and more
 *
 * Prints win rates and the average on a pub score sheet (the value, or twice the value lost). */
#include "cards.h"

enum { LOWEST = 17, HIGHEST = 25, COUNTS = HIGHEST - LOWEST + 1 }; /* twice the count */

/* The hands with one count. */
typedef struct {
  long n, won_pickup, won_hand;
  double score_pickup, score_hand;
} Tally;

int main(int argc, char **argv) {
  long hands = argc > 2 ? atol(argv[1]) : 0;
  if (hands <= 0 || hands % COUNTS) fail("usage: handgame <hands, a multiple of nine> <seed>", "");
  if (weights_load("lab/weights.txt")) fail("cannot read lab/weights.txt", "");
  u64 seed = strtoull(argv[2], NULL, 10);
  Skill skill = SKILL_DEFAULT;
  Solver *s = solver_new(18);
  Tally tally[COUNTS] = {0};
  for (long i = 0, got = 0; got < hands; i++) {
    Rng r = rng_for(seed, i);
    u32 ten = rng_subset(&r, ~0u, 10);
    int leader = (int)rng_below(&r, 3), suit = 0;
    double count = 0;
    for (int q = 0; q < 4; q++) {
      double c = club_count(ten, q, leader == 0);
      if (c >= count) count = c, suit = q;
    }
    int twice = (int)(count * 2);
    if (twice < LOWEST) continue;
    Tally *t = &tally[(twice > HIGHEST ? HIGHEST : twice) - LOWEST];
    if (t->n == hands / COUNTS) continue;
    got++;
    t->n++;
    u32 skat = rng_subset(&r, ~ten, 2), left = 0, right = 0, away = 0;
    deal_others(&r, ten | skat, &left, &right);
    best_discard(ten | skat, suit, leader == 0, &away);
    int pickup = wins_played(s, suit, (ten | skat) & ~away, away, left, right, leader, &skill, play_seed(seed, i));
    int hand = wins_played(s, suit, ten, skat, left, right, leader, &skill, play_seed(seed, i));
    int base = 9 + suit, value = base * (matadors(ten | skat, suit) + 1), value_hand = value + base;
    t->won_pickup += pickup;
    t->won_hand += hand;
    t->score_pickup += pickup ? value : -2 * value;
    t->score_hand += hand ? value_hand : -2 * value_hand;
  }
  for (int b = 0; b < COUNTS; b++) {
    const Tally *t = &tally[b];
    double n = (double)t->n;
    printf("count %4.1f n %5ld pickup %.1f%% hand %.1f%% (+- %.1f)  average %.1f / %.1f\n", (b + LOWEST) / 2.0, t->n,
           100 * share(t->won_pickup, t->n), 100 * share(t->won_hand, t->n), 100 * sqrt(0.2 / n), t->score_pickup / n,
           t->score_hand / n);
  }
  solver_free(s);
  return 0;
}
