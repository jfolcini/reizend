/*
 * Checks the solver against a deliberately naive reference: plain minimax over every legal card, written
 * against the rules in engine order (suit * 8 + rank) and sharing no code with the solver except the
 * translation of card numbers.
 */
#include "solver.h"

static int ref_trump(int c, int g) { return g != NULLGAME && ((c & 7) == 7 || (g < 4 && c >> 3 == g)); }
static int ref_class(int c, int g) { return ref_trump(c, g) ? 4 : c >> 3; }
static int ref_strength(int c, int g) {
  static const int nul[8] = {0, 1, 2, 5, 6, 3, 7, 4};
  if (g == NULLGAME) return nul[c & 7];
  return (c & 7) == 7 ? 8 + (c >> 3) : (c & 7);
}
static int ref_points(int c) {
  static const int p[8] = {0, 0, 0, 3, 4, 10, 11, 2};
  return p[c & 7];
}
static int ref_beats(int b, int a, int g) {
  if (ref_class(a, g) == ref_class(b, g)) return ref_strength(b, g) > ref_strength(a, g);
  return ref_class(b, g) == 4;
}

/* Trump games: points the declarer still gets. Null: 1 if he survives. */
static int ref(u32 h[3], int leader, int n, int *t, int g) {
  if (n == 3) {
    int w = 0;
    for (int i = 1; i < 3; i++)
      if (ref_beats(t[i], t[w], g)) w = i;
    int win = (leader + w) % 3;
    if (g == NULLGAME) {
      if (win == 0) return 0;
      int t2[3];
      return ref(h, win, 0, t2, g);
    }
    int p = win == 0 ? ref_points(t[0]) + ref_points(t[1]) + ref_points(t[2]) : 0;
    int t2[3];
    return p + ref(h, win, 0, t2, g);
  }
  int me = (leader + n) % 3;
  if (!h[me]) return g == NULLGAME ? 1 : 0;
  int can = 0;
  if (n)
    for (int c = 0; c < 32; c++)
      if ((h[me] >> c & 1) && ref_class(c, g) == ref_class(t[0], g)) can = 1;
  int best = me == 0 ? -1 : 1000;
  for (int c = 0; c < 32; c++) {
    if (!(h[me] >> c & 1)) continue;
    if (can && ref_class(c, g) != ref_class(t[0], g)) continue;
    h[me] ^= 1u << c;
    t[n] = c;
    int v = ref(h, leader, n + 1, t, g);
    h[me] ^= 1u << c;
    if (me == 0 ? v > best : v < best) best = v;
  }
  return best;
}

/* NOLINTNEXTLINE(readability-function-cognitive-complexity): one long list of things that have to hold */
int main(int argc, char **argv) {
  int rounds = argc > 1 ? atoi(argv[1]) : 20000;
  Solver *s = solver_new(12); /* small on purpose, so that overwriting is exercised */
  Rng r = rng_for(4711, 0);
  for (int c = 0; c < 32; c++)
    for (int g = 0; g < 6; g++) {
      if (bit_to_card(card_to_bit(c, g), g) != c || cards_to_bits(1u << c, g) != 1u << card_to_bit(c, g) ||
          bits_to_cards(1u << card_to_bit(c, g), g) != 1u << c)
        return printf("card mapping broken: card %d game %d\n", c, g), 1;
      if (g < 5 && BIT_PTS[card_to_bit(c, g)] != ref_points(c)) return printf("points broken\n"), 1;
    }
  long checked[3] = {0, 0, 0}, moves = 0, bounds = 0;
  for (int i = 0; i < rounds; i++) {
    int k = i % 40 == 0 ? 5 : 2 + rng_below(&r, 3);
    int g = rng_below(&r, 6);
    /* sometimes use a stacked deck so that suits are short and jacks frequent */
    u32 deck = 0xFFFFFFFFu;
    if (rng_below(&r, 3) == 0) {
      deck = 0;
      while (POP(deck) < 3 * k) deck |= 1u << rng_below(&r, 32) | 0x80808080u;
    }
    u32 h[3] = {0};
    for (int p = 0; p < 3; p++) {
      h[p] = rng_subset(&r, deck, k);
      deck &= ~h[p];
    }
    int leader = rng_below(&r, 3);
    int n = rng_below(&r, 3), t[3];
    Pos pos = {{cards_to_bits(h[0], g), cards_to_bits(h[1], g), cards_to_bits(h[2], g)}, leader, 0, {0, 0}};
    for (int j = 0; j < n; j++) {
      u32 legal = bits_to_cards(pos_legal(&pos, g), g);
      u32 pick = rng_subset(&r, legal, 1);
      h[pos_turn(&pos)] &= ~pick;
      t[j] = LOW(pick);
      pos_play(&pos, card_to_bit(t[j], g), g);
    }
    int want = ref(h, leader, n, t, g);
    solver_layout(s, g, &pos);
    int got = g == NULLGAME ? solve_null(s, &pos) : solve_exact(s, &pos, rng_below(&r, 100));
    if (want != got) {
      printf("MISMATCH round %d game %d cards %d n %d leader %d: want %d got %d\n", i, g, k, n, leader, want, got);
      for (int p = 0; p < 3; p++) printf("  %d: ", p), print_cards(stdout, h[p]), printf("\n");
      return 1;
    }
    checked[g == NULLGAME ? 2 : g == GRAND]++;
    if (g != NULLGAME) {
      solver_layout(s, g, &pos);
      for (int j = 0; j < 3; j++) {
        int need = rng_below(&r, 121);
        int v = solve_bound(s, &pos, need);
        if ((v >= need) != (want >= need) || (v >= need ? v > want : v < want))
          return printf("BOUND mismatch need %d v %d want %d\n", need, v, want), 1;
        bounds++;
      }
    }
    /* the best of the reduced move list must reach the same value */
    int me = pos_turn(&pos), best = me == 0 ? -1 : 1000;
    solver_layout(s, g, &pos);
    for (u32 m = pos_moves(&pos, g); m; m &= m - 1) {
      Pos q = pos;
      int p = pos_play(&q, LOW(m), g);
      int v;
      if (g == NULLGAME)
        v = p ? 0 : solve_null(s, &q);
      else
        v = p + solve_exact(s, &q, 60);
      if (me == 0 ? v > best : v < best) best = v;
      moves++;
    }
    if (best != want) return printf("MOVE mismatch %d vs %d\n", best, want), 1;
  }
  solver_free(s);
  printf("ok: %ld suit, %ld Grand, %ld Null endgames, %ld bound queries, %ld moves\n", checked[0], checked[1],
         checked[2], bounds, moves);
  return 0;
}
