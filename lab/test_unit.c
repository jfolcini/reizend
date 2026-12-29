/*
 * Checks the parts one by one: card numbers, points, random sets, hand counts, the evaluator, the rules at the table,
 * the players and the threads. What the solver finds is compared with a second solver in test_solver.c, and what the
 * players may know is checked over whole games in test_play.c.
 *
 *   test_unit [--weights lab/weights.txt]
 */
#include "cards.h"
#include <math.h>
#include <sys/wait.h>
#include <unistd.h>

static int failed, checked;
#define CHECK(what)                                                            \
  do {                                                                         \
    checked++;                                                                 \
    if (!(what)) {                                                             \
      failed++;                                                                \
      fprintf(stderr, "%s:%d: %s: %s\n", __FILE__, __LINE__, __func__, #what); \
    }                                                                          \
  } while (0)

#define ALL_CARDS 0xFFFFFFFFu
static u32 cards(const char *text) { return parse_cards(text, 0); }
static int card(const char *text) { return LOW(parse_cards(text, 1)); }
static int near(double a, double b) { return fabs(a - b) < 1e-4; }

/* ---- cards ---- */

static void sets_of_cards(void) {
  Rng r = rng_for(1, 0);
  CHECK(card_points(ALL_CARDS) == 120);
  for (int game = 0; game <= NULLGAME; game++) {
    for (int i = 0; i < 200; i++) {
      u32 set = rng_subset(&r, ALL_CARDS, rng_below(&r, 33)), bits = 0;
      for (u32 m = set; m; m &= m - 1) bits |= 1u << card_to_bit(LOW(m), game);
      CHECK(cards_to_bits(set, game) == bits);
      CHECK(bits_to_cards(bits, game) == set);
      if (game != NULLGAME) CHECK(bits_points(bits) == card_points(set));
    }
  }
  /* In every trump game the jacks are on top, clubs first, then the suit. */
  CHECK(card_to_bit(card("CJ"), GRAND) == 31 && card_to_bit(card("DJ"), 1) == 28 && card_to_bit(card("HA"), 1) == 27);
  /* In Null the ten stands below the jack. */
  CHECK(card_to_bit(card("S10"), NULLGAME) < card_to_bit(card("SJ"), NULLGAME));
}

static void random_numbers(void) {
  Rng a = rng_for(5, 7), b = rng_for(5, 7), c = rng_for(5, 8);
  u64 first = rng_next(&a);
  CHECK(first == rng_next(&b));
  CHECK(first != rng_next(&c));
  int seen[6] = {0};
  for (int i = 0; i < 6000; i++) {
    int k = rng_below(&a, 6);
    CHECK(k >= 0 && k < 6);
    seen[(unsigned)k % 6]++;
    double u = rng_unit(&a);
    CHECK(u >= 0 && u < 1);
  }
  for (int i = 0; i < 6; i++) CHECK(seen[i] > 850 && seen[i] < 1150);

  const u32 from = cards("C7 SA HJ D9 DQ");
  int drawn[32] = {0};
  for (int i = 0; i < 5000; i++) {
    u32 two = rng_subset(&a, from, 2);
    CHECK(POP(two) == 2 && !(two & ~from));
    for (; two; two &= two - 1) drawn[LOW(two)]++;
  }
  for (u32 m = from; m; m &= m - 1) CHECK(drawn[LOW(m)] > 1800 && drawn[LOW(m)] < 2200);
  CHECK(rng_subset(&a, from, 5) == from && rng_subset(&a, from, 0) == 0);
}

/* ---- the command line ---- */

/* How the program ends when it does this. In a child process, because it would be this one otherwise. */
static int ends(void (*run)(const char *), const char *text) {
  fflush(NULL);
  pid_t child = fork();
  if (child == 0) {
    /* What it says about the mistake is not for this terminal. */
    if (!freopen("/dev/null", "w", stderr)) exit(99);
    run(text);
    exit(0);
  }
  int status = 0;
  return child > 0 && waitpid(child, &status, 0) == child && WIFEXITED(status) ? WEXITSTATUS(status) : -1;
}
static int stops(void (*run)(const char *), const char *text) { return ends(run, text) == 1; }
static void read_ten(const char *text) { parse_cards(text, 10); }
static void read_any(const char *text) { parse_cards(text, 0); }
static void read_game(const char *text) { parse_game(text); }

static void command_line(void) {
  CHECK(cards("CJ,SA S10") == (1u << 31 | 1u << 22 | 1u << 21));
  CHECK(cards("") == 0);
  for (int g = 0; g < 6; g++) CHECK(parse_game((const char[]){GAME_LETTERS[g], 0}) == g);
  CHECK(stops(read_any, "CJ,X9") && stops(read_any, "CJ,CJ") && stops(read_ten, "CJ,SA"));
  CHECK(!stops(read_ten, "CJ,SJ,HJ,DJ,CA,C10,CK,CQ,C9,C8"));
  CHECK(stops(read_game, "") && stops(read_game, "X") && stops(read_game, "GG") && !stops(read_game, "G"));

  char line[] = "program --n 12 --temp 0.5 --threads 99 --seed 18446744073709551615 --last";
  char *args[16];
  int n = 0;
  for (char *rest = NULL, *w = strtok_r(line, " ", &rest); w; w = strtok_r(NULL, " ", &rest)) args[n++] = w;
  CHECK(arg_int(n, args, "--n", 3) == 12 && arg_int(n, args, "--missing", 3) == 3);
  CHECK(near(arg_num(n, args, "--temp", 1), 0.5) && near(arg_num(n, args, "--missing", 1), 1));
  CHECK(arg_seed(n, args, 1) == UINT64_MAX && arg_seed(1, args, 9) == 9);
  CHECK(arg_threads(n, args, 1) == MAX_THREADS && arg_threads(1, args, 0) == 1 && arg_threads(1, args, 3) == 3);
  CHECK(arg_str(n, args, "--last", NULL) == NULL); /* a name without a value */
  setenv("LAB_TEST_UNIT", "7", 1);
  CHECK(env_int("LAB_TEST_UNIT", 1) == 7);
  unsetenv("LAB_TEST_UNIT");
  CHECK(env_int("LAB_TEST_UNIT", 1) == 1);
}

/* ---- counting a hand ---- */

static void counting(void) {
  enum { HEARTS = 1, CLUBS = 3 };
  CHECK(matadors(cards("CJ SJ DJ HA"), HEARTS) == 2);
  CHECK(matadors(cards("DJ HA"), HEARTS) == 3);
  CHECK(matadors(cards("CJ SJ HJ DJ HA H10 HQ"), HEARTS) == 6);
  CHECK(matadors(cards("CJ SJ HJ DJ HA H10"), GRAND) == 4);
  CHECK(matadors(cards("SA"), GRAND) == 4);

  /* six trumps, ace and ten of trumps, two jack tricks: 10; then the side suits */
  const char *trumps = "CJ SJ CA C10 C9 C8";
  char hand[64];
  static const struct {
    const char *side;
    double points;
  } SIDE[] = {{"SA S10 SK H7", 2.5}, {"SA S10 S9 H7", 2},  {"SA S9 S8 H7", 1}, {"S10 SK S8 H7", 1},
              {"S10 S9 S8 H7", 0.5}, {"SK SQ S8 H7", 0.5}, {"SK SQ H7 D7", 0}, {"SA HA D7 D8", 2}};
  for (unsigned i = 0; i < sizeof SIDE / sizeof SIDE[0]; i++) {
    snprintf(hand, sizeof hand, "%s %s", trumps, SIDE[i].side);
    CHECK(near(club_count(cards(hand), CLUBS, 0), 10 + SIDE[i].points));
    CHECK(near(club_count(cards(hand), CLUBS, 1), 10.5 + SIDE[i].points));
  }
  /* A jack above that is missing costs one of the jacks below. */
  CHECK(near(club_count(cards("SJ HJ C9 C8 C7 D7 D8 H7 H8 S7"), CLUBS, 0), 6));

  Rng r = rng_for(3, 3);
  u32 left = 0, right = 0;
  const u32 twelve = rng_subset(&r, ALL_CARDS, 12);
  deal_others(&r, twelve, &left, &right);
  CHECK(POP(left) == 10 && POP(right) == 10 && (left ^ right ^ twelve) == ALL_CARDS);
}

/* ---- the evaluator ---- */

static void load_and_say(const char *path) { exit(-weights_load(path)); }
/* What weights_load answers to a file with this text. */
static int loads(const char *text) {
  char path[] = "/tmp/lab-weights-XXXXXX";
  int file = mkstemp(path);
  FILE *f = file < 0 ? NULL : fdopen(file, "w");
  if (!f) fail("cannot write ", path);
  fputs(text, f);
  fclose(f);
  int answer = -ends(load_and_say, path);
  unlink(path);
  return answer;
}

static void broken_weights(const char *good) {
  CHECK(weights_load("/nowhere/weights.txt") == -1);
  CHECK(loads("nonsense 3 1 2 3") == -2);     /* a table nobody knows */
  CHECK(loads("s_cnt 3 1 2 3") == -2);        /* of the wrong size */
  CHECK(loads("s_fore 6 1 2 3") == -3);       /* cut off */
  CHECK(loads("s_fore 6 1 2 3 4 5 6") == -4); /* tables are missing */
  CHECK(weights_load(good) == 0);
}

static void evaluator(void) {
  CHECK(LOSERS[0] == 0 && LOSERS[127] == 0 && LOSERS[1] == 1 && LOSERS[64] == 0 && LOSERS[0x51] == 2);
  /* With the ace away the ten is the highest card. */
  CHECK(promote(1u << 5, 1u << 6) == 1u << 6);
  CHECK(promote(1u << 6 | 1u << 2, 1u << 3) == (1u << 6 | 1u << 3));
  CHECK(promote(1u << 4 | 1u << 3, 1u << 6 | 1u << 5) == (1u << 6 | 1u << 5));
  CHECK(near(sigmoid(0), 0.5) && sigmoid(9) > 0.99 && near(sigmoid(2) + sigmoid(-2), 1));

  /* More trumps, or an ace for a seven, never look worse in hands as clear as these. */
  const u32 strong = cards("CJ SJ HJ DJ CA C10 CK SA S10 HA"), weak = cards("D7 D8 H7 H8 S7 S8 S9 C7 C8 HQ");
  CHECK(eval_cards(strong, 0, 3, 1) > 3 && eval_cards(weak, 0, 3, 1) < -3);
  CHECK(eval_cards(strong, 0, GRAND, 1) > 3 && eval_cards(weak, 0, GRAND, 0) < -3);
  CHECK(eval_cards(weak, 0, NULLGAME, 0) > eval_cards(strong, 0, NULLGAME, 0));
}

static void discards(void) {
  Rng r = rng_for(11, 0);
  for (int i = 0; i < 60; i++) {
    const u32 twelve = rng_subset(&r, ALL_CARDS, 12);
    int game = i % 6, fore = rng_below(&r, 2);
    u32 skat = 0;
    float said = best_discard(twelve, game, fore, &skat), best = -1e9f;
    const u32 pool = bits_to_cards(discard_pool(cards_to_bits(twelve, game), game), game);
    for (int a = 0; a < 32; a++)
      for (int b = 0; b < a; b++) {
        u32 two = 1u << a | 1u << b;
        if ((two & pool) != two) continue;
        float v = eval_cards(twelve & ~two, two, game, fore);
        if (v > best) best = v;
      }
    CHECK(POP(skat) == 2 && !(skat & ~twelve));
    CHECK(near((double)said, (double)best) && near((double)eval_cards(twelve & ~skat, skat, game, fore), (double)best));
    CHECK(near((double)best_discard(twelve, game, fore, NULL), (double)best));
  }
  /* Trumps stay in the hand as long as there are two other cards. */
  CHECK(discard_pool(ALL_CARDS, 0) == 0x001FFFFFu && discard_pool(ALL_CARDS, GRAND) == 0x0FFFFFFFu);
  CHECK(discard_pool(0xFFE00001u, 0) == 0xFFE00001u && discard_pool(ALL_CARDS, NULLGAME) == ALL_CARDS);
}

/* ---- the rules at the table ---- */

static void play_named(Table *t, const char *names) {
  char copy[128];
  snprintf(copy, sizeof copy, "%s", names);
  for (char *rest = NULL, *c = strtok_r(copy, " ", &rest); c; c = strtok_r(NULL, " ", &rest)) {
    int bit = card_to_bit(card(c), t->game);
    CHECK(pos_legal(&t->pos, t->game) >> bit & 1);
    table_play(t, bit);
  }
}

static void rules(void) {
  enum { CLUBS = 3 };
  const u32 hands[3] = {cards("CJ SJ CA C10 CK C9 SA HA H10 D7"), cards("HJ CQ C8 S10 SK HK HQ DA DK D8"),
                        cards("DJ C7 SQ S9 S8 S7 H9 H8 H7 D10")};
  const u32 skat = cards("DQ D9");
  Table t;
  table_init(&t, CLUBS, hands, skat, 0);
  CHECK(table_result(&t) == -1 && pos_turn(&t.pos) == 0);
  CHECK(bits_to_cards(pos_legal(&t.pos, CLUBS), CLUBS) == hands[0]);
  play_named(&t, "CJ");
  /* A jack is a trump and has to be followed with trumps. */
  CHECK(bits_to_cards(pos_legal(&t.pos, CLUBS), CLUBS) == cards("HJ CQ C8"));
  play_named(&t, "C8 C7");
  CHECK(t.taken == 2 && t.lost == 0 && t.pos.leader == 0);
  play_named(&t, "D7 DA D10");
  CHECK(t.taken == 2 && t.lost == 21 && t.pos.leader == 1);
  play_named(&t, "HK H7 HA");
  CHECK(t.taken == 17 && t.pos.leader == 0);
  play_named(&t, "SJ CQ DJ");
  CHECK(t.taken == 24);
  play_named(&t, "CA HJ");
  /* The third player has no trump left and may play anything. */
  CHECK(pos_legal(&t.pos, CLUBS) == t.pos.h[2]);
  play_named(&t, "H8");
  CHECK(t.voids[2] == 1 << 4 && t.voids[1] == 0 && t.lost == 34 && t.pos.leader == 1);
  CHECK(POP(t.played) == 15 && POP(t.shown[0]) == 5);

  /* 61 points win and 60 lose; the skat belongs to the declarer. */
  t.taken = 57, t.lost = 59;
  CHECK(table_result(&t) == -1);
  t.taken = 58;
  CHECK(table_result(&t) == 1);
  t.taken = 57, t.lost = 60;
  CHECK(table_result(&t) == 0);

  /* Null: jacks belong to their suits, and one trick is one too many. */
  const u32 low[3] = {cards("S7 S8 S9 H7 H8 H9 D7 D8 D9 CJ"), cards("C7 C8 SA SK SQ HA HK HQ DA DK"),
                      cards("C9 C10 SJ S10 HJ H10 DJ D10 DQ CQ")};
  table_init(&t, NULLGAME, low, cards("CK CA"), 1);
  play_named(&t, "C7");
  CHECK(bits_to_cards(pos_legal(&t.pos, NULLGAME), NULLGAME) == cards("C9 C10 CQ"));
  play_named(&t, "C9 CJ");
  CHECK(t.taken == 1 && table_result(&t) == 0);

  /* Of cards next to each other only one is a move, but any of them is legal. */
  Pos p = {{cards_to_bits(cards("S7 S8 S9 HA"), GRAND), cards_to_bits(cards("D7 D8 D9 DQ"), GRAND),
            cards_to_bits(cards("C7 C8 C9 CQ"), GRAND)},
           0,
           0,
           {0, 0}};
  CHECK(POP(pos_legal(&p, GRAND)) == 4 && POP(pos_moves(&p, GRAND)) == 2);
}

/* ---- the players ---- */

static void clear_games(Solver *s) {
  const Skill k = SKILL_DEFAULT;
  /* All jacks, all aces and tens: nobody loses this. */
  const u32 sure = cards("CJ SJ HJ DJ CA C10 SA S10 HA H10");
  Rng r = rng_for(2, 0);
  for (int leader = 0; leader < 3; leader++) {
    u32 left = 0, right = 0;
    const u32 skat = cards("D7 D8");
    deal_others(&r, sure | skat, &left, &right);
    CHECK(wins_open(s, GRAND, sure, skat, left, right, leader));
    CHECK(wins_played(s, GRAND, sure, skat, left, right, leader, &k, play_seed(1, leader)));
    /* The same cards are hopeless as Null. */
    CHECK(!wins_open(s, NULLGAME, sure, skat, left, right, leader));
    CHECK(!wins_played(s, NULLGAME, sure, skat, left, right, leader, &k, 5));
  }
  CHECK(solver_nodes(s) > 0);
}

static void same_seed(Solver *s) {
  const Skill k = SKILL_DEFAULT;
  Rng r = rng_for(2, 1);
  /* The same seed is the same game, card by card. */
  for (int i = 0; i < 6; i++) {
    u32 h[3], skat = 0;
    int game = 0;
    double p = declared(&r, i % 2 ? -1 : i, i % 3, LO, HI, h, &skat, &game);
    CHECK(p >= LO && p <= HI && (h[0] ^ h[1] ^ h[2] ^ skat) == ALL_CARDS);
    CHECK(i % 2 ? game < GRAND : game == i);
    Table a, b;
    table_init(&a, game, (const u32 *)h, skat, i % 3);
    b = a;
    CHECK(play_out(s, &a, &k, 42) == play_out2(s, &b, &k, &k, 42));
    CHECK(a.played == b.played && a.shown[1] == b.shown[1] && a.taken == b.taken);
  }
}

static void open_null(Solver *s) {
  const Skill k = SKILL_DEFAULT;
  Rng r = rng_for(2, 2);
  /* Open Null: the defenders see the declarer's cards, and only the skat is unknown. */
  const u32 hands[3] = {cards("S7 S8 S9 H7 H8 H9 D7 D8 D9 C7"), cards("C8 CA SA SK SQ HA HK HQ DA DK"),
                        cards("C9 C10 SJ S10 HJ H10 DJ D10 DQ CQ")};
  Table t;
  table_init(&t, NULLGAME, hands, cards("CK CJ"), 1);
  t.open = 1;
  u32 guess[8][3], skats[8];
  double weight[8];
  CHECK(sample_layouts(&t, &k, &r, 8, guess, skats, weight) == 8);
  for (int i = 0; i < 8; i++) {
    CHECK(guess[i][0] == t.pos.h[0] && guess[i][1] == t.pos.h[1]);
    CHECK(POP(skats[i]) == 2 && (guess[i][0] ^ guess[i][1] ^ guess[i][2] ^ skats[i]) == ALL_CARDS);
  }

  /* `only` leaves no other card. */
  Choice c;
  const u32 only = cards_to_bits(cards("SK"), NULLGAME);
  CHECK(choose_card(s, &t, &k, &r, only, &c) == LOW(only) && c.n == 1);
  CHECK(c.win[0] >= 0 && c.win[0] <= 1);
}

/* ---- threads and statistics ---- */

typedef struct {
  atomic_int times[1000];
  atomic_int strangers;
} Visits;
static void visit(void *ctx, int thread, long item) {
  Visits *v = ctx;
  if (thread < 0 || thread >= 4) v->strangers++;
  v->times[item]++;
}
static void threads(void) {
  static Visits v;
  for (int n = 1; n <= 4; n++) parallel(1000, n, 7, visit, &v);
  parallel(0, 4, 7, visit, &v);
  for (int i = 0; i < 1000; i++) CHECK(v.times[i] == 4);
  CHECK(v.strangers == 0);
  CHECK(near(share(1, 4), 0.25) && near(share_error(0.5, 100), 0.05));
  double wall = now(), work = cpu();
  CHECK(now() >= wall && cpu() >= work);
}

int main(int argc, char **argv) {
  const char *weights = arg_str(argc, argv, "--weights", "lab/weights.txt");
  sets_of_cards();
  random_numbers();
  command_line();
  counting();
  broken_weights(weights);
  evaluator();
  discards();
  rules();
  Solver *s = solver_new(14);
  clear_games(s);
  same_seed(s);
  open_null(s);
  solver_free(s);
  threads();
  if (failed) return fprintf(stderr, "%d of %d checks failed\n", failed, checked), 1;
  printf("ok: %d checks\n", checked);
  return 0;
}
