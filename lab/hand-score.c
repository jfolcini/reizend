/* What ten dealt cards bring in one game. A random skat is picked up, the evaluator chooses the two cards that go away,
 * and three sampling players who do not see each other's cards play the deal to the end.
 *
 * usage: hand-score <ten> <game> <leader> <deals> [seed]
 *   ten     CJ,SA,S10,...
 *   game    D H S C G N
 *   leader  0 the declarer, 1 the player on the left (declarer in rearhand), 2 the one on the right (middlehand)
 *   LAYOUTS in the environment: layouts per decision
 *
 * Prints the games won out of 100 and the average on a pub score sheet: the value if won, minus twice the value if
 * lost. The matadors are counted in all twelve cards; Schneider does not count. The same seed deals the same cards for
 * every game and leader, so rows can be compared. */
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

/* Base value times matadors plus one. `twelve` is the hand together with the skat. */
static int value_of(u32 twelve, int game) {
  static const int base[5] = {9, 10, 11, 12, 24};
  int order[11], n = 0, run = 0;
  if (game == NULLGAME) return 23;
  for (int s = 3; s >= 0; s--) order[n++] = 8 * s + 7;
  if (game != GRAND)
    for (int r = 6; r >= 0; r--) order[n++] = 8 * game + r;
  int with = twelve >> order[0] & 1;
  while (run < n && (int)(twelve >> order[run] & 1) == with) run++;
  return base[game] * (run + 1);
}

int main(int argc, char **argv) {
  const char *games = "DHSCGN";
  if (argc < 5 || !strchr(games, argv[2][0]))
    return fprintf(stderr, "usage: hand-score <ten> <game> <leader> <deals> [seed]\n"), 1;
  if (weights_load("lab/weights.txt")) return fprintf(stderr, "lab/weights.txt not found\n"), 1;
  u32 ten = parse(argv[1]);
  int game = strchr(games, argv[2][0]) - games, leader = atoi(argv[3]);
  long deals = atol(argv[4]), won = 0;
  u64 seed = argc > 5 ? strtoull(argv[5], NULL, 10) : 1;
  double sum = 0, squares = 0;
  Skill skill = SKILL_DEFAULT;
  if (getenv("LAYOUTS")) skill.layouts = atoi(getenv("LAYOUTS"));
  if (POP(ten) != 10) return fprintf(stderr, "need ten cards\n"), 1;
  Solver *s = solver_new(18);
  for (long i = 0; i < deals; i++) {
    Rng r = rng_for(seed, i);
    u32 twelve = ten | rng_subset(&r, ~ten, 2), away = 0, h[3];
    best_discard(twelve, game, leader == 0, &away);
    h[0] = twelve & ~away;
    h[1] = rng_subset(&r, ~twelve, 10);
    h[2] = ~twelve & ~h[1];
    Table t;
    table_init(&t, game, h, away, leader);
    int ok = play_out(s, &t, &skill, 31 + i), value = value_of(twelve, game);
    double x = ok ? value : -2 * value;
    won += ok;
    sum += x;
    squares += x * x;
  }
  double p = (double)won / deals, mean = sum / deals;
  printf("%-34s %c lead %d: won %5.1f%% +- %.1f, average %6.1f +- %.1f  (%ld deals)\n", argv[1], games[game], leader,
         100 * p, 100 * sqrt(p * (1 - p) / deals), mean, sqrt((squares / deals - mean * mean) / deals), deals);
  solver_free(s);
  return 0;
}
