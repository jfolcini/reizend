/* What ten dealt cards are worth: a random skat is picked up and the evaluator puts two cards away, against the same
 * deal as a hand game.
 *
 *   pick <ten> <game> <leader> <deals> [seed]     cards, game and leader as in hand.c
 *
 * In the environment: PLAYED (the simulated players instead of open cards), NOHAND (leave out the hand game), USE
 * (cards that would help: prints the win rate by how many of them lay in the skat). */
#include "cards.h"

int main(int argc, char **argv) {
  if (argc < 5) fail("usage: pick <ten> <game> <leader> <deals> [seed]", "");
  if (weights_load("lab/weights.txt")) fail("cannot read lab/weights.txt", "");
  u32 ten = parse_cards(argv[1], 10);
  int game = parse_game(argv[2]), leader = atoi(argv[3]);
  long deals = atol(argv[4]);
  u64 seed = argc > 5 ? strtoull(argv[5], NULL, 10) : 1;
  int played = getenv("PLAYED") != NULL, with_hand = getenv("NOHAND") == NULL;
  u32 useful = getenv("USE") ? parse_cards(getenv("USE"), 0) : 0;
  Skill skill = SKILL_DEFAULT;
  Solver *s = solver_new(18);
  long won = 0, won_hand = 0, found[3] = {0}, won_found[3] = {0};
  for (long i = 0; i < deals; i++) {
    Rng r = rng_for(seed, i);
    u32 skat = rng_subset(&r, ~ten, 2), left = 0, right = 0, away = 0;
    deal_others(&r, ten | skat, &left, &right);
    best_discard(ten | skat, game, leader == 0, &away);
    for (int hand = 0; hand <= with_hand; hand++) {
      u32 mine = hand ? ten : (ten | skat) & ~away, out = hand ? skat : away;
      int ok = played ? wins_played(s, game, mine, out, left, right, leader, &skill, play_seed(seed, i))
                      : wins_open(s, game, mine, out, left, right, leader);
      if (hand)
        won_hand += ok;
      else {
        int k = POP(skat & useful);
        won += ok;
        found[k]++;
        won_found[k] += ok;
      }
    }
  }
  double p = share(won, deals);
  printf("%-34s %s lead %d: pick up %.1f%% +- %.1f, hand game %.1f%%  (%ld%s)\n", argv[1], argv[2], leader, 100 * p,
         100 * share_error(p, deals), 100 * share(won_hand, deals), deals, played ? " played" : " open");
  for (int k = 0; k < 3 && useful; k++)
    if (found[k])
      printf("   %d useful cards in the skat: %.1f%% of deals, won %.1f%%\n", k, 100 * share(found[k], deals),
             100 * share(won_found[k], found[k]));
  solver_free(s);
  return 0;
}
