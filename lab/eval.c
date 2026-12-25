#include "eval.h"

Weights W;
u8 LOSERS[128];

void eval_init(void) {
  for (int m = 0; m < 128; m++) {
    int n = POP(m), w = 0;
    for (int r = 6; r >= 0 && (m >> r & 1); r--) w++;
    LOSERS[m] = (u8)(n - w);
  }
}

int weights_load(const char *path) {
  FILE *f = fopen(path, "r");
  if (!f) return -1;
  char name[64];
  int n, seen = 0;
  W.g_noace[0] = 0; /* came later, older files do without it */
  int old = 1;
  while (fscanf(f, "%63s %d", name, &n) == 2) {
    float *dst = NULL;
    int want = 0;
#define X(nm, k) \
  if (!strcmp(name, #nm)) dst = W.nm, want = k;
    TABLES(X)
#undef X
    if (!dst || want != n) {
      fprintf(stderr, "%s: unexpected table %s %d\n", path, name, n);
      fclose(f);
      return -2;
    }
    for (int i = 0; i < n; i++)
      if (fscanf(f, "%f", &dst[i]) != 1) return fclose(f), -3;
    seen++;
    if (dst == W.g_noace) old = 0;
  }
  fclose(f);
  int all = 0;
#define X(nm, k) all++;
  TABLES(X)
#undef X
  eval_init();
  return seen == all - old ? 0 : -4;
}

u32 discard_pool(u32 twelve, int game) {
  if (game == NULLGAME) return twelve;
  u32 side = twelve & (game == GRAND ? 0x0FFFFFFFu : 0x001FFFFFu);
  return POP(side) >= 2 ? side : twelve;
}

float best_discard(u32 twelve, int game, int fore, u32 *skat) {
  u32 all = cards_to_bits(twelve, game);
  float best = -1e9f;
  u32 pick = 0;
  for (u32 a = discard_pool(all, game); a; a &= a - 1) {
    u32 x = a & -a;
    for (u32 b = a & (a - 1); b; b &= b - 1) {
      u32 d = x | (b & -b);
      float v = eval_bits(all & ~d, d, game, fore);
      if (v > best) best = v, pick = d;
    }
  }
  if (skat) *skat = bits_to_cards(pick, game);
  return best;
}
