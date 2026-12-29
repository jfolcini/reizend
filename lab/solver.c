/*
 * Alpha-beta with zero windows on 32-bit card sets. What makes it fast, in order of effect:
 *
 * - declarer_floor / defender_floor: points a side has for certain settle most positions without search;
 * - a hash table at trick boundaries. The key is the set of cards left plus the leader; that is enough because
 *   within one layout every card has a fixed owner. An entry holds a lower and an upper bound of the points the
 *   declarer still gets. Sevens, eights and nines (and jacks) are renamed so that positions that differ only in
 *   which dud is gone share an entry;
 * - neighboring cards of one hand with the same points are tried once, and a neighbor with other points is
 *   skipped when the difference in points cannot matter;
 * - the last player of a trick first looks for a card that leads to a position known to be good enough.
 */
#include "solver.h"

static u32 CLS[3][32]; /* follow class by card: [0] suit game, [1] Grand, [2] Null */
static u32 TRUMPS[3];
static u32 BEAT[3][32]; /* cards that beat a given card when played after it */
static u8 RED3[64], RED4[256];

struct Solver {
  u32 h[3];
  int kind;
  u32 trump;
  const u32 *cls;
  const u32 *beat;
  u64 *tt;
  u32 shift;
  u32 size;
  u32 gen;
  u64 nodes;
  u8 dud[4][8];                      /* remaining duds of a suit -> lowest set with the same owners in the same order */
  u8 jack[16];                       /* the same for the jacks */
  u8 max_leads[12], max_replies[12]; /* by number of cards held, see solver_width */
};

__attribute__((constructor)) static void init_tables(void) {
  for (int b = 0; b < 32; b++) {
    u32 side = 0x7Fu << (7 * (b / 7));
    CLS[0][b] = b >= 21 ? 0xFFE00000u : side;
    CLS[1][b] = b >= 28 ? 0xF0000000u : side;
    CLS[2][b] = 0xFFu << (b & ~7);
  }
  TRUMPS[0] = 0xFFE00000u;
  TRUMPS[1] = 0xF0000000u;
  TRUMPS[2] = 0;
  for (int k = 0; k < 3; k++)
    for (int b = 0; b < 32; b++) {
      u32 above = b == 31 ? 0 : ~((2u << b) - 1);
      BEAT[k][b] = (CLS[k][b] & above) | (TRUMPS[k] >> b & 1 ? 0 : TRUMPS[k]);
    }
  for (int bits = 3; bits <= 4; bits++)
    for (int p = 0; p < 1 << bits; p++)
      for (int h = 0; h < 1 << bits; h++) {
        int out = 0, prev = 0;
        for (int i = 0; i < bits; i++) {
          if (!(p >> i & 1)) continue;
          int mine = h >> i & 1;
          if (mine && !prev) out |= 1 << i;
          prev = mine;
        }
        if (bits == 3)
          RED3[p << 3 | h] = (u8)out;
        else
          RED4[p << 4 | h] = (u8)out;
      }
}

static inline int kind_of(int game) { return game == NULLGAME ? 2 : game == GRAND ? 1 : 0; }

Solver *solver_new(int tt_bits) {
  Solver *s = calloc(1, sizeof *s);
  u32 size = 1u << tt_bits;
  u64 *tt = aligned_alloc(64, sizeof(u64) * size);
  if (!s || !tt) {
    fprintf(stderr, "no memory for a table of %u entries\n", size);
    exit(1);
  }
  memset(tt, 0, sizeof(u64) * size);
  s->tt = tt;
  s->size = size;
  s->shift = (u32)(64 - tt_bits);
  solver_width(s, WIDTH_EXACT);
  return s;
}
void solver_free(Solver *s) {
  free(s->tt);
  free(s);
}
u64 solver_nodes(const Solver *s) { return s->nodes; }
void solver_width(Solver *s, int width) {
  for (int n = 0; n < 12; n++) {
    int leads = 99, replies = 99;
    if (width == WIDTH_WIDE && n >= 7) leads = 4, replies = 3;
    if (width == WIDTH_PLAY && n >= 6) leads = n >= 9 ? 2 : 3, replies = n >= 9 ? 1 : 2;
    s->max_leads[n] = (u8)leads;
    s->max_replies[n] = (u8)replies;
  }
}

/* Entry: key 32 | leader 2 | lower 7 | upper 7 | move 5 | generation 11 */
#define GEN_LIMIT 2047u

/* For every subset of n neighboring cards: the lowest subset with the same owners in the same order. An owner of 3
 * marks a card that is not in play. */
static void canon_table(u8 *out, int n, const u8 *owner) {
  int first[121];
  memset(first, -1, sizeof first);
  for (int m = 0; m < 1 << n; m++) {
    int seq = 0, dead = 0;
    for (int i = 0; i < n; i++)
      if (m >> i & 1) {
        if (owner[i] == 3) dead = 1;
        seq = seq * 3 + owner[i] + 1;
      }
    if (dead) {
      out[m] = (u8)m;
      continue;
    }
    if (first[seq] < 0) first[seq] = m;
    out[m] = (u8)first[seq];
  }
}

void solver_layout(Solver *s, int game, const Pos *p) {
  s->kind = kind_of(game);
  s->trump = TRUMPS[s->kind];
  s->cls = CLS[s->kind];
  s->beat = BEAT[s->kind];
  if (s->kind != 2) {
    u8 owner[4];
    for (int g = 0; g < 4; g++) {
      for (int i = 0; i < 3; i++) {
        int b = 7 * g + i;
        owner[i] = (p->h[0] >> b & 1) ? 0 : (p->h[1] >> b & 1) ? 1 : (p->h[2] >> b & 1) ? 2 : 3;
      }
      canon_table(s->dud[g], 3, owner);
    }
    for (int i = 0; i < 4; i++)
      owner[i] = (p->h[0] >> (28 + i) & 1) ? 0 : (p->h[1] >> (28 + i) & 1) ? 1 : (p->h[2] >> (28 + i) & 1) ? 2 : 3;
    canon_table(s->jack, 4, owner);
  }
  if (++s->gen > GEN_LIMIT) {
    memset(s->tt, 0, sizeof(u64) * s->size);
    s->gen = 1;
  }
}

static inline u32 reduce(u32 m, u32 all) {
  u32 out = m;
  for (int s = 0; s < 28; s += 7) {
    u32 d = (m >> s) & 7;
    if (d & (d - 1)) out ^= (d ^ RED3[((all >> s) & 7) << 3 | d]) << s;
  }
  u32 j = m >> 28;
  if (j & (j - 1)) out ^= (j ^ RED4[(all >> 28) << 4 | j]) << 28;
  return out;
}

/* Null: every pair of neighbors in one hand is interchangeable. */
static inline u32 reduce_null(u32 m, u32 all) {
  u32 out = 0;
  while (m) {
    int b = LOW(m);
    out |= 1u << b;
    /* skip the run of own cards that directly follow b among the cards still in play */
    u32 cls = 0xFFu << (b & ~7);
    u32 others = all & ~m & cls & ~((2u << b) - 1);
    u32 stop = others ? (others & -others) - 1 : 0xFFFFFFFFu;
    u32 run = m & cls & stop;
    m &= ~run;
  }
  return out;
}

static inline int beats(const Solver *s, int c, int best) { return s->beat[best] >> c & 1; }

/* Can hand h beat card `best` in a trick where class `cl` was led? */
static inline int can_beat(const Solver *s, u32 h, u32 cl, int best) {
  u32 f = h & cl;
  return ((f ? f : h) & s->beat[best]) != 0;
}

/* Reduced moves of a hand that has to follow class `cl` if it can. */
static inline u32 replies(u32 h, u32 cl, u32 all) {
  u32 f = h & cl;
  if (!f) return reduce(h, all);
  if (!(f & (f - 1))) return f;
  int sh = LOW(cl);
  u32 d = (f >> sh) & 7;
  if (d & (d - 1)) f ^= (d ^ RED3[((all >> sh) & 7) << 3 | d]) << sh;
  u32 j = f >> 28;
  if (j & (j - 1)) f ^= (j ^ RED4[(all >> 28) << 4 | j]) << 28;
  return f;
}

/* Moves sorted by score, best first; an entry is score * 32 + card. */
typedef struct {
  int n;
  int e[12];
} Moves;
#define CARD(m, i) ((m).e[i] & 31)

static inline void push(Moves *m, int c, int score) {
  int i = m->n++, e = score * 32 + c;
  while (i > 0 && m->e[i - 1] < e) {
    m->e[i] = m->e[i - 1];
    i--;
  }
  m->e[i] = e;
}

/*
 * Near-equal cards. If no other player's card lies between two cards of one hand, playing the one or the other
 * leads to the same game except that the points of the two cards are swapped. The results can then differ by at
 * most the difference in points, so one result bounds the other. STEP adds these differences up along a suit.
 */
static const u8 STEP[32] = {0, 0, 0, 3,  4,  10, 11, 0, 0, 0, 3,  4,  10, 11, 0,  0,
                            0, 3, 4, 10, 11, 0,  0,  0, 3, 4, 10, 11, 20, 20, 20, 20};
static inline int distance(int a, int b, u32 others) {
  if (a > b) {
    int t = a;
    a = b;
    b = t;
  }
  u32 between = ((1u << b) - 1) & ~((2u << a) - 1);
  if (others & between) return 1000;
  return STEP[b] - STEP[a];
}
/* Can move i be skipped because an earlier, similar move settles it? Updates the bound in *best. */
static inline int skip_similar(const Solver *s, const Moves *mv, const int *val, int i, int max, int need, u32 others,
                               int *best) {
  int c = mv->e[i] & 31;
  u32 cl = s->cls[c];
  for (int j = 0; j < i; j++) {
    int o = mv->e[j] & 31;
    if (!(cl >> o & 1) || val[j] < 0) continue;
    int d = distance(c, o, others);
    if (d == 1000) continue;
    if (max) {
      if (val[j] + d < need) {
        if (val[j] + d > *best) *best = val[j] + d;
        return 1;
      }
    } else if (val[j] - d >= need) {
      if (val[j] - d < *best) *best = val[j] - d;
      return 1;
    }
  }
  return 0;
}

static inline u64 make_key(const Solver *s, u32 all, int leader) {
  all = (all & 0x0F1E3C78u) | s->dud[0][all & 7] | (u32)s->dud[1][all >> 7 & 7] << 7 |
        (u32)s->dud[2][all >> 14 & 7] << 14 | (u32)s->dud[3][all >> 21 & 7] << 21 | (u32)s->jack[all >> 28] << 28;
  return (u64)all | (u64)leader << 32;
}
static inline u64 *slot_of(const Solver *s, u64 key) { return &s->tt[(key * 0x9E3779B97F4A7C15ull) >> s->shift]; }

#define ABOVE(set) (~((2u << HIGH(set)) - 1)) /* all cards above the highest of a non-empty set */

/* Points of the k most valuable cards of a hand. */
static inline int top_points(u32 h, int k) {
  int a = POP(h & M_A);
  if (k <= a) return 11 * k;
  int p = 11 * a;
  k -= a;
  a = POP(h & M_T);
  if (k <= a) return p + 10 * k;
  p += 10 * a;
  k -= a;
  a = POP(h & M_K);
  if (k <= a) return p + 4 * k;
  p += 4 * a;
  k -= a;
  a = POP(h & M_Q);
  if (k <= a) return p + 3 * k;
  p += 3 * a;
  k -= a;
  a = POP(h & M_J);
  return p + 2 * (k < a ? k : a);
}

/*
 * What the declarer gets at least. Some of his cards can never lose a trick: trumps above every trump of the
 * defenders and, once the defenders have no trumps (or he is on lead and can draw them all), every trump and
 * every side card nobody can beat, provided he can get the lead. Each of his other cards costs at most one
 * trick, and in those tricks the defenders can bring home at most their most valuable cards.
 */
static inline int declarer_floor(const Solver *s, int leader, int rem) {
  u32 mine = s->h[0], o1 = s->h[1], o2 = s->h[2], opp = o1 | o2, T = s->trump;
  u32 mt = mine & T, ot = opp & T;
  u32 safe = ot ? mt & ABOVE(ot) : mt;
  int draw = !ot;
  if (ot && leader == 0) {
    int a = POP(o1 & T), b = POP(o2 & T);
    draw = POP(safe) >= (a > b ? a : b);
  }
  /* Without a trump and off lead he may have to throw a good card away. */
  if (draw && (mt || leader == 0)) {
    safe = mt;
    for (int sh = 0; sh < (s->kind ? 28 : 21); sh += 7) {
      u32 cl = 0x7Fu << sh, m = mine & cl;
      if (!m) continue;
      u32 o = opp & cl;
      safe |= o ? m & ABOVE(o) : m;
    }
  }
  if (!safe) return 0;
  u32 open = mine & ~safe;
  int lose = POP(open);
  if (!lose) return rem;
  return rem - bits_points(open) - top_points(o1, lose) - top_points(o2, lose);
}

/*
 * What the defenders get at least: their trumps above every trump of the declarer win their tricks in any
 * case, and a defender on lead can cash the side cards that beat everything as long as the declarer follows.
 */
static inline int defender_floor(const Solver *s, int leader) {
  u32 d = s->h[0], T = s->trump, dt = d & T;
  u32 boss = (s->h[1] | s->h[2]) & T;
  if (dt) boss = HIGH(dt) == 31 ? 0 : boss & ABOVE(dt);
  int pts = bits_points(boss);
  if (leader == 0) return pts;
  u32 mine = s->h[leader], mate = s->h[3 - leader], others = d | mate;
  int side = 0, tricks = POP(mine & boss), first = 0;
  for (int sh = 0; sh < (s->kind ? 28 : 21); sh += 7) {
    u32 cl = 0x7Fu << sh, m = mine & cl;
    if (!m) continue;
    u32 dc = d & cl;
    if (!dc && dt) continue;
    u32 o = others & cl;
    u32 top = o ? m & ABOVE(o) : m;
    if (!top) continue;
    int k = POP(top);
    if (dt)
      for (int c = POP(dc); k > c; k--) top &= top - 1;
    int one = BIT_PTS[HIGH(top)] + (dc ? BIT_PTS[LOW(dc)] : 0);
    if (one > first) first = one;
    side += bits_points(top);
    for (int i = 0; i < k && dc; i++) side += BIT_PTS[LOW(dc)], dc &= dc - 1;
    tricks += k;
  }
  /* If partner may be forced to trump one of these tricks, only the first one is certain. */
  if ((mate & T) && tricks > 1 && POP(mate & ~T) < tricks) return pts + first;
  return pts + side;
}

static int search(Solver *s, int leader, int need, int rem);

/* Score of a card thrown on a trick the other side wins: cheap cards first. */
static inline int give(const Solver *s, int c) { return -BIT_PTS[c] * 4 - (s->trump >> c & 1 ? 6 : 0) - c % 7; }

/* Last player of a trick. Seat `w` is winning so far with card `cw`. */
static int third(Solver *s, int leader, int c0, int c1, int w, int cw, int need, int rem, u32 all) {
  int me = leader >= 1 ? leader - 1 : 2;
  u32 h = s->h[me];
  u32 m = replies(h, s->cls[c0], all);
  u32 win = s->beat[cw];
  int table = BIT_PTS[c0] + BIT_PTS[c1];
  if (!(m & (m - 1))) {
    int c = LOW(m), pts = table + BIT_PTS[c], to = (win & m) ? me : w;
    s->h[me] = h & ~m;
    int v = to == 0 ? pts + search(s, 0, need - pts, rem - pts) : search(s, to, need, rem - pts);
    s->h[me] = h;
    return v;
  }
  Moves mv;
  mv.n = 0;
  /* cards that keep the trick on my side */
  u32 mine = me != 0 && w != 0 ? m : m & win;
  for (u32 k = mine; k; k &= k - 1) {
    int c = LOW(k), p = BIT_PTS[c];
    int trump = s->trump >> c & 1;
    push(&mv, c, me == 0 ? 200 + p * 2 - (trump ? c - 20 : 0) : 200 + p * 4 - (trump ? c - 16 : 0));
  }
  for (u32 k = m & ~mine; k; k &= k - 1) push(&mv, LOW(k), give(s, LOW(k)));
  int cards = POP(h);
  if (mv.n > s->max_replies[cards]) mv.n = s->max_replies[cards];
  u32 left = all & ~(1u << c0 | 1u << c1);
  for (int i = 0; i < mv.n; i++) {
    int c = CARD(mv, i);
    int to = win >> c & 1 ? me : w;
    int gain = to == 0 ? table + BIT_PTS[c] : 0;
    u64 key = make_key(s, left & ~(1u << c), to);
    u64 e = *slot_of(s, key);
    if ((e & 0x3FFFFFFFFull) != key || (u32)(e >> 53) != s->gen) continue;
    if (me == 0) {
      int lo = gain + ((int)(e >> 34) & 127);
      if (lo >= need) return lo;
    } else {
      int hi = gain + ((int)(e >> 41) & 127);
      if (hi < need) return hi;
    }
  }
  int best = me == 0 ? -1 : 999;
  int val[12];
  for (int i = 0; i < mv.n; i++) {
    int c = CARD(mv, i);
    val[i] = -1;
    if (i && skip_similar(s, &mv, val, i, me == 0, need, all & ~h, &best)) continue;
    int pts = table + BIT_PTS[c];
    int to = win >> c & 1 ? me : w;
    s->h[me] = h & ~(1u << c);
    int v = to == 0 ? pts + search(s, 0, need - pts, rem - pts) : search(s, to, need, rem - pts);
    val[i] = v;
    if (me == 0) {
      if (v > best) best = v;
      if (v >= need) break;
    } else {
      if (v < best) best = v;
      if (v < need) break;
    }
  }
  s->h[me] = h;
  return best;
}

static int second(Solver *s, int leader, int c0, int need, int rem, u32 all) {
  int me = leader == 2 ? 0 : leader + 1;
  int next = me == 2 ? 0 : me + 1;
  u32 h = s->h[me];
  u32 cl = s->cls[c0];
  u32 m = replies(h, cl, all);
  u32 win = s->beat[c0];
  if (!(m & (m - 1))) {
    int c = LOW(m), over = (win & m) != 0;
    s->h[me] = h & ~m;
    int v = third(s, leader, c0, c, over ? me : leader, over ? c : c0, need, rem, all);
    s->h[me] = h;
    return v;
  }
  Moves mv;
  mv.n = 0;
  u32 hn = s->h[next] & cl;
  if (!hn) hn = s->h[next];
  int beat0 = (hn & win) != 0;
  for (; m; m &= m - 1) {
    int c = LOW(m), p = BIT_PTS[c];
    int over = win >> c & 1;
    int beat = over ? (hn & s->beat[c]) != 0 : beat0;
    int side = beat ? next : over ? me : leader; /* who will probably take the trick */
    if ((side == 0) == (me == 0))
      push(&mv, c, 100 + p * 3 - (s->trump >> c & 1 ? c - 16 : 0) + (over ? 4 : 0));
    else
      push(&mv, c, give(s, c));
  }
  int cards = POP(h);
  if (mv.n > s->max_replies[cards]) mv.n = s->max_replies[cards];
  int best = me == 0 ? -1 : 999;
  int val[12];
  for (int i = 0; i < mv.n; i++) {
    int c = CARD(mv, i);
    val[i] = -1;
    if (i && skip_similar(s, &mv, val, i, me == 0, need, all & ~h, &best)) continue;
    int over = win >> c & 1;
    s->h[me] = h & ~(1u << c);
    int v = third(s, leader, c0, c, over ? me : leader, over ? c : c0, need, rem, all);
    val[i] = v;
    if (me == 0) {
      if (v > best) best = v;
      if (v >= need) break;
    } else {
      if (v < best) best = v;
      if (v < need) break;
    }
  }
  s->h[me] = h;
  return best;
}

static int last_trick(Solver *s, int leader, int rem) {
  int a = LOW(s->h[leader]);
  int s1 = leader == 2 ? 0 : leader + 1, s2 = s1 == 2 ? 0 : s1 + 1;
  int b = LOW(s->h[s1]), c = LOW(s->h[s2]);
  int w = leader, cw = a;
  if (beats(s, b, cw)) w = s1, cw = b;
  if (beats(s, c, cw)) w = s2;
  return w == 0 ? rem : 0;
}

/* NOLINTNEXTLINE(readability-function-cognitive-complexity): the hot loop, where a call costs more than it explains */
static int search(Solver *s, int leader, int need, int rem) {
  if (need <= 0) return 0;
  if (need > rem) return rem;
  u32 h = s->h[leader];
  if (!(h & (h - 1))) return last_trick(s, leader, rem);
  int floor = declarer_floor(s, leader, rem);
  if (floor >= need) return floor;
  int ceil = rem - defender_floor(s, leader);
  if (ceil < need) return ceil;
  s->nodes++;
  u32 all = s->h[0] | s->h[1] | s->h[2];
  u64 key = make_key(s, all, leader);
  u64 *slot = slot_of(s, key);
  u64 e = *slot;
  int lo = floor > 0 ? floor : 0, hi = ceil, hint = -1;
  if ((e & 0x3FFFFFFFFull) == key && (u32)(e >> 53) == s->gen) {
    lo = (int)(e >> 34) & 127;
    hi = (int)(e >> 41) & 127;
    if (lo >= need) return lo;
    if (hi < need) return hi;
    hint = (int)(e >> 48) & 31;
  }
  int me = leader;
  int n1 = me == 2 ? 0 : me + 1, n2 = n1 == 2 ? 0 : n1 + 1;
  u32 m = reduce(h, all);
  Moves mv;
  mv.n = 0;
  while (m) {
    int c = LOW(m);
    m &= m - 1;
    int p = BIT_PTS[c];
    int trump = (s->trump >> c & 1);
    int score;
    if (c == hint)
      score = 10000;
    else if (me == 0) {
      int beat = can_beat(s, s->h[1], s->cls[c], c) || can_beat(s, s->h[2], s->cls[c], c);
      if (!beat)
        score = 100 + p + (trump ? 20 : 0);
      else
        score = (trump ? 10 : 0) - p * 3 - (c % 7);
    } else {
      int d = can_beat(s, s->h[0], s->cls[c], c);
      int mate = n1 == 0 ? n2 : n1;
      if (!d)
        score = 100 + p - (trump ? 10 : 0);
      else {
        /* the declarer can take it; better if partner can still get above him */
        int pb = can_beat(s, s->h[mate], s->cls[c], c);
        score = (pb ? 20 : 0) - p * 3 - (trump ? 10 : 0);
      }
    }
    push(&mv, c, score);
  }
  int cards = POP(h);
  if (mv.n > s->max_leads[cards]) mv.n = s->max_leads[cards];
  int best = me == 0 ? -1 : 999, move = LOW(h);
  int val[12];
  for (int i = 0; i < mv.n; i++) {
    int c = CARD(mv, i);
    val[i] = -1;
    if (i && skip_similar(s, &mv, val, i, me == 0, need, all & ~h, &best)) continue;
    s->h[me] = h & ~(1u << c);
    int v = second(s, leader, c, need, rem, all);
    val[i] = v;
    if (me == 0) {
      if (v > best) best = v, move = c;
      if (v >= need) break;
    } else {
      if (v < best) best = v, move = c;
      if (v < need) break;
    }
  }
  s->h[me] = h;
  if (best >= need)
    lo = best > lo ? best : lo;
  else
    hi = best < hi ? best : hi;
  if (lo > hi) lo = hi; /* only possible with pruned widths, where bounds are estimates */
  *slot = key | (u64)lo << 34 | (u64)hi << 41 | (u64)move << 48 | (u64)s->gen << 53;
  return best;
}

int solve_bound(Solver *s, const Pos *p, int need) {
  s->h[0] = p->h[0];
  s->h[1] = p->h[1];
  s->h[2] = p->h[2];
  u32 all = p->h[0] | p->h[1] | p->h[2];
  if (!all) return 0;
  if (p->n == 0) {
    int rem = bits_points(all);
    return search(s, p->leader, need, rem);
  }
  all |= 1u << p->c[0];
  if (p->n == 1) {
    int rem = bits_points(all);
    return second(s, p->leader, p->c[0], need, rem, all);
  }
  all |= 1u << p->c[1];
  int rem = bits_points(all);
  int me = (p->leader + 1) % 3;
  int over = beats(s, p->c[1], p->c[0]);
  return third(s, p->leader, p->c[0], p->c[1], over ? me : p->leader, over ? p->c[1] : p->c[0], need, rem, all);
}

int solve_exact(Solver *s, const Pos *p, int guess) {
  int lo = 0, hi = bits_points(p->h[0] | p->h[1] | p->h[2]);
  for (int i = 0; i < p->n; i++) hi += BIT_PTS[p->c[i]];
  int g = guess;
  while (lo < hi) {
    int need = g <= lo ? lo + 1 : g > hi ? hi : g;
    int v = solve_bound(s, p, need);
    if (v >= need)
      lo = v, g = v + 1;
    else
      hi = v, g = v;
  }
  return lo;
}

/* ---- Null ------------------------------------------------------------------------------------- */

/* Sufficient test: in every suit the declarer's i-th lowest card is below the opponents' i-th lowest. */
static inline int null_safe_suit(u32 mine, u32 theirs) {
  while (mine && theirs) {
    if (LOW(mine) > LOW(theirs)) return 0;
    mine &= mine - 1;
    theirs &= theirs - 1;
  }
  return 1;
}

static int null_search(Solver *s, int leader);

/* 1 = the declarer survives */
static int null_third(Solver *s, int leader, int c0, int c1, u32 all) {
  int me = leader >= 1 ? leader - 1 : 2;
  u32 h = s->h[me], led = CLS[2][c0];
  int w = leader, cw = c0;
  if (c1 > c0 && (led >> c1 & 1)) w = (leader + 1) % 3, cw = c1;
  u32 f = h & led;
  if (me == 0) {
    /* The declarer ducks with his highest card below the winner, or throws his worst card. */
    if (f) {
      u32 under = f & ((1u << cw) - 1);
      if (!under) return 0;
      int c = HIGH(under);
      s->h[0] = h & ~(1u << c);
      int v = null_search(s, w);
      s->h[0] = h;
      return v;
    }
    u32 m = reduce_null(h, all);
    int v = 0;
    while (m && !v) {
      int c = HIGH(m);
      m &= ~(1u << c);
      s->h[0] = h & ~(1u << c);
      v = null_search(s, w);
    }
    s->h[0] = h;
    return v;
  }
  u32 m = reduce_null(f ? f : h, all);
  int v = 1;
  while (m && v) {
    int c = HIGH(m);
    m &= ~(1u << c);
    int over = c > cw && (led >> c & 1);
    int win = over ? me : w;
    if (win == 0) return s->h[me] = h, 0;
    s->h[me] = h & ~(1u << c);
    v = null_search(s, win);
  }
  s->h[me] = h;
  return v;
}

static int null_second(Solver *s, int leader, int c0, u32 all) {
  int me = leader == 2 ? 0 : leader + 1;
  u32 h = s->h[me], cl = CLS[2][c0];
  u32 f = h & cl;
  u32 m = reduce_null(f ? f : h, all);
  int v = me != 0;
  if (me == 0) {
    /* highest first: a duck under the lead or a dangerous discard */
    while (m && !v) {
      int c = HIGH(m);
      m &= ~(1u << c);
      if (c > c0 && (cl >> c & 1)) {
        /* above the lead: only safe if the last defender must or may go higher */
        int last = 3 - leader;
        if (!(s->h[last] & cl & ~((2u << c) - 1))) continue;
      }
      s->h[0] = h & ~(1u << c);
      v = null_third(s, leader, c0, c, all);
    }
  } else {
    while (m && v) {
      int c = LOW(m);
      m &= m - 1;
      s->h[me] = h & ~(1u << c);
      v = null_third(s, leader, c0, c, all);
    }
  }
  s->h[me] = h;
  return v;
}

static int null_search(Solver *s, int leader) {
  if (leader == 0 && s->h[0] == 0) return 1;
  u32 h = s->h[leader];
  if (!h) return 1;
  u32 opp = s->h[1] | s->h[2], mine = s->h[0];
  u32 all = opp | mine;
  int safe = 1;
  for (int i = 0; i < 32 && safe; i += 8) safe = null_safe_suit(mine >> i & 0xFF, opp >> i & 0xFF);
  if (safe && leader != 0) return 1;
  s->nodes++;
  u64 key = (u64)all | (u64)leader << 32;
  u64 *slot = &s->tt[(key * 0x9E3779B97F4A7C15ull) >> s->shift];
  u64 e = *slot;
  if ((e & 0x3FFFFFFFFull) == key && (u32)(e >> 53) == s->gen) return (int)(e >> 34) & 1;
  u32 m = reduce_null(h, all);
  int v = leader != 0;
  if (leader == 0) {
    while (m && !v) {
      int c = LOW(m);
      m &= m - 1;
      s->h[0] = h & ~(1u << c);
      v = null_second(s, 0, c, all);
    }
  } else {
    /* suits where the declarer is not safe first, low cards first */
    u32 weak = 0;
    for (int i = 0; i < 32; i += 8)
      if (!null_safe_suit(mine >> i & 0xFF, opp >> i & 0xFF)) weak |= 0xFFu << i;
    for (int pass = 0; pass < 2 && v; pass++) {
      u32 k = m & (pass ? ~weak : weak);
      while (k && v) {
        int c = LOW(k);
        k &= k - 1;
        s->h[leader] = h & ~(1u << c);
        v = null_second(s, leader, c, all);
      }
    }
  }
  s->h[leader] = h;
  *slot = key | (u64)v << 34 | (u64)s->gen << 53;
  return v;
}

int solve_null(Solver *s, const Pos *p) {
  s->h[0] = p->h[0];
  s->h[1] = p->h[1];
  s->h[2] = p->h[2];
  u32 all = p->h[0] | p->h[1] | p->h[2];
  if (p->n == 0) return null_search(s, p->leader);
  all |= 1u << p->c[0];
  if (p->n == 1) return null_second(s, p->leader, p->c[0], all);
  all |= 1u << p->c[1];
  return null_third(s, p->leader, p->c[0], p->c[1], all);
}

/* ---- positions -------------------------------------------------------------------------------- */

u32 pos_legal(const Pos *p, int game) {
  u32 h = p->h[pos_turn(p)];
  if (p->n == 0) return h;
  u32 f = h & CLS[kind_of(game)][p->c[0]];
  return f ? f : h;
}
u32 pos_moves(const Pos *p, int game) {
  u32 all = p->h[0] | p->h[1] | p->h[2];
  for (int i = 0; i < p->n; i++) all |= 1u << p->c[i];
  u32 m = pos_legal(p, game);
  return game == NULLGAME ? reduce_null(m, all) : reduce(m, all);
}
int pos_play(Pos *p, int c, int game) {
  int me = pos_turn(p);
  p->h[me] &= ~(1u << c);
  if (p->n < 2) {
    p->c[p->n++] = c;
    return 0;
  }
  int k = kind_of(game);
  const int card[3] = {p->c[0], p->c[1], c};
  int w = 0;
  for (int i = 1; i < 3; i++) {
    int a = card[w], b = card[i];
    if (b > a && ((CLS[k][a] >> b & 1) || (TRUMPS[k] >> b & 1))) w = i;
  }
  p->leader = (p->leader + w) % 3;
  p->n = 0;
  if (p->leader != 0) return 0;
  return game == NULLGAME ? 1 : BIT_PTS[card[0]] + BIT_PTS[card[1]] + BIT_PTS[card[2]];
}
