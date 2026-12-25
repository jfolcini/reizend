/*
 * Open-card ("double dummy") solver: everybody sees all hands and plays perfectly.
 * Cards are solver bits, see skat.h. Player 0 is the declarer.
 */
#ifndef SOLVER_H
#define SOLVER_H
#include "skat.h"

typedef struct {
  u32 h[3];   /* cards still in the hands (cards on the table already removed) */
  int leader; /* who led the current trick */
  int n;      /* cards on the table: 0, 1 or 2 */
  int c[2];   /* those cards, in order */
} Pos;

typedef struct Solver Solver;

Solver *solver_new(int tt_bits);
void solver_free(Solver *s);

/* Call once per layout before solving positions of that layout; p is the earliest position of the layout that will
 * be solved. All later positions must have the same owner for every remaining card. game: 0..5 (only suit game /
 * Grand / Null matters). */
void solver_layout(Solver *s, int game, const Pos *p);

/* Trump games: can the declarer still collect `need` points, counting the cards on the table?
 * Returns v >= need (he gets at least v) or v < need (he gets at most v). */
int solve_bound(Solver *s, const Pos *p, int need);
/* Exact number of points the declarer still collects. `guess` only affects speed. */
int solve_exact(Solver *s, const Pos *p, int guess);
/* Null: 1 if the declarer can avoid every remaining trick. */
int solve_null(Solver *s, const Pos *p);

/* Plays card c for the player to move. Returns the declarer's points gained if that completes a trick
 * (0 otherwise). In Null returns 1 if the declarer took the trick. */
int pos_play(Pos *p, int c, int game);
static inline int pos_turn(const Pos *p) { return (p->leader + p->n) % 3; }
u32 pos_legal(const Pos *p, int game);
/* Legal cards with interchangeable ones removed (the lowest of each group is kept). */
u32 pos_moves(const Pos *p, int game);

/*
 * How many moves are searched per decision while the hands are still long; only the first few in the move ordering
 * are kept. Measured on "does he reach 61?" from the first card: WIDTH_WIDE (four leads, three replies from seven
 * cards up) gives the exact answer in 98 % of suit deals and 97 % of Grands, WIDTH_PLAY (three leads and two replies
 * from six cards up, two and one from nine up) in 94 % and 92 %, without a clear bias, at about a third and a
 * thirtieth of the search effort in suit games. Do not mix widths within one layout.
 */
enum { WIDTH_EXACT, WIDTH_WIDE, WIDTH_PLAY };
void solver_width(Solver *s, int width);

u64 solver_nodes(const Solver *s);
#endif
