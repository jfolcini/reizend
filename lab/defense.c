/*
 * What one card of a defender is worth. Lesson 5 (src/lessons/kontra.tsx) rests on these comparisons.
 *
 *   defense --n DEALS [--seed S] [--from I] [--played M] [--weights FILE]
 *
 * Suit games that people would play (see `declared`), dealt at random and played by three sampling players who do not
 * see each other's cards. Whenever a defender is to move and one of the rules below has something to say, his cards
 * fall into two groups: those that follow the rule (A) and those that do not (B). The same player, who sees his own
 * hand only, says which card he would play from either group. Then both are judged on the real cards: how many points
 * do the defenders get if everybody sees everything from here on? In deals with a number below M the players also play
 * the deal to the end after each of the two.
 *
 * Comparing the best card of each group with open cards instead would favor the larger group, because hindsight finds
 * something in it.
 *
 * The rules look only at what the defender can see; `peek` is the one exception, and it is a fact for the statistics,
 * never a condition. Every deal counts once per rule, at the first position that fits. Where the seat of the declarer
 * is the question, the same position is judged a second time with the two defenders in each other's place.
 *
 * The first line says which deals these are, so that several runs can be put together:
 *
 *   run, first deal, number of deals, how many of them were played to the end
 *
 * Then one line per comparison:
 *
 *   rule, deal, trick, declarer plays next, four facts, points with A, points with B
 *     and won with A, won with B if the deal was played to the end
 *
 * and one per opening lead of a defender:
 *
 *   lead, deal, declarer plays next, trumps of the leader, trumps of the declarer
 *     and for every kind of first card points, won (-1: no such card, or not played to the end)
 *
 * lab/defense.py adds the lines up.
 */
#include "play.h"

#define SIDE 0x001FFFFFu
#define DUDS 0x0001C387u /* 7 8 9 of the side suits */
#define JACKS 0xF0000000u
#define FULLS (M_A | M_T)
enum { TRUMP = 4 };

typedef struct {
  const Table *t;
  int me, mate, next, trick;
  u32 hand, legal;
  u32 out;      /* cards this defender has not seen */
  u32 mate_led; /* side suits my partner has led, one bit each */
  int third;    /* the declarer threw suit B on suit A: this is suit C, or -1 */
} View;

typedef struct {
  u32 a, b;
  int fact[4];
} Split;

static inline u32 suit(int c) { return 0x7Fu << (7 * c); }
static inline int cls(int bit) { return bit >= 21 ? TRUMP : bit / 7; }
static inline u32 trumps(u32 m) { return m & ~SIDE; }
static inline u32 above(int bit) { return bit == 31 ? 0 : ~((2u << bit) - 1); }

/* Has this player shown that he has none of the suit, or is nobody left who could have one? */
static int out_of(const View *v, int who, int c) {
  u32 all = c == TRUMP ? ~SIDE : suit(c);
  return (v->t->voids[who] >> c & 1) || !(v->out & all);
}
static int is_dead(const View *v, int c) { return POP(v->t->played & suit(c) & FULLS) == 2; }
static int untouched(const View *v, int c) { return !(v->t->played & suit(c)); }
/* A ten whose ace may still come. */
static int loose_ten(const View *v, int c) { return (v->hand & suit(c) & M_T) && (v->out & suit(c) & M_A); }
/* Side cards in suits of which the declarer may still have some. */
static u32 open_suits(const View *v) {
  u32 m = 0;
  for (int c = 0; c < 3; c++)
    if (!out_of(v, 0, c)) m |= suit(c);
  return v->hand & m;
}
static u32 others(const View *v, int c) { return v->hand & SIDE & ~suit(c); }
/* The longest (or shortest) side suit of the hand that passes the test, or -1. */
static int choose(const View *v, int longest, int (*fits)(const View *, int)) {
  int best = -1, n = 0;
  for (int c = 0; c < 3; c++) {
    int k = POP(v->hand & suit(c));
    if (k && fits(v, c) && (best < 0 || (longest ? k > n : k < n))) best = c, n = k;
  }
  return best;
}
static int on_lead(const View *v) { return v->t->pos.n == 0; }
/* My partner owns the trick and I play last. */
static int safe(const View *v) {
  const Pos *p = &v->t->pos;
  if (p->n != 2) return 0;
  Pos q = *p;
  pos_play(&q, LOW(v->legal), v->t->game);
  if (q.leader == 0) return 0;
  int a = p->c[0], b = p->c[1], over = b > a && (cls(b) == cls(a) || cls(b) == TRUMP);
  return (p->leader + over) % 3 == v->mate;
}
/* The declarer owns the trick, I play last, cannot follow and cannot beat him. */
static int lost_discard(const View *v) {
  const Pos *p = &v->t->pos;
  if (p->n != 2 || v->legal != v->hand || (v->hand & (cls(p->c[0]) == TRUMP ? ~SIDE : suit(cls(p->c[0]))))) return 0;
  for (u32 m = v->legal; m; m &= m - 1) {
    Pos q = *p;
    pos_play(&q, LOW(m), v->t->game);
    if (q.leader != 0) return 0;
  }
  return 1;
}
/* The declarer led a side suit, I play second, my partner last. */
static int second(const View *v) { return v->t->pos.n == 1 && v->t->pos.leader == 0 && v->t->pos.c[0] < 21; }
static u32 beating(const View *v) { return v->legal & suit(cls(v->t->pos.c[0])) & above(v->t->pos.c[0]); }

/* ---- the rules -------------------------------------------------------------------------------- */

static int fits_dead(const View *v, int c) { return out_of(v, 0, c) && is_dead(v, c); }
static int fits_void(const View *v, int c) { return out_of(v, 0, c); }
static int go_on(const View *v, Split *s, int c) {
  if (c < 0 || out_of(v, 0, TRUMP)) return 0;
  s->a = v->hand & suit(c);
  s->b = open_suits(v);
  s->fact[0] = out_of(v, v->mate, c);
  s->fact[1] = POP(trumps(v->hand));
  s->fact[2] = is_dead(v, c);
  s->fact[3] = POP(trumps(v->out));
  return 1;
}
/* He is out of the suit, and its ace and ten are gone: that suit again, or one he may still have? */
static int r_dead(const View *v, Split *s) { return on_lead(v) && go_on(v, s, choose(v, 1, fits_dead)); }
/* The same for any suit he is out of. */
static int r_void(const View *v, Split *s) { return on_lead(v) && go_on(v, s, choose(v, 1, fits_void)); }

/* A suit my partner can trump while the declarer may have to follow. */
static int fits_ruff(const View *v, int c) { return out_of(v, v->mate, c) && !out_of(v, 0, c); }
static int r_ruff(const View *v, Split *s) {
  int c = on_lead(v) ? choose(v, 1, fits_ruff) : -1;
  if (c < 0 || out_of(v, v->mate, TRUMP)) return 0;
  s->a = v->hand & suit(c);
  s->b = open_suits(v) & ~suit(c);
  return 1;
}

/* The suit my partner has led, or one that nobody has touched. */
static int fits_return(const View *v, int c) { return (v->mate_led >> c & 1) && !out_of(v, 0, c) && !is_dead(v, c); }
static int r_return(const View *v, Split *s) {
  int c = on_lead(v) ? choose(v, 1, fits_return) : -1;
  if (c < 0) return 0;
  s->a = v->hand & suit(c);
  for (int x = 0; x < 3; x++)
    if (untouched(v, x)) s->b |= v->hand & suit(x);
  return 1;
}

/* He threw suit B on suit A. Suit C, or something else? */
static int r_third(const View *v, Split *s) {
  if (!on_lead(v) || v->third < 0 || out_of(v, 0, v->third)) return 0;
  s->a = v->hand & suit(v->third);
  s->b = others(v, v->third);
  return 1;
}

/* An ace in a suit nobody has touched, or a card of another suit he may still have. */
static int fits_ace(const View *v, int c) { return untouched(v, c) && (v->hand & suit(c) & M_A); }
static int r_ace(const View *v, Split *s) {
  int c = on_lead(v) ? choose(v, 0, fits_ace) : -1;
  if (c < 0) return 0;
  s->a = v->hand & suit(c) & M_A;
  s->b = open_suits(v) & ~suit(c);
  s->fact[0] = POP(v->hand & suit(c));
  s->fact[1] = !(v->t->pos.h[0] & suit(c)); /* peek: he is really out of it */
  return 1;
}
/* A small card while I hold the ace of the suit, or the ace. */
static int fits_ace_low(const View *v, int c) { return fits_ace(v, c) && (v->hand & suit(c) & DUDS); }
static int r_ace_low(const View *v, Split *s) {
  int c = on_lead(v) ? choose(v, 1, fits_ace_low) : -1;
  if (c < 0) return 0;
  s->a = v->hand & suit(c) & DUDS;
  s->b = v->hand & suit(c) & M_A;
  s->fact[0] = POP(v->hand & suit(c));
  return 1;
}

/* King or queen on top of a suit (or beside its ten), or a small card of the same suit. */
static int fits_picture(const View *v, int c) {
  u32 m = v->hand & suit(c);
  return untouched(v, c) && !(m & M_A) && (m & (M_K | M_Q)) && (m & DUDS);
}
static int r_picture(const View *v, Split *s) {
  int c = on_lead(v) ? choose(v, 1, fits_picture) : -1;
  if (c < 0) return 0;
  u32 m = v->hand & suit(c);
  s->a = m & M_K ? m & M_K : m & M_Q;
  s->b = m & DUDS;
  s->fact[0] = (m & M_K) != 0;
  s->fact[1] = (m & M_T) != 0;
  s->fact[2] = POP(m);
  return 1;
}

/* A small card from a suit with nothing but small cards, or a small card from a suit with something to lose. */
static int fits_quiet(const View *v, int c) { return !(v->hand & suit(c) & ~DUDS) && !out_of(v, 0, c); }
static int r_quiet(const View *v, Split *s) {
  int c = on_lead(v) ? choose(v, 1, fits_quiet) : -1;
  if (c < 0) return 0;
  s->a = v->hand & suit(c);
  for (int x = 0; x < 3; x++)
    if (!fits_quiet(v, x) && !out_of(v, 0, x)) s->b |= v->hand & suit(x) & DUDS;
  s->fact[0] = POP(s->a);
  return 1;
}

/* The small card beside a ten: any other suit instead. */
static int fits_ten_small(const View *v, int c) {
  u32 m = v->hand & suit(c);
  return loose_ten(v, c) && POP(m) == 2 && (m & DUDS);
}
static int r_ten_small(const View *v, Split *s) {
  int c = on_lead(v) ? choose(v, 1, fits_ten_small) : -1;
  if (c < 0) return 0;
  s->a = v->hand & suit(c) & DUDS;
  s->b = open_suits(v) & ~suit(c);
  return 1;
}

/* On a trick that is ours: the full, or something smaller? */
static u32 smaller(const View *v) { return v->legal & SIDE & ~FULLS; }
static int fits_boss_ten(const View *v, int c) { return (v->legal & suit(c) & M_T) && (v->t->played & suit(c) & M_A); }
static int r_boss_ten(const View *v, Split *s) {
  int c = safe(v) ? choose(v, 1, fits_boss_ten) : -1;
  if (c < 0) return 0;
  const Pos *p = &v->t->pos;
  s->a = v->legal & suit(c) & M_T;
  s->b = smaller(v);
  s->fact[0] = cls(p->c[0]) == c ? (p->leader == 0 ? 1 : 2) : out_of(v, 0, c) ? 3 : 0;
  s->fact[1] = out_of(v, 0, TRUMP);
  return 1;
}
static int fits_bare_ten(const View *v, int c) {
  return loose_ten(v, c) && POP(v->hand & suit(c)) == 1 && (v->legal & suit(c));
}
static int r_bare_ten(const View *v, Split *s) {
  int c = safe(v) ? choose(v, 1, fits_bare_ten) : -1;
  if (c < 0) return 0;
  s->a = v->legal & suit(c);
  s->b = smaller(v);
  return 1;
}
/* An ace whose ten is not mine. */
static int fits_lone_ace(const View *v, int c) { return (v->legal & suit(c) & M_A) && !(v->hand & suit(c) & M_T); }
static int r_lone_ace(const View *v, Split *s) {
  int c = safe(v) ? choose(v, 1, fits_lone_ace) : -1;
  if (c < 0) return 0;
  s->a = v->legal & suit(c) & M_A;
  s->b = smaller(v);
  s->fact[0] = out_of(v, 0, c);
  return 1;
}
static int r_ten_or_ace(const View *v, Split *s) {
  int c = safe(v) ? choose(v, 1, fits_bare_ten) : -1, a = safe(v) ? choose(v, 1, fits_lone_ace) : -1;
  if (c < 0 || a < 0) return 0;
  s->a = v->legal & suit(c);
  s->b = v->legal & suit(a) & M_A;
  return 1;
}

/* On his trick: a card that leaves an ace or a ten bare, or another small one. */
static u32 guards(const View *v) {
  u32 m = 0;
  for (int c = 0; c < 3; c++) {
    u32 s = v->hand & suit(c);
    int guarded = loose_ten(v, c) || ((s & M_A) && (v->out & suit(c) & M_T));
    if (POP(s) == 2 && POP(s & FULLS) == 1 && guarded) m |= s & ~FULLS;
  }
  return m;
}
static int r_guard(const View *v, Split *s) {
  if (!lost_discard(v)) return 0;
  u32 g = guards(v);
  s->a = g & -g; /* one of them */
  if (!s->a) return 0;
  s->b = v->hand & SIDE & ~FULLS & ~g;
  int c = cls(LOW(s->a));
  s->fact[0] = (v->hand & suit(c) & M_A) != 0;
  s->fact[1] = BIT_PTS[LOW(s->a)] > 0;
  return 1;
}
/* The last small card of a suit, or one from a longer suit. */
static int fits_last(const View *v, int c) {
  u32 m = v->hand & suit(c);
  return POP(m) == 1 && (m & DUDS) && (v->out & suit(c));
}
static int r_clear(const View *v, Split *s) {
  int c = lost_discard(v) ? choose(v, 1, fits_last) : -1;
  if (c < 0) return 0;
  s->a = v->hand & suit(c);
  for (int x = 0; x < 3; x++)
    if (POP(v->hand & suit(x)) > 1) s->b |= v->hand & suit(x) & DUDS;
  s->b &= ~guards(v);
  s->fact[0] = trumps(v->hand) != 0;
  return 1;
}

/* He led, I follow second: beat his card or not, and with what? */
static int r_over(const View *v, Split *s) {
  if (!second(v)) return 0;
  s->a = beating(v);
  s->b = v->legal & suit(cls(v->t->pos.c[0])) & ~s->a;
  return 1;
}
static u32 boss(const View *v) { /* my highest card of the suit led, if nobody can beat it with another one of it */
  u32 b = second(v) ? beating(v) : 0;
  if (!b) return 0;
  int top = HIGH(b);
  return (v->out & suit(cls(top)) & above(top)) ? 0 : 1u << top;
}
static int r_enough(const View *v, Split *s) {
  s->b = boss(v);
  if (!s->b) return 0;
  s->a = beating(v) & ~s->b;
  /* ace and ten in one hand are equals */
  if (POP((s->a | s->b) & FULLS) == 2) s->a &= ~FULLS;
  s->fact[0] = (s->b & M_A) != 0;
  return 1;
}
static int r_with_points(const View *v, Split *s) {
  if (!second(v)) return 0;
  s->a = beating(v) & (M_K | M_Q);
  s->b = beating(v) & DUDS;
  return 1;
}
/* He led a small card, I have none of the suit: a jack on it, or leave it to my partner? */
static int cannot_follow(const View *v) { return second(v) && !(v->hand & suit(cls(v->t->pos.c[0]))); }
static int r_jack(const View *v, Split *s) {
  if (!cannot_follow(v) || BIT_PTS[v->t->pos.c[0]]) return 0;
  s->a = v->hand & JACKS;
  s->b = v->hand & SIDE;
  s->fact[0] = POP(v->out & suit(cls(v->t->pos.c[0])) & above(v->t->pos.c[0]));
  s->fact[1] = out_of(v, v->mate, cls(v->t->pos.c[0]));
  return 1;
}
/* ... and if I leave it to him: a full in advance, or nothing? */
static int r_advance(const View *v, Split *s) {
  if (!cannot_follow(v)) return 0;
  int led = v->t->pos.c[0];
  s->a = v->hand & SIDE & FULLS;
  s->b = v->hand & DUDS;
  s->fact[0] = BIT_PTS[led];
  s->fact[1] = POP(v->out & suit(cls(led)) & above(led));
  s->fact[2] = out_of(v, v->mate, cls(led));
  return 1;
}

/* My partner leads and the declarer plays last: a full already now, or something smaller? */
static int r_not_yet(const View *v, Split *s) {
  const Pos *p = &v->t->pos;
  if (p->n != 1 || p->leader != v->mate || p->c[0] >= 21 || (v->hand & suit(cls(p->c[0])))) return 0;
  s->a = v->hand & SIDE & FULLS;
  s->b = smaller(v);
  s->fact[0] = !(v->out & suit(cls(p->c[0])) & above(p->c[0]));
  s->fact[1] = out_of(v, 0, cls(p->c[0]));
  return 1;
}

typedef struct {
  const char *id;
  int (*split)(const View *, Split *);
  int to_the_end; /* worth the time to play the deal out */
  int both_seats; /* his seat is the question: ask once more with the two defenders in each other's place */
} Rule;
static const Rule RULES[] = {
    {"dead", r_dead, 1, 1},
    {"void", r_void, 1, 1},
    {"ruff", r_ruff, 1, 0},
    {"return", r_return, 1, 0},
    {"third", r_third, 1, 0},
    {"ace", r_ace, 1, 0},
    {"ace-low", r_ace_low, 1, 0},
    {"picture", r_picture, 1, 0},
    {"quiet", r_quiet, 1, 0},
    {"ten-small", r_ten_small, 1, 0},
    {"boss-ten", r_boss_ten, 0, 0},
    {"bare-ten", r_bare_ten, 0, 0},
    {"lone-ace", r_lone_ace, 0, 0},
    {"ten-or-ace", r_ten_or_ace, 0, 0},
    {"guard", r_guard, 0, 0},
    {"clear", r_clear, 0, 0},
    {"over", r_over, 0, 0},
    {"enough", r_enough, 0, 0},
    {"with-points", r_with_points, 0, 0},
    {"jack", r_jack, 0, 0},
    {"advance", r_advance, 0, 0},
    {"not-yet", r_not_yet, 0, 0},
};
enum { NRULES = sizeof RULES / sizeof RULES[0] };

/* ---- kinds of first cards --------------------------------------------------------------------- */

enum {
  K_SINGLE,         /* the only card of a suit: a small one, */
  K_SINGLE_PICTURE, /* king or queen, */
  K_SINGLE_TEN,     /* the ten, */
  K_SINGLE_ACE,     /* or the ace */
  K_ACE_TWO,        /* ace from two cards, */
  K_ACE,            /* from three or four, */
  K_ACE_LONG,       /* from five or more */
  K_KING_TEN,       /* king with the ten */
  K_PICTURE_LONG,   /* king or queen without ace and ten: from three or more, */
  K_PICTURE_TWO,    /* from two */
  K_SMALL_LONG,     /* small, no ace or ten in the suit: from three or more, */
  K_QUIET,          /* from three or more, all of them small, */
  K_SMALL_TWO,      /* from two */
  K_SMALL_TEN,      /* small with a ten: from three or more, */
  K_BESIDE_TEN,     /* from two */
  K_UNDER_ACE,      /* small with the ace: up to four cards, */
  K_UNDER_ACE_LONG, /* five or more */
  K_TEN,            /* ten without the ace, not alone */
  K_TRUMP,
  KINDS
};
static void kinds(u32 hand, u32 set[KINDS]) {
  memset(set, 0, sizeof(u32) * KINDS);
  set[K_TRUMP] = trumps(hand);
  for (int c = 0; c < 3; c++) {
    u32 m = hand & suit(c), dud = m & DUDS, picture = m & (M_K | M_Q), ten = m & M_T, ace = m & M_A;
    int n = POP(m);
    if (n == 1) {
      set[ace ? K_SINGLE_ACE : ten ? K_SINGLE_TEN : picture ? K_SINGLE_PICTURE : K_SINGLE] |= m;
      continue;
    }
    set[n == 2 ? K_ACE_TWO : n <= 4 ? K_ACE : K_ACE_LONG] |= ace;
    if (ace) {
      set[n <= 4 ? K_UNDER_ACE : K_UNDER_ACE_LONG] |= dud;
      continue;
    }
    set[K_TEN] |= ten;
    if (ten) {
      set[K_KING_TEN] |= m & M_K;
      set[n == 2 ? K_BESIDE_TEN : K_SMALL_TEN] |= dud;
      continue;
    }
    set[n == 2 ? K_PICTURE_TWO : K_PICTURE_LONG] |= picture;
    set[n == 2 ? K_SMALL_TWO : m == dud ? K_QUIET : K_SMALL_LONG] |= dud;
  }
}

/* ---- one deal --------------------------------------------------------------------------------- */

/* The same cards, played and unplayed, with the two defenders in each other's place. */
static Table turned(const Table *t) {
  Table u = *t;
  for (int k = 1; k < 3; k++) {
    u.start[k] = t->start[3 - k];
    u.shown[k] = t->shown[3 - k];
    u.voids[k] = t->voids[3 - k];
    u.pos.h[k] = t->pos.h[3 - k];
  }
  u.first = (3 - t->first) % 3;
  u.pos.leader = (3 - t->pos.leader) % 3;
  return u;
}
static View seat_of(const Table *t, u32 mate_led, int third) {
  int me = pos_turn(&t->pos);
  return (View){.t = t,
                .me = me,
                .mate = 3 - me,
                .next = me == 2,
                .trick = POP(t->played) / 3 + 1,
                .hand = t->pos.h[me],
                .legal = pos_legal(&t->pos, t->game),
                .out = ~(t->played | t->pos.h[me]),
                .mate_led = mate_led,
                .third = third};
}
/* The defenders' points in the end if card c is played now and everybody sees everything afterwards. */
static int value(Solver *s, const Table *t, int c) {
  int have = t->taken + bits_points(t->skat);
  Pos q = t->pos;
  solver_width(s, POP(t->played) < 6 ? WIDTH_WIDE : WIDTH_EXACT);
  solver_layout(s, t->game, &t->pos);
  have += pos_play(&q, c, t->game);
  return 120 - have - solve_exact(s, &q, have < 61 ? 61 - have : 1);
}
/* The card the player would take from this group. Both groups are judged on the same imagined deals. */
static int pick(Solver *s, const Table *t, u32 group, u64 seed) {
  Rng r = rng_for(seed, 5000 + POP(t->played));
  return (group & (group - 1)) ? choose_card(s, t, &SKILL_DEFAULT, &r, group, NULL) : LOW(group);
}
/* The rest of the deal by the players themselves. 1: the defenders win. */
static int played(Solver *s, const Table *start, int c, u64 seed) {
  Table t = *start;
  table_play(&t, c);
  return !play_out(s, &t, &SKILL_DEFAULT, seed);
}

typedef struct {
  Solver *play, *open;
  u64 seed;
  long played; /* deals below this number are also played to the end */
} Lab;

static void first_card(Lab *l, const Table *t, const View *v, long i, u64 seed) {
  u32 set[KINDS];
  kinds(v->hand, set);
  printf("lead,%ld,%d,%d,%d", i, v->next, POP(trumps(v->hand)), POP(trumps(t->pos.h[0])));
  for (int k = 0; k < KINDS; k++) {
    int c = set[k] ? pick(l->play, t, set[k], seed) : -1;
    printf(",%d,%d", c < 0 ? -1 : value(l->open, t, c), c < 0 || i >= l->played ? -1 : played(l->play, t, c, seed));
  }
  printf("\n");
}
static void one_rule(Lab *l, const Table *t, const View *v, const Rule *rule, const Split *s, long i, u64 seed) {
  int a = pick(l->play, t, s->a & v->legal, seed), b = pick(l->play, t, s->b & v->legal, seed);
  printf("%s,%ld,%d,%d,%d,%d,%d,%d,%d,%d", rule->id, i, v->trick, v->next, s->fact[0], s->fact[1], s->fact[2],
         s->fact[3], value(l->open, t, a), value(l->open, t, b));
  if (rule->to_the_end && i < l->played) printf(",%d,%d", played(l->play, t, a, seed), played(l->play, t, b, seed));
  printf("\n");
}

static void one_deal(Lab *l, long i) {
  Rng r = rng_for(l->seed, i);
  u32 h[3], skat, mate_led[3] = {0};
  int game, leader = rng_below(&r, 3), third = -1, done[NRULES] = {0};
  u64 seed = play_seed(l->seed, i);
  Skill quick = SKILL_DEFAULT;
  quick.first = 5;
  quick.layouts = 8;
  Table t;
  declared(&r, -1, leader, LO, HI, h, &skat, &game);
  table_init(&t, game, h, skat, leader);
  while (table_result(&t) < 0) {
    int me = pos_turn(&t.pos);
    View v = seat_of(&t, me ? mate_led[3 - me] : 0, third);
    if (me && (v.legal & (v.legal - 1))) {
      if (t.played == 0) first_card(l, &t, &v, i, seed);
      for (int k = 0; k < NRULES; k++) {
        Split s = {0};
        if (done[k] || !RULES[k].split(&v, &s) || !(s.a & v.legal) || !(s.b & v.legal)) continue;
        done[k] = 1;
        one_rule(l, &t, &v, &RULES[k], &s, i, seed);
        if (RULES[k].both_seats) {
          Table u = turned(&t);
          View w = seat_of(&u, v.mate_led, third);
          one_rule(l, &u, &w, &RULES[k], &s, i, seed);
        }
      }
    }
    Rng q = rng_for(seed, 1000 + POP(t.played));
    int c = choose_card(l->play, &t, &quick, &q, 0, NULL), led = t.pos.n ? t.pos.c[0] : c;
    if (t.pos.n == 0 && c < 21) mate_led[me] |= 1u << cls(c);
    if (me == 0 && third < 0 && c < 21 && led < 21 && cls(c) != cls(led)) third = 3 - cls(c) - cls(led);
    table_play(&t, c);
  }
}

int main(int argc, char **argv) {
  long n = arg_int(argc, argv, "--n", 100), from = arg_int(argc, argv, "--from", 0);
  Lab l = {.play = solver_new(14),
           .open = solver_new(17),
           .seed = arg_seed(argc, argv, 61),
           .played = arg_int(argc, argv, "--played", 0)};
  if (weights_load(arg_str(argc, argv, "--weights", "lab/weights.txt"))) return fprintf(stderr, "no weights\n"), 1;
  long to_the_end = l.played - from;
  printf("run,%ld,%ld,%ld\n", from, n, to_the_end < 0 ? 0 : to_the_end > n ? n : to_the_end);
  double c0 = cpu();
  for (long i = from; i < from + n; i++) one_deal(&l, i);
  fprintf(stderr, "%ld deals, %.0f s CPU\n", n, cpu() - c0);
  solver_free(l.play);
  solver_free(l.open);
  return 0;
}
