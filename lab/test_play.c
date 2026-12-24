/* Checks that sampled layouts fit what the player has seen, and prints sample games with --show n. */
#include "play.h"

static int cls(int bit, int game) {
  if (game == NULLGAME) return bit >> 3;
  if (bit >= 28 || (game < 4 && bit >= 21)) return 4;
  return bit / 7;
}

int main(int argc, char **argv) {
  long n = arg_int(argc, argv, "--n", 300), show = arg_int(argc, argv, "--show", 0);
  if (weights_load(arg_str(argc, argv, "--weights", "lab/weights.txt"))) return 1;
  int only = (int)arg_int(argc, argv, "--game", -1);
  Solver *s = solver_new(14);
  Skill k = SKILL_DEFAULT;
  long checked = 0, same = 0, total = 0;
  double dt[2] = {0}, dn[2] = {0}; /* trumps given to the declarer by defenders' layouts vs truth */
  for (long i = 0; i < n; i++) {
    Rng r = rng_for(77, i);
    int game = only >= 0 ? only : (int)(i % 6), leader = rng_below(&r, 3);
    u32 twelve, skat;
    do twelve = rng_subset(&r, 0xFFFFFFFFu, 12);
    while (best_discard(twelve, game, leader == 0, &skat) < 0.5);
    u32 rest = ~twelve, h[3] = {twelve & ~skat, 0, 0};
    h[1] = rng_subset(&r, rest, 10);
    h[2] = rest & ~h[1];
    Table t;
    table_init(&t, game, h, skat, leader);
    if (show) {
      static const char *G[] = {"diamonds", "hearts", "spades", "clubs", "Grand", "Null"};
      printf("\n--- %s, declarer: ", G[game]);
      print_cards(stdout, h[0]);
      printf(" | skat ");
      print_cards(stdout, skat);
      printf("\n    left of him: ");
      print_cards(stdout, h[1]);
      printf("\n    right of him: ");
      print_cards(stdout, h[2]);
      printf("\n");
    }
    while (table_result(&t) < 0) {
      int me = pos_turn(&t.pos);
      Rng q = rng_for(i, 1000 + POP(t.played));
      u32 hands[64][3], sk[64];
      double w[64], sum = 0;
      int m = sample_layouts(&t, &k, &q, 20, hands, sk, w);
      if (m < 1) return printf("no layout found\n"), 1;
      for (int j = 0; j < m; j++) {
        u32 u = 0;
        for (int p = 0; p < 3; p++) {
          if (POP(hands[j][p]) != POP(t.pos.h[p]) || (u & hands[j][p])) return printf("bad hand sizes\n"), 1;
          u |= hands[j][p];
          for (u32 x = hands[j][p]; x; x &= x - 1)
            if (t.voids[p] >> cls(LOW(x), game) & 1) return printf("layout ignores a void\n"), 1;
        }
        if ((u & sk[j]) || POP(sk[j]) != 2 || ((u | sk[j]) & t.played) || (u | sk[j] | t.played) != 0xFFFFFFFFu)
          return printf("bad card set\n"), 1;
        if (hands[j][me] != t.pos.h[me]) return printf("own hand changed\n"), 1;
        if (me != 0 && game < 5) {
          u32 T = game < 4 ? 0xFFE00000u : 0xF0000000u;
          int phase = POP(t.played) >= 9;
          dt[phase] += w[j] * (POP(hands[j][0] & T) - POP(t.pos.h[0] & T));
          dn[phase] += w[j];
        }
        same += hands[j][0] == t.pos.h[0];
        total++;
        sum += w[j];
        checked++;
      }
      Choice c;
      int bit = choose_card(s, &t, &k, &q, 0, &c);
      if (!(pos_legal(&t.pos, game) >> bit & 1)) return printf("illegal card\n"), 1;
      if (show) {
        int first = t.pos.n == 0;
        if (first) printf("  %2d. ", POP(t.played) / 3 + 1);
        printf("%s%s%s ", me == 0 ? "[" : "", CARD_NAME[bit_to_card(bit, game)], me == 0 ? "]" : "");
      }
      int was = t.taken, wl = t.lost;
      table_play(&t, bit);
      if (show && t.pos.n == 0) printf("  -> %s %d (%d : %d)\n", t.pos.leader == 0 ? "declarer" : "defenders",
                                       t.taken - was + t.lost - wl, t.taken + bits_points(t.skat), t.lost);
    }
    if (show) printf("%s\n", table_result(&t) ? "won" : "lost");
    if (show && i + 1 >= show) break;
  }
  if (!show)
    printf("ok: %ld layouts fit; the defenders give the declarer %.2f trumps too many in tricks 1-3, %.2f later\n", checked,
           dt[0] / dn[0], dt[1] / dn[1]);
  solver_free(s);
  return 0;
}
