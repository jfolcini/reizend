/*
 * The playing model: three players who do not see each other's cards. Whoever is to move deals out the cards he
 * cannot see many times (respecting everything the play has shown), solves each layout with open cards and
 * plays the card that wins most often.
 */
#ifndef PLAY_H
#define PLAY_H
#include "common.h"

typedef struct {
  int layouts;    /* layouts solved per decision */
  int first;      /* the same during the first trick, where solving is most expensive */
  int candidates; /* random layouts drawn by a defender before the plausible ones are kept */
  double temp;    /* how strictly a defender assumes sensible discards (log-odds) */
  double take;    /* log-odds from which a defender expects somebody to play the game */
  int width;      /* pruning of the open-card search, see solver_width */
} Skill;
extern const Skill SKILL_DEFAULT;

typedef struct {
  int game;     /* 0..5 */
  int open;     /* Null ouvert: the declarer's cards are visible */
  int first;    /* who led to the first trick */
  Pos pos;
  u32 start[3]; /* the ten cards everybody started with */
  u32 skat;
  u32 played;
  u32 shown[3]; /* cards played so far, by player */
  u8 voids[3];  /* bit per class: side suits 0..3, 4 = trump */
  int taken;    /* declarer's card points in tricks */
  int lost;     /* defenders' card points */
} Table;

/* Hands in engine order. leader: 0 declarer, 1 or 2 a defender. */
void table_init(Table *t, int game, const u32 hands[3], u32 skat, int leader);
/* -1 still open, otherwise 1 = the declarer has won, 0 = lost. */
int table_result(const Table *t);
void table_play(Table *t, int bit);

typedef struct {
  int n;
  int card[10];
  double win[10]; /* share of layouts in which the side to move succeeds */
  double score[10];
} Choice;
/* Picks a card for the player to move (a solver bit). `only` restricts the choice (0 = any). */
int choose_card(Solver *s, const Table *t, const Skill *k, Rng *r, u32 only, Choice *info);
/* Plays the deal to the end. Decisions are seeded by `seed` and the number of cards played, so that two
 * versions of one deal use the same random numbers. */
int play_out(Solver *s, Table *t, const Skill *k, u64 seed);
int play_out2(Solver *s, Table *t, const Skill *declarer, const Skill *defenders, u64 seed);

/* Samples one layout as the player to move sees it. Exposed for tests. */
int sample_layouts(const Table *t, const Skill *k, Rng *r, int want, u32 (*hands)[3], u32 *skat, double *weight);
#endif
