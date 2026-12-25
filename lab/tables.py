"""Turns the raw results in lab/out into the JSON files of data/lab.

python3 lab/tables.py [hands handcount seats sayings breakeven tells worth evaluator]
"""

import argparse
import json
import math
from collections.abc import Callable
from itertools import combinations

import numpy as np
from scipy.optimize import minimize

import sayings
import worth
from cards import ACES, JACKS, Bools, Floats, Ints, Masks
from fit import DEAL, predict, sigmoid
from handcount import count_grand, count_suit
from output import CAVEAT, MODEL, OUT, PLAYED, ROOT, TODAY, Row, about, numbers, pct, r3, write
from refine import from_auction, good_rows
from samples import Played, clubs_features, comb, grand_features, grand_sample, suit_sample
from weightsio import Weights, load

# The seats of the declarer as the programs number them: how many places after the one who leads.
SEAT_OF_LEADER = ((0, "forehand"), (2, "middlehand"), (1, "rearhand"))


# ---- hands --------------------------------------------------------------------------------------------------------

JACK_GROUPS: tuple[tuple[str, str, Callable[[Ints], Bools]], ...] = (
    ("with2", "♣J and ♠J", lambda j: (j & 12) == 12),
    ("with1", "♣J without ♠J", lambda j: (j & 12) == 8),
    ("without1", "♠J without ♣J", lambda j: (j & 12) == 4),
    ("without2", "neither black jack", lambda j: (j & 12) == 0),
)


def suit_hands(w: Weights) -> tuple[Row, int]:
    """How often a suit game wins by trumps, aces, seat and jacks, and the number of games."""
    s = suit_sample(w)
    t, a, j = clubs_features(s.dealt)
    t_l, a_l, j_l = clubs_features(s.dealt_l)
    cells = []
    for trumps in range(4, 10):
        for aces in range(4):
            k, k_l = (t == trumps) & (a == aces), (t_l == trumps) & (a_l == aces)
            if m := s.mean(k, k_l):
                cells.append({"trumps": trumps, "aces": aces, **m, "share": round(s.share(k_l), 5)})
    by_seat = [
        {
            "trumps": trumps,
            "seat": seat,
            **s.rate((t == trumps) & (s.d["leader"] == code), (t_l == trumps) & (s.d_l["leader"] == code)),
        }
        for trumps in range(5, 9)
        for code, seat in SEAT_OF_LEADER
    ]
    by_jacks = [
        {"trumps": trumps, "jacks": key, "label": label, **m}
        for trumps in (5, 6, 7)
        for key, label, among in JACK_GROUPS
        if (m := s.mean((t == trumps) & among(j), (t_l == trumps) & among(j_l)))
    ]
    return {
        "byTrumpsAndAces": cells,
        "byTrumps": [{"trumps": n, **s.rate(t == n, t_l == n)} for n in range(4, 10)],
        "byTrumpsAndSeat": by_seat,
        "byJacks": by_jacks,
        "afterSkat": after_skat(s),
    }, len(s.won)


def after_skat(s: Played) -> list[Row]:
    """The same deals sorted by the ten cards actually played with."""
    t, a, _ = clubs_features(s.d["ten"])
    t_l, a_l, _ = clubs_features(s.d_l["ten"])
    return [
        {"trumps": trumps, "aces": aces, **m}
        for trumps in range(5, 10)
        for aces in range(4)
        if (m := s.mean((t == trumps) & (a == aces), (t_l == trumps) & (a_l == aces))) and m["n"] >= 40
    ]


def grand_hands(w: Weights) -> tuple[list[Row], int]:
    """How often a Grand wins by jacks, aces and lead, and the number of games."""
    g = grand_sample(w)
    j, a = grand_features(g.dealt)
    j_l, a_l = grand_features(g.dealt_l)
    lead, lead_l = g.d["leader"] == 0, g.d_l["leader"] == 0
    found = [
        {"jacks": jacks, "aces": aces, "forehand": fore, **m}
        for jacks in range(1, 5)
        for aces in range(5)
        for fore in (True, False)
        if (
            m := g.mean(
                (j == jacks) & (a == aces) & (lead == fore),
                (j_l == jacks) & (a_l == aces) & (lead_l == fore),
            )
        )
    ]
    return sorted(found + weak_grands(), key=lambda r: (r["jacks"], r["aces"], not r["forehand"])), len(g.won)


def weak_grands() -> list[Row]:
    """Grands with only three jacks and aces, which the sample above leaves out: `exp weakgrands` played 1,000 deals of
    each kind."""
    played = np.array(good_rows(OUT / "a_weakgrands.csv"))
    kind, lead, won = played[:, 0] // 1000, played[:, 6] == 0, played[:, 7]
    return [
        {"jacks": jacks, "aces": aces, "forehand": fore, **rate(won[(kind == k) & (lead == fore)])}
        for k, (jacks, aces) in enumerate(((3, 0), (2, 1), (1, 2)))
        for fore in (True, False)
    ]


def read_hands(suit: Row, grand: list[Row]) -> list[str]:
    """The conclusions in words, with the numbers of the current data."""
    cell = {(c["trumps"], c["aces"]): pct(c["win"]) for c in suit["byTrumpsAndAces"]}
    by = {c["trumps"]: pct(c["win"]) for c in suit["byTrumps"]}
    jacks = {(c["trumps"], c["jacks"]): pct(c["win"]) for c in suit["byJacks"]}
    g = {(c["jacks"], c["aces"], c["forehand"]): pct(c["win"]) for c in grand}
    return [
        (
            f"Five dealt trumps need help from outside: {cell[5, 0]} without a side ace, {cell[5, 1]} with one, "
            f"{cell[5, 2]} with two."
        ),
        f"Six trumps are a game: {by[6]} on average, {cell[6, 0]} even without a side ace. Seven win {by[7]}.",
        f"Four trumps win {by[4]}; even two side aces bring them only to {cell[4, 2]}.",
        (
            f"With five trumps the two black jacks are worth a lot: {jacks[5, 'with2']} with both, "
            f"{jacks[5, 'without2']} with neither."
        ),
        (
            f"Grand: two jacks and two aces win {g[2, 2, True]} in forehand and {g[2, 2, False]} elsewhere, two jacks "
            f"and three aces {g[2, 3, True]} and {g[2, 3, False]}, three jacks and one ace {g[3, 1, True]} and "
            f"{g[3, 1, False]}. (The simulation probably undervalues the lead, see seats.json.)"
        ),
    ]


def make_hands() -> None:
    w = load(MODEL)
    suit, suit_games = suit_hands(w)
    grand, grand_games = grand_hands(w)
    write(
        "hands.json",
        {
            "about": about(
                "Random ten-card hands with the given number of trumps and side aces. The declarer picks up the skat, "
                "puts away the two cards that leave the best chance and plays the suit he started from. Win = 61 card "
                f"points. {PLAYED} Each cell is sharpened with the fitted evaluator on thousands of further hands "
                "(difference estimator). share is the chance to be dealt exactly this many trumps in one given suit "
                "and this many aces outside.",
                suit_games + grand_games,
            ),
            "suit": suit,
            "grand": grand,
            "reading": read_hands(suit, grand),
        },
    )


# ---- hand counts --------------------------------------------------------------------------------------------------


def three_and_the_lead(w: Weights, hands: int = 1500, error: float = 0.05) -> Row:
    """Hands with only three jacks and aces reach five points in one way: jack of clubs, two more, and the lead. The
    played sample of `exp grands` starts at four, so this group is judged by the evaluator alone: random hands, random
    skat, best discard. `error` is a guess at how far the evaluator may be off for a whole group."""
    rng = np.random.default_rng(5)
    high = [*JACKS[:3], *ACES]
    low = [c for c in range(32) if c % 8 < 6]
    games, owner = [], []
    for i in range(hands):
        ten = [JACKS[3], *rng.choice(high, 2, replace=False), *rng.choice(low, 7, replace=False)]
        twelve = ten + list(rng.choice([c for c in range(32) if c not in ten], 2, replace=False))
        mask = sum(1 << int(c) for c in twelve)
        for a, b in combinations([c for c in twelve if c % 8 != 7], 2):
            skat = (1 << int(a)) | (1 << int(b))
            games.append((mask & ~skat, skat, 4, 0, 0, 0))
            owner.append(i)
    best = np.full(hands, -99.0)
    np.maximum.at(best, np.array(owner), predict(w, np.array(games, DEAL)))
    return {
        "hands": "♣J, two more jacks or aces, and the lead",
        "share": round(comb(7, 2) * comb(24, 7) / comb(32, 10) / 3, 4),
        "win": r3(sigmoid(best).mean()),
        "se": error,
        "n": 0,
        "played": False,
    }


def merge(row: Row, extra: Row) -> Row:
    """Adds an estimated group to a played row, weighted by how often the hands occur."""
    total = row["share"] + extra["share"]
    a, b = row["share"] / total, extra["share"] / total
    played = {
        "hands": "four or more jacks and aces",
        **{k: row[k] for k in ("share", "win", "se", "n")},
        "played": True,
    }
    return {
        **row,
        "win": r3(a * row["win"] + b * extra["win"]),
        "se": r3(math.hypot(a * row["se"], b * extra["se"])),
        "share": round(total, 4),
        "partlyEstimated": True,
        "parts": [played, extra],
    }


def best_is_clubs(dealt: Masks, leader: Ints) -> tuple[Floats, Bools, Ints]:
    """The count in clubs, whether no other suit counts more, and how many suits count that much."""
    count = np.stack([count_suit(dealt, suit, leader == 0) for suit in range(4)], 1)
    best = count.max(1)
    return count[:, 3], count[:, 3] >= best - 1e-9, (count >= best[:, None] - 1e-9).sum(1)


def suit_counts(w: Weights) -> tuple[list[Row], list[Row], int]:
    """How often a suit game wins with exactly this many points, and with this many or more."""
    s = suit_sample(w)
    c, ok, ties = best_is_clubs(s.dealt, s.d["leader"])
    c_l, ok_l, ties_l = best_is_clubs(s.dealt_l, s.d_l["leader"])
    # Every hand with an equal best suit would be there once for each of them.
    s.w, s.w_l = s.w / ties, s.w_l / ties_l
    exactly = []
    for v in np.arange(6, 12.5, 0.5):
        top = v == 12
        k, k_l = ok & (c >= v if top else c == v), ok_l & (c_l >= v if top else c_l == v)
        m = s.mean(k, k_l)
        if m and m["n"] >= 30:
            exactly.append({"count": float(v), "orMore": bool(top), **m, "share": round(4 * s.share(k_l), 4)})
    upwards = []
    for v in np.arange(7, 10.5, 0.5):
        k, k_l = ok & (c >= v), ok_l & (c_l >= v)
        upwards.append({"from": float(v), **s.rate(k, k_l), "share": round(4 * s.share(k_l), 4)})
    return exactly, upwards, len(s.won)


def grand_counts(w: Weights) -> tuple[list[Row], list[Row], int]:
    """The same for a Grand."""
    g = grand_sample(w)
    c, c_l = count_grand(g.dealt, g.d["leader"] == 0), count_grand(g.dealt_l, g.d_l["leader"] == 0)
    exactly = []
    for v in range(5, 10):
        top = v == 9
        k, k_l = c >= v if top else c == v, c_l >= v if top else c_l == v
        if m := g.mean(k, k_l):
            exactly.append({"count": v, "orMore": top, **m, "share": round(g.share(k_l), 4)})
    upwards = [{"from": v, **g.rate(c >= v, c_l >= v), "share": round(g.share(c_l >= v), 4)} for v in range(5, 8)]
    j, a = grand_features(g.dealt)
    if not (j + a == 3).any():
        extra = three_and_the_lead(w)
        exactly = [merge(r, extra) if r["count"] == 5 else r for r in exactly]
        upwards = [merge(r, extra) if r["from"] == 5 else r for r in upwards]
    return exactly, upwards, len(g.won)


def read_handcount(suit: list[Row], suit_from: list[Row], grand: list[Row]) -> list[str]:
    s = {r["count"]: r for r in suit}
    win = {count: pct(r["win"]) for count, r in s.items()}
    up = {r["from"]: pct(r["win"]) for r in suit_from}
    g = {r["count"]: r for r in grand}
    five = "."
    if "parts" in g[5]:
        played, estimated = (pct(p["win"]) for p in g[5]["parts"])
        five = (
            f", but it depends on what they are made of: {played} with four or more jacks and aces, about {estimated} "
            "(evaluator estimate) when ♣J and the lead have to make up the number."
        )
    return [
        (
            f"Exactly 8½ points win {win[8.5]} (± {100 * s[8.5]['se']:.0f}), 9 points {win[9.0]}, all hands from 8½ up "
            f"{up[8.5]} together. So the rule marks the right spot: 8½ is just below the break-even point of about "
            "65%, and most hands above it are better than the 70% it promises."
        ),
        (
            f"Half points hardly matter: 7 and 7½ win {win[7.0]} and {win[7.5]}, 8 and 8½ {win[8.0]} and {win[8.5]}, 9 "
            f"and 9½ {win[9.0]} and {win[9.5]}. A whole point is worth about 20 percentage points there. For the half "
            "point of forehand this may be the simulation's fault, see seats.json."
        ),
        (
            f"Grand: 6 points win {pct(g[6]['win'])}, 7 points {pct(g[7]['win'])}. Five points win about "
            f"{pct(g[5]['win'])}{five}"
        ),
    ]


def make_handcount() -> None:
    w = load(MODEL)
    suit, suit_from, suit_games = suit_counts(w)
    grand, grand_from, grand_games = grand_counts(w)
    write(
        "handcount.json",
        {
            "about": about(
                "Random ten-card hands, counted with countSuitGame / countGrand of src/ai/handcount.ts before the skat "
                "is seen (half a point, or one in a Grand, for forehand). Suit games: the suit with the highest count; "
                "hands with fewer than four trumps in it are left out. Then pick up, best discard for that game, play. "
                f"{PLAYED} Rows marked partlyEstimated contain a group that was not played but only judged by the "
                "fitted evaluator (Grand hands with ♣J, two more jacks or aces and the lead); its standard error is a "
                "guess of 5 points.",
                suit_games + grand_games,
            ),
            "suit": suit,
            "suitFrom": suit_from,
            "grand": grand,
            "grandFrom": grand_from,
            "reading": read_handcount(suit, suit_from, grand),
        },
    )


# ---- seats --------------------------------------------------------------------------------------------------------

SEATS = ("forehand", "middlehand", "rearhand")
GAMES = ("diamonds", "hearts", "spades", "clubs", "grand", "null", "null open")


def rate(won: Floats) -> Row:
    n = len(won)
    if n == 0:
        return {"win": None, "se": None, "n": 0}
    p = won.mean()
    return {"win": r3(p), "se": r3(max(math.sqrt(p * (1 - p) / n), 1 / (n + 2))), "n": n}


def share_error(share: float, n: int) -> float | None:
    return r3(math.sqrt(share * (1 - share) / n))


def lead_with_open_cards(name: str) -> Row:
    """Logistic regression of the open-card result on the evaluator (lead removed) and the seat."""
    d = np.fromfile(OUT / name, dtype=DEAL)
    y = d["win"].astype(float)
    without_lead = d.copy()
    without_lead["leader"] = 1
    guess = predict(load(ROOT / "weights-open.txt"), without_lead)
    A = np.column_stack([np.ones(len(y)), guess, d["leader"] == 0]).astype(float)

    def loss(b: Floats) -> tuple[float, Floats]:
        z = A @ b
        return float((np.logaddexp(0, z) - y * z).sum()), A.T @ (sigmoid(z) - y)

    b = minimize(loss, np.array([0, 1.0, 0]), jac=True, method="L-BFGS-B").x
    p = sigmoid(A @ b)
    se = np.sqrt(np.linalg.inv((A * (p * (1 - p))[:, None]).T @ A)[2, 2])
    return {"logOdds": round(float(b[2]), 2), "se": round(float(se), 2), "n": len(y)}


def read_seats(seats: list[Row], equal: list[Row], lead: list[Row]) -> list[str]:
    games = {r["seat"]: pct(r["shareOfGames"]) for r in seats}
    losses = {r["seat"]: pct(r["shareOfLosses"]) for r in seats}
    middle = next(r for r in seats if r["seat"] == "middlehand")
    eq = {r["seat"]: r for r in equal}
    win = {seat: pct(r["win"]) for seat, r in eq.items()}
    return [
        (
            "The folklore that about 70% of lost games are played from middlehand does not show: "
            f"{losses['middlehand']} (± {100 * middle['shareOfLossesSe']:.0f}) of the lost games came from middlehand, "
            f"{losses['forehand']} from forehand, {losses['rearhand']} from rearhand. Every seat loses about as often "
            "as it plays."
        ),
        (
            f"Forehand plays most often ({games['forehand']} of the games against {games['middlehand']} and "
            f"{games['rearhand']}): with equal limits the listener gets the game."
        ),
        (
            "What the lead is worth stays open, because the two methods disagree. Played out with equal hands, "
            f"forehand did worst: {win['forehand']}, middlehand {win['middlehand']}, rearhand {win['rearhand']} (each "
            f"± {100 * eq['rearhand']['se']:.0f}). With open cards the lead is worth about "
            f"{25 * lead[0]['logOdds']:.0f} points in a suit game and {25 * lead[1]['logOdds']:.0f} in a Grand when "
            "chances are even. The simulated declarer chooses his first card from only 8 imagined layouts, which "
            "probably costs him part of that. Do not teach that the lead is worthless."
        ),
    ]


def make_seats() -> None:
    a = numbers("sim_deals.csv")
    who, game, _value, _bid, chance, won, overbid = (a[:, i] for i in range(1, 8))
    played = who >= 0
    lost = played & (won == 0)
    seats = []
    for s, name in enumerate(SEATS):
        k = who == s
        of_games, of_losses = k.sum() / played.sum(), (lost & k).sum() / lost.sum()
        seats.append(
            {
                "seat": name,
                **rate(won[k]),
                "shareOfGames": r3(of_games),
                "shareOfGamesSe": share_error(of_games, int(played.sum())),
                "shareOfLosses": r3(of_losses),
                "shareOfLossesSe": share_error(of_losses, int(lost.sum())),
                "expected": r3(chance[k].mean()),
            }
        )
    by_game = []
    for g, name in enumerate(GAMES):
        k = played & (game == g)
        if k.sum() >= 20:
            by_game.append({"game": name, **rate(won[k]), "shareOfGames": r3(k.sum() / played.sum())})
    # equal hands: the played hands with five or six dealt trumps, by seat (the declarer's seat was drawn at random)
    h = suit_sample(load(MODEL))
    middling, middling_l = (np.isin(clubs_features(dealt)[0], (5, 6)) for dealt in (h.dealt, h.dealt_l))
    equal = [
        {"seat": name, **h.rate(middling & (h.d["leader"] == code), middling_l & (h.d_l["leader"] == code))}
        for code, name in SEAT_OF_LEADER
    ]
    lead = [
        {"game": name, **lead_with_open_cards(f"r0_{kind}.bin")}
        for kind, name in (("suit", "suit game"), ("grand", "grand"))
    ]
    write(
        "seats.json",
        {
            "about": about(
                "Whole deals with an auction. Every player bids as long as his expected tournament score over all "
                "possible skats, according to the fitted evaluator, beats passing; the winner picks up, declares the "
                f"best game that covers the bid and the deal is played out. No hand games, no bluffs. {PLAYED}",
                len(a),
                f"{CAVEAT} The bidders used an earlier version of the evaluator that was about six points too "
                "optimistic, so they bid boldly: compare the seats, not the level. expected is what they believed.",
            ),
            "seats": seats,
            "overall": rate(won[played]),
            "passedIn": r3(1 - played.mean()),
            "overbid": r3(overbid[played].mean()),
            "games": by_game,
            "equalHands": {
                "note": "Suit games with five or six dealt trumps; the same mix of hands in every seat, no auction.",
                "seats": equal,
            },
            "leadWithOpenCards": {
                "note": "What the lead is worth to a declarer in forehand if everybody sees all cards, for equal "
                "hands. logOdds divided by four is roughly the gain in win rate when chances are even.",
                "games": lead,
            },
            "reading": read_seats(seats, equal, lead),
        },
    )


# ---- break-even ---------------------------------------------------------------------------------------------------

VALUES = (18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60, 63, 66, 70, 72)


def make_breakeven() -> None:
    write(
        "breakeven.json",
        {
            "about": {
                "method": "Exact. pub: win v, lose 2v, passing is worth nothing. tournament3 / tournament4: v + 50 or "
                "-2v - 50 for the declarer and, if he loses, +40 for each of the two others (three at the table) or "
                "+30 for each of the three others (four), measured against the average of the opponents. listOnly: "
                "only your own column counts and passing brings nothing.",
                "n": 0,
                "date": TODAY,
                "caveat": "The value is what the game counts without Schneider. Passing is taken as worth zero; if "
                "somebody else then plays and loses, passing was worth more, and if nobody plays, it was worth exactly "
                "zero.",
            },
            "rows": [
                {
                    "value": v,
                    "pub": r3(2 / 3),
                    "tournament3": r3((2 * v + 90) / (3 * v + 140)),
                    "tournament4": r3((2 * v + 80) / (3 * v + 130)),
                    "listOnly": r3((2 * v + 50) / (3 * v + 100)),
                }
                for v in VALUES
            ],
        },
    )


# ---- what a bid tells ---------------------------------------------------------------------------------------------

SUIT_LETTERS = ("D", "H", "S", "C")


def read_tells(stops: list[Row]) -> list[str]:
    at = {r["stopsAt"]: r for r in stops}

    def suit(bid: int, letter: str) -> str:
        return pct(at[bid]["bestSuit"][letter])

    return [
        (
            "One-step bids mostly mean what they say: whoever stops at 18 has diamonds as his best suit in "
            f"{suit(18, 'D')} of the cases, at 20 hearts in {suit(20, 'H')}, at 22 spades in {suit(22, 'S')}, at 24 "
            f"clubs in {suit(24, 'C')}."
        ),
        f"23 is a Null in {pct(at[23]['game']['null'])} of the cases and says nothing about a suit.",
        (
            f"36 is ambiguous: clubs {suit(36, 'C')}, diamonds {suit(36, 'D')}. 48 is a Grand in "
            f"{pct(at[48]['game']['grand'])} of the cases, with no hint about suits."
        ),
        (
            f"The simulated bidder passes at once with {pct(at[0]['share'])} of his hands and is bolder than most "
            "people, especially with Grands."
        ),
    ]


def make_tells() -> None:
    limit, suit, game = numbers("sim_tells.csv")[:, 2:5].T.astype(int)
    stops = []
    for bid in (0, *VALUES, 96, 120):
        k = limit == bid
        n = int(k.sum())
        if n < 40:
            continue
        best = [round(float((suit[k] == i).mean()), 3) for i in range(4)]
        top = max(best)
        row: Row = {
            "stopsAt": bid,
            "n": n,
            "share": r3(n / len(limit)),
            "bestSuit": dict(zip(SUIT_LETTERS, best, strict=True)),
            "se": r3(math.sqrt(max(top * (1 - top), 1e-9) / n)),
        }
        if bid:
            games = (*SUIT_LETTERS, "grand", "null", "nullOpen")
            row["game"] = {name: r3((game[k] == i).mean()) for i, name in enumerate(games)}
        stops.append(row)
    write(
        "bidding-tells.json",
        {
            "about": about(
                "Random hands bid by the fitted evaluator: a player goes up to the highest number at which the average "
                "tournament score over the possible skats beats passing. stopsAt is that number (0 = passes at once), "
                "bestSuit how often each suit gives him the best chance as a suit game, game what he would most often "
                "declare at his limit.",
                len(limit),
                "A model of a sober bidder. People jump, bluff, stop early and love their Grands; and in an auction "
                "you often learn only that somebody can bid at least so much.",
            ),
            "stops": stops,
            "reading": read_tells(stops),
        },
    )


# ---- how good are the tools? --------------------------------------------------------------------------------------


def make_evaluator() -> None:
    models = json.loads((OUT / "evaluator.json").read_text())
    names = {"suit": "suit games", "grand": "Grand", "null": "Null", "open": "open Null"}
    d = from_auction(OUT / "sim_deals.csv")
    won = d["win"].astype(float)
    p = sigmoid(predict(load(MODEL), d))
    kinds = (
        ("all", d["game"] >= 0),
        ("suit games", d["game"] < 4),
        ("Grand", d["game"] == 4),
        ("Null", d["game"] == 5),
        ("open Null", d["game"] == 6),
    )
    write(
        "evaluator.json",
        {
            "about": about(
                "How well src/ai/handEval.ts predicts played games it was not fitted on (five-fold cross-validation). "
                "tenths: hands sorted by predicted chance, average prediction and observed win rate in each tenth. "
                "auction: the games of the auction simulation, which no fit has seen. Open Null is fitted on open-card "
                "results only.",
                sum(m["n"] for m in models),
            ),
            "rows": [{**m, "model": names[m["model"]]} for m in models],
            "auction": [{"model": name, "predicted": r3(p[k].mean()), **rate(won[k])} for name, k in kinds],
        },
    )


FILES: dict[str, Callable[[], object]] = {
    "hands": make_hands,
    "handcount": make_handcount,
    "seats": make_seats,
    "breakeven": make_breakeven,
    "tells": make_tells,
    "sayings": sayings.make,
    "worth": worth.make,
    "evaluator": make_evaluator,
}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Turns the raw results in lab/out into the JSON files of data/lab.")
    parser.add_argument("files", nargs="*", metavar="file", help=f"any of {', '.join(FILES)}; all if none is named")
    for file in parser.parse_args().files or FILES:
        FILES[file]()
