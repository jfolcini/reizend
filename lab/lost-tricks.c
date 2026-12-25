/* Suit games chosen the way club players choose them (8.5 point count on ten cards, best of three players), played by
 * three sampling players to the last card. One CSV line per game. */
#include "play.h"

static int side_pts2(int m) { /* twice the club count for a side suit; m: bits 7 8 9 Q K 10 A */
  int a = m >> 6 & 1, t = m >> 5 & 1, k = m >> 4 & 1, q = m >> 3 & 1, low = m & 7;
  if (a && t && k) return 5;
  if (a && t) return 4;
  if (a) return 2;
  if (t && k) return 2;
  if (t) return 1;
  if (k && q && low) return 1;
  return 0;
}
static int sure2(u32 ten) {
  int debt = 0, tr = 0;
  for (int s = 3; s >= 0; s--)
    if (!(ten >> (s * 8 + 7) & 1))
      debt++;
    else if (debt > 0)
      debt--;
    else
      tr++;
  return 2 * tr;
}
static int count2(u32 ten, int g, int fore) {
  int n = 0;
  for (int c = 0; c < 32; c++)
    if (ten >> c & 1 && ((c & 7) == 7 || c >> 3 == g)) n++;
  int v = 2 * n + sure2(ten) + (fore ? 1 : 0);
  if (ten >> (g * 8 + 6) & 1) v += 2;
  if (ten >> (g * 8 + 5) & 1) v += 2;
  for (int s = 0; s < 4; s++)
    if (s != g) v += side_pts2(ten >> (8 * s) & 127);
  return v;
}

/* like choose_card, but once the game is decided everybody plays for points */
static int choose_points(Solver *s, const Table *t, const Skill *k, Rng *r) {
  if (table_result(t) < 0) return choose_card(s, t, k, r, 0, NULL);
  u32 legal = pos_legal(&t->pos, t->game);
  if (!(legal & (legal - 1))) return LOW(legal);
  static __thread u32 h[64][3], sk[64];
  static __thread double w[64];
  int n = sample_layouts(t, k, r, 8, h, sk, w), me = pos_turn(&t->pos);
  double best = -1e9;
  int pick = LOW(legal);
  for (u32 x = legal; x; x &= x - 1) {
    int c = LOW(x);
    double v = 0;
    for (int i = 0; i < n; i++) {
      Pos l = t->pos;
      for (int p = 0; p < 3; p++) l.h[p] = h[i][p];
      solver_layout(s, t->game, &l);
      int got = pos_play(&l, c, t->game);
      v += w[i] * (got + ((l.h[0] | l.h[1] | l.h[2]) ? solve_exact(s, &l, 20) : 0));
    }
    if (me) v = -v;
    if (v > best) best = v, pick = c;
  }
  return pick;
}

int main(int argc, char **argv) {
  long n = arg_int(argc, argv, "--n", 100);
  u64 seed = arg_int(argc, argv, "--seed", 1);
  int min2 = (int)arg_int(argc, argv, "--min2", 16);
  if (weights_load(arg_str(argc, argv, "--weights", "lab/weights.txt"))) return fprintf(stderr, "no weights\n"), 1;
  Solver *s = solver_new(17);
  long done = 0;
  for (long i = 0; done < n; i++) {
    Rng r = rng_for(seed, i);
    u32 deck = 0xFFFFFFFFu, h[3];
    for (int p = 0; p < 3; p++) h[p] = rng_subset(&r, deck, 10), deck &= ~h[p];
    int bp = -1, bv = -1;
    for (int p = 0; p < 3; p++)
      for (int g = 0; g < 4; g++) {
        int v = count2(h[p], g, p == 0);
        if (v > bv) bv = v, bp = p;
      }
    if (bv < min2) continue;
    u32 twelve = h[bp] | deck;
    int game = 0;
    u32 skat = 0;
    float be = -1e9f;
    for (int g = 0; g < 4; g++) {
      u32 sk;
      float v = best_discard(twelve, g, bp == 0, &sk);
      if (v > be) be = v, game = g, skat = sk;
    }
    u32 rel[3] = {twelve & ~skat, h[(bp + 1) % 3], h[(bp + 2) % 3]};
    Table t;
    table_init(&t, game, rel, skat, (3 - bp) % 3);
    int lostTricks = 0, nw = 0;
    char buf[400];
    int bl = 0;
    int seq[30], sq = 0;
    buf[0] = 0;
    int led = -1, who = -1;
    u64 sd = seed * 1000003 + i;
    while (t.pos.h[0] | t.pos.h[1] | t.pos.h[2]) {
      Rng rr = rng_for(sd, 1000 + POP(t.played));
      int c = choose_points(s, &t, &SKILL_DEFAULT, &rr);
      int l = t.lost, tk = t.taken, nn = t.pos.n;
      if (nn == 0) led = c >= 21, who = pos_turn(&t.pos);
      seq[sq++] = bit_to_card(c, game);
      table_play(&t, c);
      if (nn == 2) {
        int w = t.pos.leader == 0;
        int p = w ? t.taken - tk : t.lost - l;
        if (!w)
          lostTricks++;
        else
          nw++;
        bl += sprintf(buf + bl, ",%c%c%d:%d", w ? 'W' : 'L', led ? 'T' : 'S', who, p);
      }
    }
    int tr = POP(cards_to_bits(rel[0], game) >> 21), jk = POP(cards_to_bits(rel[0], game) >> 28);
    int pts = t.taken + bits_points(t.skat);
    printf("%ld,%d,%.1f,%.2f,%d,%d,%d,%d,%d,%d", i, game, bv / 2.0, be, tr, jk, (3 - bp) % 3, bits_points(t.skat), pts,
           lostTricks);
    printf("%s|", buf);
    for (int p = 0; p < 3; p++) {
      print_cards(stdout, rel[p]);
      printf("|");
    }
    print_cards(stdout, skat);
    printf("|");
    for (int j = 0; j < 30; j++) printf(j ? " %s" : "%s", CARD_NAME[seq[j]]);
    printf("\n");
    fflush(stdout);
    done++;
  }
  return 0;
}
