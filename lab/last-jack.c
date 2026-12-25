/* A Grand with the jack of clubs and one small jack. The first lead has caught one of the two missing jacks, the other
 * one is still out and beats the small jack. Keep it and run a suit, or lead it to drive the last jack out?
 *
 * usage: last-jack <ten> <skat> <deals> [seed]     cards: CJ,DJ,SA,...
 *
 * Deals the other twenty cards at random and looks at the layouts in which one defender holds both missing jacks.
 * Everybody sees all cards and plays as well as possible, the declarer with the one choice left open. Needs no weights.
 */
#include "cards.h"

int main(int argc, char **argv) {
  enum { CLUBS = 3 };
  if (argc < 4) fail("usage: last-jack <ten> <skat> <deals> [seed]", "");
  u32 ten = parse_cards(argv[1], 10), skat = parse_cards(argv[2], 2);
  long deals = atol(argv[3]), split = 0, keep = 0, lead = 0;
  u64 seed = argc > 4 ? strtoull(argv[4], NULL, 10) : 1;
  if ((ten & skat) || jacks(ten) != 2 || !has(ten, CLUBS, RJ))
    fail("need CJ, one more jack, and two other cards in the skat", "");
  int small = card_to_bit(LOW(ten & JACKS), GRAND), base = card_points(skat);
  Solver *s = solver_new(18);
  for (long i = 0; i < deals; i++) {
    Rng r = rng_for(seed, i);
    u32 left = 0, right = 0;
    deal_others(&r, ten | skat, &left, &right);
    if (jacks(left) && jacks(right)) continue; /* one round takes both */
    split++;
    Pos p = {{cards_to_bits(ten, GRAND), cards_to_bits(left, GRAND), cards_to_bits(right, GRAND)}, 0, 0, {0, 0}};
    solver_layout(s, GRAND, &p);
    int have = base;
    pos_play(&p, card_to_bit(8 * CLUBS + RJ, GRAND), GRAND);
    for (int k = 0; k < 2; k++) { /* both defenders answer as well as they can */
      int best = -1, least = 999;
      for (u32 m = pos_legal(&p, GRAND); m; m &= m - 1) {
        Pos q = p;
        int got = pos_play(&q, LOW(m), GRAND), v = got + solve_exact(s, &q, 61 - have - got);
        if (v < least) least = v, best = LOW(m);
      }
      have += pos_play(&p, best, GRAND);
    }
    int small_leads = -1, others = -1;
    for (u32 m = pos_legal(&p, GRAND); m; m &= m - 1) {
      Pos q = p;
      int got = pos_play(&q, LOW(m), GRAND), v = have + got + solve_exact(s, &q, 61 - have - got);
      if (LOW(m) == small)
        small_leads = v;
      else if (v > others)
        others = v;
    }
    keep += others >= 61;
    lead += small_leads >= 61;
  }
  printf("%s | %s: %ld deals, %ld with both missing jacks in one hand; won %ld (%.0f%%) keeping the small jack, %ld "
         "(%.0f%%) leading it\n",
         argv[1], argv[2], deals, split, keep, 100 * share(keep, split), lead, 100 * share(lead, split));
  solver_free(s);
  return 0;
}
