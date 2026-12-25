/* What ten dealt cards bring in one game. A random skat is picked up, the evaluator chooses the two cards that go away,
 * and three sampling players who do not see each other's cards play the deal to the end.
 *
 *   hand-score <ten> <game> <leader> <deals> [seed]     cards, game and leader as in hand.c; LAYOUTS in the environment
 *
 * Prints the games won out of 100 and the average on a pub score sheet: the value if won, minus twice the value if
 * lost. The matadors are counted in all twelve cards; Schneider does not count. The same seed deals the same cards for
 * every game and leader, so rows can be compared. */
#include "cards.h"

/* Base value times matadors plus one. `twelve` is the hand together with the skat. */
static int value_of(u32 twelve, int game) {
  static const int base[5] = {9, 10, 11, 12, 24};
  return game == NULLGAME ? 23 : base[game] * (matadors(twelve, game) + 1);
}

int main(int argc, char **argv) {
  if (argc < 5) fail("usage: hand-score <ten> <game> <leader> <deals> [seed]", "");
  if (weights_load("lab/weights.txt")) fail("cannot read lab/weights.txt", "");
  u32 ten = parse_cards(argv[1], 10);
  int game = parse_game(argv[2]), leader = atoi(argv[3]);
  long deals = atol(argv[4]), won = 0;
  u64 seed = argc > 5 ? strtoull(argv[5], NULL, 10) : 1;
  double sum = 0, squares = 0;
  Skill skill = SKILL_DEFAULT;
  skill.layouts = env_int("LAYOUTS", skill.layouts);
  Solver *s = solver_new(18);
  for (long i = 0; i < deals; i++) {
    Rng r = rng_for(seed, i);
    u32 twelve = ten | rng_subset(&r, ~ten, 2), away = 0, left = 0, right = 0;
    best_discard(twelve, game, leader == 0, &away);
    deal_others(&r, twelve, &left, &right);
    int ok = wins_played(s, game, twelve & ~away, away, left, right, leader, &skill, 31 + (u64)i);
    int value = value_of(twelve, game);
    double score = ok ? value : -2 * value;
    won += ok;
    sum += score;
    squares += score * score;
  }
  double p = share(won, deals), n = (double)deals, mean = sum / n;
  printf("%-34s %s lead %d: won %5.1f%% +- %.1f, average %6.1f +- %.1f  (%ld deals)\n", argv[1], argv[2], leader,
         100 * p, 100 * share_error(p, deals), mean, sqrt((squares / n - mean * mean) / n), deals);
  solver_free(s);
  return 0;
}
