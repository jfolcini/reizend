import type { Walkthrough } from '../walkthrough.ts';

/** Level 3: a sound hand, a skat without help, two lonely cards put away, and a plan that comes out to the point. */
export const FORTY_FIVE: Walkthrough = {
  id: 'forty-five',
  level: 'pik',
  title: 'The plan says forty-five',
  titleDe: 'Der Plan sagt fünfundvierzig',
  intro:
    'You deal and hear both others before you speak. Judge the hand, decide what goes into the skat, and work out what your losers will cost before the first card is played.',
  dealer: 0,
  hands: [
    'CJ HJ SA S10 SK S9 HQ H7 CQ D10',
    'SQ S8 CA C9 C8 C7 DK D9 D8 D7',
    'SJ DJ S7 HA H10 HK C10 CK DA DQ',
  ],
  skat: 'H9 H8',
  steps: [
    {
      ask: {
        q: 'You are the dealer, so rearhand. Nobody has spoken yet. Is this a game?',
        options: [
          {
            text: 'Spades. The count says 9½',
            right: true,
            why: 'Six trumps, ace and ten once more, one sure trick with ♣J, a half for ♦10: nine and a half. A game, and with one it is worth 22.',
          },
          {
            text: 'A Grand, with two jacks and that suit',
            why: 'For a Grand you count jacks, aces and the lead, and ♣J twice: that makes four here, and five is where thinking starts. In spades it is 9½ by the club count, a sound game for 22.',
          },
          {
            text: 'Not without a second ace',
            why: 'Aces help, but length does more. Six trumps with ace, ten and king plus ♣J make 9½ by the club count, and that is a game: spades, 22.',
          },
        ],
      },
      text: 'Six trumps, the top jack, no ace outside. The weak spots are easy to see: two hearts and two lonely cards, ♣Q and ♦10.',
      think: 'Spades, up to twenty-two.',
    },
    {
      do: 'bid 18; pass; bid 20; hold; bid 22; pass',
      text: 'Right says *achtzehn*, Left passes at once. You take over: *zwanzig*? *Ja.* *Zwo*? *Weg.* You play for 22, which is exactly what your spades are worth.',
      think:
        'Right was good for 20 and no more. That is hearts in two steps, and since ♣J is mine he is without one: ♠J is with him.',
    },
    {
      do: 'pickup',
      text: 'The skat: ♥9 and ♥8. Two duds, and in the suit Right wants to play.',
      say: 'goldene-ohren',
    },
    {
      ask: {
        q: 'Now you have four hearts, ♣Q and ♦10. Which two go?',
        options: [
          {
            text: '♣Q and ♦10',
            right: true,
            why: 'Two cards, and two suits are closed. The ten is safe, there are 13 points in the skat, and only the hearts are left to worry about.',
          },
          {
            text: '♥9 and ♥8, straight back',
            why: 'That changes nothing: three suits stay open, and ♦10 waits for the ace. Put ♣Q and ♦10 away instead. The hearts are long and weak, but they are one suit.',
          },
          {
            text: '♦10 and ♥7',
            why: 'The ten, yes. But ♥7 closes nothing, you still have three hearts. ♣Q is the last card of its suit: put it away, and clubs are closed too.',
          },
        ],
      },
      do: 'declare S CQ D10',
      text: 'The skat has helped after all: not by what was in it, but by what you could leave there. In 1,000 simulated deals that fit the auction this pair won 58 of 100, ♥9 ♥8 straight back 51. ♥Q ♦10 would have been just as good: the same 13 points and 61 wins, a gap that can be chance.',
      think: 'Thirteen points away, no clubs, no diamonds.',
      say: 'keller',
    },
    {
      ask: {
        q: 'Before the first card: ♥Q 9 8 7, and ♠J is missing. What will your losers cost?',
        options: [
          {
            text: 'About 45',
            right: true,
            why: 'Three rounds of hearts go to ace, ten and king: 25 points. Whoever has no hearts throws something fat on them, say 15 more. One or two small trump tricks: 5. Together 45, and they need 60.',
          },
          {
            text: 'About 25',
            why: 'Ace, ten and king of hearts are 25, but the other defender plays a card too, and it will not be a seven. Add about 15 for that and 5 for a trump trick or two: 45.',
          },
          {
            text: 'More than 60',
            why: 'Then you would be lost already. Ace, ten and king of hearts are 25, what gets thrown on them perhaps 15, a small trump trick or two 5. That is 45, and they need 60.',
          },
        ],
      },
      text: 'That is the plan: give them three hearts and a cheap trump trick, and take everything else. Forty-five is a guess, but it tells you whether to be brave or careful. Here you can stay calm.',
    },
    {
      do: 'D7 DA S10',
      text: 'Left leads a small diamond, Right goes up with the ace. You have no diamonds and play last, so you trump with the ten: 21 points, and nobody can take them back. 34 with the skat.',
      say: 'einen-mitnehmen',
    },
    {
      do: 'S9 S8 DJ',
      text: 'Trumps, from below. Two jacks often start with a jack, but ♣J is your only sure way back in, so you offer the nine. Right takes it with ♦J. Two points: that was the cheap trump trick.',
      think: 'Five trumps were out, two have fallen. ♠J, ♠Q and ♠7 are left.',
    },
    {
      do: 'HA H7 CA',
      text: 'Right cashes his hearts. ♥A, and Left, who has none, throws ♣A on it: 22 points. This is the part you have already paid for.',
      say: 'gut-schmiert',
    },
    {
      do: 'H10 H8 DK',
      text: '♥10 next, with ♦K on top. They have 38.',
    },
    {
      do: 'HK H9 D8',
      text: 'And ♥K. They have 42, you have 34. If you had not counted before, this would be the moment to get nervous. But ace, ten and king are gone, and your ♥Q is now the highest heart. Left has nothing fat to add.',
      think: 'Three hearts, forty points. As planned. What is left for them? ♠J.',
    },
    {
      ask: {
        q: 'Right goes on with ♣10. You have no clubs, and Left still has to play. What do you do?',
        options: [
          {
            text: 'Trump with ♠A',
            right: true,
            why: 'Only a jack beats the ace, and Left may trump only if he has no club. Four clubs are still out. Right has four cards left, and one of them is ♠J: at least one club is with Left, so he has to follow. Eleven and ten points in one trick.',
          },
          {
            text: 'Throw ♥Q away',
            why: 'It is no loser any more, and the trick has ten points in it. Trump it, and with something fat: at least one of the four missing clubs is with Left, so he has to follow, and ♠A is safe.',
          },
          {
            text: 'Trump with ♣J, to be sure',
            why: 'It wins, but you still need the old man to pull trumps. Left has at least one club and has to follow: ♠A is just as safe and brings eleven points home.',
          },
        ],
      },
      do: 'C10 SA C7',
      text: '♠A takes ♣10: 21 points. You have 55.',
    },
    {
      do: 'CJ SQ S7',
      text: '♣J pulls ♠Q and ♠7. You have 60, and one point is still missing.',
      think:
        'Only ♠J is left. It takes one trick, whatever I do. So I give it away now, for as little as possible.',
    },
    {
      do: 'HJ C8 SJ',
      text: '♥J forces it out. Four points, 46 for them, and no trump left against you.',
    },
    {
      do: 'CK SK C9',
      text: 'Right leads ♣K, your last trump takes it: 68.',
    },
    {
      do: 'HQ D9 DQ',
      text: 'And ♥Q, the card that looked like a loser, wins the last trick. 74 to 46. The plan said 45.',
    },
  ],
  takeaways: [
    'A count of nine and a half was enough, although the skat brought nothing but duds.',
    'Two lonely cards in the skat closed two suits. What you put away did more than what you found.',
    'The losers were counted before the first card: three hearts and a cheap trump. That is why 34 to 42 was no reason to panic.',
  ],
};

export const PIK_GAMES: Walkthrough[] = [FORTY_FIVE];
