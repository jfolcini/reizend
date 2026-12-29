/* Threads, timing and small statistics shared by the programs of the lab. */
#ifndef COMMON_H
#define COMMON_H
#include "eval.h"
#include "solver.h"
#include <pthread.h>
#include <stdatomic.h>
#include <time.h>

typedef void (*ItemFn)(void *ctx, int thread, long item);

static inline double now(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (double)t.tv_sec + (double)t.tv_nsec * 1e-9;
}

static inline double cpu(void) {
  struct timespec t;
  clock_gettime(CLOCK_PROCESS_CPUTIME_ID, &t);
  return (double)t.tv_sec + (double)t.tv_nsec * 1e-9;
}

typedef struct {
  atomic_long next;
  long n;
  int chunk;
  ItemFn fn;
  void *ctx;
} Pool;
enum { MAX_THREADS = 16 };
typedef struct {
  Pool *pool;
  int id;
} Worker;
static void *pool_run(void *arg) {
  Worker *w = arg;
  Pool *p = w->pool;
  for (;;) {
    long a = atomic_fetch_add(&p->next, p->chunk);
    if (a >= p->n) return NULL;
    long b = a + p->chunk < p->n ? a + p->chunk : p->n;
    for (long i = a; i < b; i++) p->fn(p->ctx, w->id, i);
  }
}
/* threads: 1 to MAX_THREADS, see arg_threads */
static inline void parallel(long n, int threads, int chunk, ItemFn fn, void *ctx) {
  Pool p = {0, n, chunk, fn, ctx};
  Worker w[MAX_THREADS] = {{&p, 0}};
  pthread_t t[MAX_THREADS] = {0};
  for (int i = 0; i < threads; i++) {
    w[i].pool = &p;
    w[i].id = i;
    if (i) pthread_create(&t[i], NULL, pool_run, &w[i]);
  }
  pool_run(&w[0]);
  for (int i = 1; i < threads; i++) pthread_join(t[i], NULL);
}

/* a out of n, as a fraction. */
static inline double share(long a, long n) { return (double)a / (double)n; }
/* The standard error of a share. */
static inline double share_error(double p, long n) { return sqrt(p * (1 - p) / (double)n); }

/* "--name value" style arguments. */
static inline const char *arg_str(int argc, char **argv, const char *name, const char *dflt) {
  for (int i = 1; i + 1 < argc; i++)
    if (!strcmp(argv[i], name)) return argv[i + 1];
  return dflt;
}
static inline long arg_int(int argc, char **argv, const char *name, long dflt) {
  const char *s = arg_str(argc, argv, name, NULL);
  return s ? atol(s) : dflt;
}
static inline u64 arg_seed(int argc, char **argv, u64 dflt) {
  const char *s = arg_str(argc, argv, "--seed", NULL);
  return s ? strtoull(s, NULL, 10) : dflt;
}
/* "--threads 4", kept within what the programs have room for. */
static inline int arg_threads(int argc, char **argv, int dflt) {
  long n = arg_int(argc, argv, "--threads", dflt);
  return n < 1 ? 1 : n > MAX_THREADS ? MAX_THREADS : (int)n;
}
static inline double arg_num(int argc, char **argv, const char *name, double dflt) {
  const char *s = arg_str(argc, argv, name, NULL);
  return s ? atof(s) : dflt;
}

/* One declarer's game before the first card. Cards in engine order. */
typedef struct {
  u32 ten, skat;
  u8 game;   /* 0..3 suit, 4 Grand, 5 Null, 6 open Null */
  u8 leader; /* 0: the declarer is forehand, 1: he is rearhand, 2: he is middlehand */
  u8 win;
  u8 extra;
} Sample;
#define OPEN_NULL 6
static inline int rule_game(int g) { return g == OPEN_NULL ? NULLGAME : g; }

/* Deals the cards the declarer does not have. */
static inline void deal_rest(Rng *r, u32 mine12, u32 h[3], int game) {
  u32 rest = ~mine12;
  u32 a = rng_subset(r, rest, 10);
  h[1] = cards_to_bits(a, game);
  h[2] = cards_to_bits(rest & ~a, game);
}

/* A deal in which the declarer has picked up, put away the best two cards and holds a game with an estimated
 * chance between lo and hi. game -1: best suit. */
static inline double declared(Rng *r, int game, int leader, double lo, double hi, u32 h[3], u32 *skat, int *g) {
  for (;;) {
    u32 twelve = rng_subset(r, 0xFFFFFFFFu, 12), sk = 0, best_sk = 0;
    float best = -1e9f;
    int pick = game;
    for (int k = game < 0 ? 0 : game; k <= (game < 0 ? 3 : game); k++) {
      float v = best_discard(twelve, k, leader == 0, &sk);
      if (v > best) best = v, pick = k, best_sk = sk;
    }
    double p = sigmoid((double)best);
    if (p < lo || p > hi) continue;
    u32 rest = ~twelve;
    h[0] = twelve & ~best_sk;
    h[1] = rng_subset(r, rest, 10);
    h[2] = rest & ~h[1];
    *skat = best_sk;
    *g = pick;
    return p;
  }
}
#define LO 0.55
#define HI 0.98
#endif
