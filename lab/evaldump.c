/* Writes hands with the log-odds computed by the C evaluator; tests/lab-eval.test.ts checks the TypeScript
 * version against them. Usage: evaldump lab/weights.txt 420 > data/lab/eval-fixture.json */
#include "common.h"

int main(int argc, char **argv) {
  if (argc < 3 || weights_load(argv[1])) return fprintf(stderr, "usage: evaldump weights n\n"), 1;
  int n = atoi(argv[2]);
  Rng r = rng_for(20240, 0);
  printf("{\"about\":\"Log-odds from lab/eval.h for the test that keeps src/ai/handEval.ts in step. "
         "[cards held, skat, game (6 = open Null), forehand, points in the skat, skat known, log-odds]\",\"rows\":[\n");
  for (int i = 0; i < n; i++) {
    int game = i % 7, g = rule_game(game), fore = rng_below(&r, 2), known = rng_below(&r, 4) != 0;
    u32 ten, skat;
    if (rng_below(&r, 2)) {
      u32 twelve = rng_subset(&r, 0xFFFFFFFFu, 12);
      best_discard(twelve, g, fore, &skat);
      ten = twelve & ~skat;
    } else {
      ten = rng_subset(&r, 0xFFFFFFFFu, 10);
      skat = rng_subset(&r, ~ten, 2);
    }
    int pts = card_points(skat);
    u32 t = cards_to_bits(ten, g), s = known ? cards_to_bits(skat, g) : 0;
    float v = game == OPEN_NULL ? eval_null(t, fore, 1)
              : g == NULLGAME   ? eval_null(t, fore, 0)
              : g == GRAND      ? eval_grand(t, s, pts, fore)
                                : eval_suit(t, s, pts, fore);
    printf("[\"");
    print_cards(stdout, ten);
    printf("\",\"");
    print_cards(stdout, skat);
    printf("\",%d,%d,%d,%d,%.4f]%s\n", game, fore, pts, known, (double)v, i + 1 < n ? "," : "");
  }
  printf("]}\n");
  return 0;
}
