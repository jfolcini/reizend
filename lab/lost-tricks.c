/* Suit games chosen the way club players choose them: the player with the highest club count of the three takes the
 * skat and declares, if his count reaches --min. Three sampling players play the deal to the last card.
 *
 *   lost-tricks --n 6000 --seed 7 [--min 8] [--weights lab/weights.txt]
 *
 * One line per game: number of the deal, game, count, log-odds of the evaluator, trumps, jacks, who leads, points in
 * the skat, points of the declarer, tricks lost, then per trick who won it (W the declarer, L the others), what was led
 * (T a trump, S a side suit), by whom, and its points; then |the three hands|the skat|the cards in order. */
#include "cards.h"

/* Like choose_card, but once the game is decided everybody plays for points. */
static int choose_points(Solver *s, const Table *t, const Skill *k, Rng *r) {
  if (table_result(t) < 0) return choose_card(s, t, k, r, 0, NULL);
  u32 legal = pos_legal(&t->pos, t->game);
  if (!(legal & (legal - 1))) return LOW(legal);
  u32 hands[64][3], skats[64];
  double weight[64];
  int n = sample_layouts(t, k, r, 8, hands, skats, weight), me = pos_turn(&t->pos), pick = LOW(legal);
  double best = -1e9;
  for (u32 x = legal; x; x &= x - 1) {
    int c = LOW(x);
    double points = 0;
    for (int i = 0; i < n; i++) {
      Pos p = t->pos;
      memcpy(p.h, hands[i], sizeof p.h);
      solver_layout(s, t->game, &p);
      int got = pos_play(&p, c, t->game);
      points += weight[i] * (got + ((p.h[0] | p.h[1] | p.h[2]) ? solve_exact(s, &p, 20) : 0));
    }
    if (me) points = -points;
    if (points > best) best = points, pick = c;
  }
  return pick;
}

/* Who plays: the highest count of the three hands, whatever the suit. The first of equal ones speaks first. */
static int highest_count(const u32 hands[3], double *count) {
  int who = 0;
  *count = -1;
  for (int p = 0; p < 3; p++)
    for (int g = 0; g < 4; g++) {
      double c = club_count(hands[p], g, p == 0);
      if (c > *count) *count = c, who = p;
    }
  return who;
}

/* The best suit and discard of twelve cards. */
static float best_suit(u32 twelve, int fore, int *game, u32 *skat) {
  float best = -1e9f;
  for (int g = 0; g < 4; g++) {
    u32 away = 0;
    float v = best_discard(twelve, g, fore, &away);
    if (v > best) best = v, *game = g, *skat = away;
  }
  return best;
}

int main(int argc, char **argv) {
  long n = arg_int(argc, argv, "--n", 100);
  u64 seed = arg_int(argc, argv, "--seed", 1);
  double least = arg_num(argc, argv, "--min", 8);
  if (weights_load(arg_str(argc, argv, "--weights", "lab/weights.txt"))) fail("cannot read the weights", "");
  Solver *s = solver_new(17);
  long done = 0;
  for (long i = 0; done < n; i++) {
    Rng r = rng_for(seed, i);
    u32 deck = 0xFFFFFFFFu, dealt[3];
    for (int p = 0; p < 3; p++) dealt[p] = rng_subset(&r, deck, 10), deck &= ~dealt[p];
    double count = 0;
    int who = highest_count(dealt, &count);
    if (count < least) continue;
    done++;
    u32 twelve = dealt[who] | deck, skat = 0;
    int game = 0, leader = (3 - who) % 3;
    float chance = best_suit(twelve, who == 0, &game, &skat);
    const u32 hands[3] = {twelve & ~skat, dealt[(who + 1) % 3], dealt[(who + 2) % 3]};
    Table t;
    table_init(&t, game, hands, skat, leader);
    int lost = 0, played = 0, order[30] = {0}, trump_led = 0, led_by = 0;
    char tricks[256] = "";
    size_t used = 0;
    while (t.pos.h[0] | t.pos.h[1] | t.pos.h[2]) {
      Rng choice = rng_for(play_seed(seed, i), 1000 + POP(t.played));
      int c = choose_points(s, &t, &SKILL_DEFAULT, &choice), before = t.taken + t.lost, last = t.pos.n == 2;
      if (t.pos.n == 0) trump_led = c >= 21, led_by = pos_turn(&t.pos);
      order[played++] = bit_to_card(c, game);
      table_play(&t, c);
      if (!last) continue;
      int won = t.pos.leader == 0;
      lost += !won;
      used += (size_t)snprintf(tricks + used, sizeof tricks - used, ",%c%c%d:%d", won ? 'W' : 'L',
                               trump_led ? 'T' : 'S', led_by, t.taken + t.lost - before);
    }
    u32 mine = cards_to_bits(hands[0], game);
    printf("%ld,%d,%.1f,%.2f,%d,%d,%d,%d,%d,%d%s|", i, game, count, chance, POP(mine >> 21), POP(mine >> 28), leader,
           bits_points(t.skat), t.taken + bits_points(t.skat), lost, tricks);
    for (int p = 0; p < 3; p++) {
      print_cards(stdout, hands[p]);
      printf("|");
    }
    print_cards(stdout, skat);
    printf("|");
    for (int j = 0; j < 30; j++) printf("%s%s", j ? " " : "", CARD_NAME[order[j]]);
    printf("\n");
    fflush(stdout);
  }
  solver_free(s);
  return 0;
}
