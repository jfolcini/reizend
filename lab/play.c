#include "play.h"

const Skill SKILL_DEFAULT = {12, 8, 40, 0.4, 0.0, WIDTH_PLAY};

static inline int class_of(int bit, int game) {
  if (game == NULLGAME) return bit >> 3;
  if (bit >= 28 || (game < 4 && bit >= 21)) return 4;
  return bit / 7;
}
static inline u32 class_mask(int c, int game) {
  if (game == NULLGAME) return c < 4 ? 0xFFu << (8 * c) : 0;
  if (c == 4) return game < 4 ? 0xFFE00000u : 0xF0000000u;
  if (game < 4 && c == 3) return 0;
  return 0x7Fu << (7 * c);
}
static inline u32 void_mask(u8 voids, int game) {
  u32 m = 0;
  for (int c = 0; c < 5; c++)
    if (voids >> c & 1) m |= class_mask(c, game);
  return m;
}

void table_init(Table *t, int game, const u32 hands[3], u32 skat, int leader) {
  memset(t, 0, sizeof *t);
  t->game = game;
  for (int i = 0; i < 3; i++) t->start[i] = t->pos.h[i] = cards_to_bits(hands[i], game);
  t->skat = cards_to_bits(skat, game);
  t->pos.leader = t->first = leader;
}

int table_result(const Table *t) {
  if (t->game == NULLGAME) {
    if (t->taken) return 0;
    return t->pos.h[0] || t->pos.n ? -1 : 1;
  }
  int have = t->taken + bits_points(t->skat);
  if (have >= 61) return 1;
  if (t->lost >= 60) return 0;
  return -1;
}

void table_play(Table *t, int bit) {
  int me = pos_turn(&t->pos), g = t->game;
  if (t->pos.n > 0) {
    int c = class_of(t->pos.c[0], g);
    if (class_of(bit, g) != c) t->voids[me] |= (u8)(1 << c);
  }
  t->played |= 1u << bit;
  t->shown[me] |= 1u << bit;
  int pts = 0;
  if (t->pos.n == 2 && g != NULLGAME) pts = BIT_PTS[t->pos.c[0]] + BIT_PTS[t->pos.c[1]] + BIT_PTS[bit];
  int done = t->pos.n == 2;
  int got = pos_play(&t->pos, bit, g);
  t->taken += got;
  if (done && t->pos.leader != 0) t->lost += pts;
}

/* log(n choose k) for small n */
static double LCH[33][33];
__attribute__((constructor)) static void init_lch(void) {
  double lf[34];
  lf[0] = 0;
  for (int i = 1; i < 34; i++) lf[i] = lf[i - 1] + log(i);
  for (int n = 0; n < 33; n++)
    for (int k = 0; k <= n; k++) LCH[n][k] = lf[n] - lf[k] - lf[n - k];
}

/*
 * Layouts for the declarer: the skat is his own, so the unseen cards are split between the defenders at random,
 * respecting the suits they have shown to be out of.
 */
static int sample_declarer(const Table *t, Rng *r, int want, u32 (*hands)[3], u32 *skat, double *weight) {
  u32 unseen = ~(t->start[0] | t->skat | t->played);
  int n1 = POP(t->pos.h[1]);
  u32 no1 = unseen & void_mask(t->voids[1], t->game), no2 = unseen & void_mask(t->voids[2], t->game);
  u32 free = unseen & ~no1 & ~no2;
  int need = n1 - POP(no2);
  for (int i = 0; i < want; i++) {
    u32 h1 = no2 | rng_subset(r, free, need);
    hands[i][0] = t->pos.h[0];
    hands[i][1] = h1;
    hands[i][2] = unseen & ~h1;
    skat[i] = t->skat;
    weight[i] = 1;
  }
  return want;
}

static inline float plaus(float x) { return x < -12 ? 6e-6f : expf(x); }

/*
 * Layouts for a defender. Partner's cards are drawn first, with fewer trumps than pure chance would give him,
 * and what is left belongs to the declarer. Each layout is then weighed by how well the declarer's twelve
 * cards explain that he plays this game and by how sensible the two cards in the skat are, and a few layouts are
 * kept in proportion to that weight.
 */
static int sample_defender(const Table *t, const Skill *k, Rng *r, int want, u32 (*hands)[3], u32 *skat,
                           double *weight) {
  enum { MAXC = 256 };
  int me = pos_turn(&t->pos), mate = 3 - me, g = t->game;
  u32 unseen = ~(t->start[me] | t->played);
  u32 trump = class_mask(4, g);
  u32 no_mate = unseen & void_mask(t->voids[mate], g);
  u32 no_decl = unseen & void_mask(t->voids[0], g);
  int nm = POP(t->pos.h[mate]);
  /* Suits the declarer is out of can only be with partner or in the skat. */
  u32 fixed = no_decl & no_mate, half = no_decl & ~no_mate, free = unseen & ~no_decl & ~no_mate;
  u32 ft = free & trump, fs = free & ~trump;
  int nh = POP(half), nt = POP(ft), ns = POP(fs), room = 2 - POP(fixed);
  /* z cards of `half` lie in the skat, partner has c free trumps; hypergeometric, tilted towards the declarer */
  const double tilt = g == NULLGAME ? 0 : 0.9;
  double cum[40], sum = 0;
  u8 cz[40], cc[40];
  int cases = 0;
  for (int z = 0; z <= room && z <= nh; z++) {
    int left = nm - (nh - z);
    for (int c = 0; c <= nt; c++) {
      if (left - c < 0 || left - c > ns) continue;
      sum += exp(LCH[nh][z] + LCH[nt][c] + LCH[ns][left - c] - tilt * c);
      cum[cases] = sum;
      cz[cases] = (u8)z;
      cc[cases++] = (u8)c;
    }
  }
  if (!cases) return 0;
  int K = k->candidates > MAXC ? MAXC : k->candidates;
  u32 cm[MAXC], cs[MAXC];
  double cw[MAXC], total = 0;
  int fore = t->first == 0;
  for (int i = 0; i < K; i++) {
    double x = rng_unit(r) * sum;
    int q = 0;
    while (q < cases - 1 && cum[q] < x) q++;
    u32 away = rng_subset(r, half, cz[q]);
    int c = cc[q];
    u32 m = (half & ~away) | rng_subset(r, ft, c) | rng_subset(r, fs, nm - (nh - cz[q]) - c);
    u32 must = fixed | away;
    u32 rest = unseen & ~m; /* the declarer's cards and the skat */
    u32 twelve = rest | t->shown[0];
    float v[66], best = -1e9f;
    u32 d[66];
    int n = 0;
    u32 pool = discard_pool(twelve, g) | must;
    for (u32 a = pool; a; a &= a - 1)
      for (u32 b = a & (a - 1); b; b &= b - 1) {
        u32 pair = (a & -a) | (b & -b);
        d[n] = pair;
        v[n] = eval_bits(twelve & ~pair, pair, g, fore);
        if (v[n] > best) best = v[n];
        n++;
      }
    double all = 0, fit = 0;
    float e[66];
    for (int j = 0; j < n; j++) {
      e[j] = plaus((v[j] - best) / (float)k->temp);
      all += (double)e[j];
      if ((d[j] & ~rest) || (must & ~d[j]))
        e[j] = 0;
      else
        fit += (double)e[j];
    }
    if (fit <= 0) { /* everything he could have put away has been played: the rest are trumps */
      cm[i] = m;
      cs[i] = rng_subset(r, rest, 2) | must;
      while (POP(cs[i]) > 2) cs[i] &= ~rng_subset(r, cs[i] & ~must, 1);
      cw[i] = 1e-12;
      total += cw[i];
      continue;
    }
    double y = rng_unit(r) * fit;
    int pick = 0;
    for (int j = 0; j < n; j++)
      if (e[j] > 0) {
        pick = j;
        y -= (double)e[j];
        if (y <= 0) break;
      }
    cm[i] = m;
    cs[i] = d[pick];
    cw[i] = fit / all * sigmoid(2.0 * ((double)best - k->take)) * exp(tilt * c) + 1e-12;
    total += cw[i];
  }
  /* systematic resampling; equal picks are merged into one layout with a larger weight */
  int out = 0, last = -1, i = 0;
  double step = total / want, at = rng_unit(r) * step, acc = 0;
  for (int j = 0; j < want; j++) {
    while (i < K - 1 && acc + cw[i] < at) acc += cw[i++];
    if (i == last)
      weight[out - 1] += 1;
    else {
      hands[out][me] = t->pos.h[me];
      hands[out][mate] = cm[i];
      hands[out][0] = unseen & ~cm[i] & ~cs[i];
      skat[out] = cs[i];
      weight[out] = 1;
      out++;
      last = i;
    }
    at += step;
  }
  return out;
}

/* Null with open cards: a defender only has to guess which two cards are in the skat. */
static int sample_open(const Table *t, Rng *r, int want, u32 (*hands)[3], u32 *skat, double *weight) {
  int me = pos_turn(&t->pos), mate = 3 - me;
  u32 unseen = ~(t->start[me] | t->played | t->pos.h[0]);
  u32 no = unseen & void_mask(t->voids[mate], t->game);
  int nm = POP(t->pos.h[mate]);
  for (int i = 0; i < want; i++) {
    u32 m = rng_subset(r, unseen & ~no, nm);
    hands[i][me] = t->pos.h[me];
    hands[i][mate] = m;
    hands[i][0] = t->pos.h[0];
    skat[i] = unseen & ~m;
    weight[i] = 1;
  }
  return want;
}

int sample_layouts(const Table *t, const Skill *k, Rng *r, int want, u32 (*hands)[3], u32 *skat, double *weight) {
  if (pos_turn(&t->pos) == 0) return sample_declarer(t, r, want, hands, skat, weight);
  if (t->open) return sample_open(t, r, want, hands, skat, weight);
  return sample_defender(t, k, r, want, hands, skat, weight);
}

/* A card with a small number of points is given to the enemy, a big one to a friend. Decides exact ties only. */
static double habit(const Table *t, int c) {
  int g = t->game, me = pos_turn(&t->pos);
  if (g == NULLGAME) {
    int r = c & 7;
    if (t->pos.n == 0) return me == 0 ? r : -r - 2 * POP(t->pos.h[me] & class_mask(c >> 3, g));
    return r;
  }
  int p = BIT_PTS[c], trump = class_of(c, g) == 4;
  if (t->pos.n == 0) return -p - (trump && me ? 8 : 0);
  return -p - (trump ? 5 : 0) - 0.1 * (c % 7);
}

/* NOLINTNEXTLINE(readability-function-cognitive-complexity): one decision from the layouts to the card, step by step */
int choose_card(Solver *s, const Table *t, const Skill *k, Rng *r, u32 only, Choice *info) {
  int g = t->game, me = pos_turn(&t->pos);
  /* interchangeable from this player's point of view: cards he cannot see are assumed to be in play */
  u32 legal = pos_legal(&t->pos, g);
  if (only) legal &= only;
  Pos view = t->pos;
  u32 moves;
  {
    u32 mine = view.h[me], seen = t->played | (me == 0 ? t->skat : 0);
    u32 others = ~(mine | seen);
    view.h[(me + 1) % 3] = others;
    view.h[(me + 2) % 3] = 0;
    moves = pos_moves(&view, g);
    if (only) moves = (moves & only) ? moves & only : legal;
  }
  if (info) info->n = 0;
  if (!(moves & (moves - 1)) && !info) return LOW(moves);
  enum { MAXL = 64 };
  u32 hands[MAXL][3], skat[MAXL];
  double weight[MAXL];
  int early = POP(t->played) < 3;
  int want = early ? k->first : k->layouts;
  if (want > MAXL) want = MAXL;
  int n = sample_layouts(t, k, r, want, hands, skat, weight);
  int card[10], m = 0;
  double win[10] = {0}, soft[10] = {0}, tot = 0;
  for (u32 x = moves; x; x &= x - 1) card[m++] = LOW(x);
  Pos lay[MAXL];
  int need[MAXL];
  for (int i = 0; i < n; i++) {
    lay[i] = t->pos;
    for (int p = 0; p < 3; p++) lay[i].h[p] = hands[i][p];
    need[i] = g == NULLGAME ? 0 : 61 - t->taken - bits_points(skat[i]);
    tot += weight[i];
  }
  solver_width(s, k->width);
  double left = tot, best = 0;
  u32 alive = (1u << m) - 1; /* cards that can still catch up */
  for (int i = 0; i < n && (info || (alive & (alive - 1))); i++) {
    solver_layout(s, g, &lay[i]);
    left -= weight[i];
    for (int j = 0; j < m; j++) {
      if (!(alive >> j & 1)) continue;
      Pos q = lay[i];
      int got = pos_play(&q, card[j], g), good;
      if (g == NULLGAME)
        good = got ? 0 : solve_null(s, &q);
      else
        good = got + solve_bound(s, &q, need[i] - got) >= need[i];
      if ((me == 0) == good) win[j] += weight[i];
      if (win[j] > best) best = win[j];
    }
    /* Drop cards that cannot catch up any more, or that are three layouts behind after the first half. */
    if (!info)
      for (int j = 0; j < m; j++)
        if (win[j] + left < best - 1e-9 || (left <= tot / 2 && win[j] <= best - 3)) alive &= ~(1u << j);
  }
  /* Equal chances: prefer the card that also does well if the target were nine points harder or, when the game looks
   * lost anyway, nine points easier. A few layouts are enough for that. */
  int tied = 0;
  for (int j = 0; j < m; j++) tied += win[j] >= best - 1e-9;
  if (tied > 1 && g != NULLGAME) {
    int harder = me == 0 ? 9 : -9;
    const int shift[2] = {harder, -harder};
    int from = best <= 0.15 * tot, to = best >= 0.85 * tot ? 1 : 2;
    int some = info || n < 4 ? n : 4;
    for (int i = 0; i < some; i++) {
      solver_layout(s, g, &lay[i]);
      for (int d = from; d < to; d++)
        for (int j = 0; j < m; j++) {
          if (win[j] < best - 1e-9) continue;
          Pos q = lay[i];
          int target = need[i] + shift[d];
          int got = pos_play(&q, card[j], g);
          int good = got + solve_bound(s, &q, target - got) >= target;
          if ((me == 0) == good) soft[j] += weight[i];
        }
    }
  }
  int pick = 0;
  double top = -1e9;
  for (int j = 0; j < m; j++) {
    double sc = win[j] + 0.01 * soft[j] / (tot > 0 ? tot : 1) + 1e-5 * habit(t, card[j]);
    if (sc > top) top = sc, pick = j;
    if (info) info->card[j] = card[j], info->win[j] = tot > 0 ? win[j] / tot : 0, info->score[j] = sc;
  }
  if (info) info->n = m;
  return card[pick];
}

int play_out2(Solver *s, Table *t, const Skill *declarer, const Skill *defenders, u64 seed) {
  int res;
  while ((res = table_result(t)) < 0) {
    Rng r = rng_for(seed, 1000 + POP(t->played));
    table_play(t, choose_card(s, t, pos_turn(&t->pos) == 0 ? declarer : defenders, &r, 0, NULL));
  }
  return res;
}
int play_out(Solver *s, Table *t, const Skill *k, u64 seed) { return play_out2(s, t, k, k, seed); }
