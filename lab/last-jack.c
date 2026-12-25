/* A Grand with the jack of clubs and one small jack. The first lead has caught one of the two missing jacks, the other
 * one is still out and beats the small jack. Keep it and run a suit, or lead it to drive the last jack out?
 *
 * usage: last-jack <ten> <skat> <deals> [seed]     cards: CJ,DJ,SA,...
 *
 * Deals the other twenty cards at random and looks at the layouts in which one defender holds both missing jacks.
 * Everybody sees all cards and plays as well as possible, the declarer with the one choice left open. Needs no weights.
 */
#include "play.h"

static u32 parse(const char *text) {
  char buf[200];
  u32 cards = 0;
  snprintf(buf, sizeof buf, "%s", text);
  for (char *t = strtok(buf, ", "); t; t = strtok(NULL, ", ")) {
    int c = 0;
    while (c < 32 && strcmp(CARD_NAME[c], t)) c++;
    if (c == 32 || cards >> c & 1) fprintf(stderr, "bad or double card %s\n", t), exit(1);
    cards |= 1u << c;
  }
  return cards;
}

int main(int argc, char **argv) {
  const u32 jacks = 0x80808080u;
  const int clubs = 31;
  if (argc < 4) return fprintf(stderr, "usage: last-jack <ten> <skat> <deals> [seed]\n"), 1;
  u32 ten = parse(argv[1]), skat = parse(argv[2]);
  long deals = atol(argv[3]), split = 0, keep = 0, lead = 0;
  u64 seed = argc > 4 ? strtoull(argv[4], NULL, 10) : 1;
  if (POP(ten) != 10 || POP(skat) != 2 || (ten & skat) || POP(ten & jacks) != 2 || !(ten >> clubs & 1))
    return fprintf(stderr, "need ten cards with CJ and one more jack, and two others\n"), 1;
  int small = card_to_bit(LOW(ten & jacks), GRAND), base = card_points(skat);
  Solver *s = solver_new(18);
  for (long i = 0; i < deals; i++) {
    Rng r = rng_for(seed, i);
    u32 rest = ~(ten | skat), left = rng_subset(&r, rest, 10), right = rest & ~left;
    if ((left & jacks) && (right & jacks)) continue; /* one round takes both */
    split++;
    Pos p = {{cards_to_bits(ten, GRAND), cards_to_bits(left, GRAND), cards_to_bits(right, GRAND)}, 0, 0, {0, 0}};
    solver_layout(s, GRAND, &p);
    int have = base;
    pos_play(&p, card_to_bit(clubs, GRAND), GRAND);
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
         argv[1], argv[2], deals, split, keep, 100.0 * keep / split, lead, 100.0 * lead / split);
  solver_free(s);
  return 0;
}
