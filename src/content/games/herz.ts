import type { Walkthrough } from '../walkthrough.ts';

/** Level 2: a hearts game for 20. The auction says where the diamonds and ♠J are, and the play uses it. */
export const LISTENING: Walkthrough = {
  id: 'listening',
  level: 'herz',
  title: 'What eighteen gave away',
  titleDe: 'Was achtzehn verraten hat',
  intro:
    'You sit in middlehand and speak first. Work out your number, listen to the answer, and use it when you put two cards away.',
  dealer: 1,
  hands: [
    'CJ HJ HA H10 HQ H9 CA C8 S9 S8',
    'DJ H8 H7 C10 C9 C7 SA SQ S7 DK',
    'SJ HK CK CQ S10 SK DA D10 DQ D9',
  ],
  skat: 'D8 D7',
  steps: [
    {
      ask: {
        q: 'Left has dealt, so you are middlehand and speak first. Six hearts with the jacks, ♣A outside: you want to play hearts. What is your limit?',
        options: [
          {
            text: '20',
            right: true,
            why: '♣J is there, ♠J is missing: with one, game two, times ten. ♥J sits below the gap and does not count.',
          },
          {
            text: '30',
            why: 'Two jacks, but not two in a row. ♠J is missing, so the run ends after ♣J: with one, and that makes 20.',
          },
          {
            text: '24',
            why: 'That would be clubs with one, and you hold only four trumps there. The limit is the value of the game you are going to play: hearts, 20.',
          },
        ],
      },
      text: 'Hearts with one, game two, times ten. The sum is done before anybody has said a word.',
      think: 'Hearts, up to twenty. After that I am gone.',
    },
    {
      do: 'bid 18; hold',
      text: 'You speak to Right, who is forehand: *achtzehn*. He answers *ja*.',
      say: 'geben-hoeren-sagen',
    },
    {
      ask: {
        q: 'Right holds 18. What do you say?',
        options: [
          {
            text: '*Zwanzig*',
            right: true,
            why: 'The next number, and exactly your limit. You may still say it.',
          },
          {
            text: '*Weg*',
            why: 'Too early. Your game is worth 20, and he may well stop there. You say it.',
          },
          {
            text: '*Zwo*, that will scare him off',
            why: 'If it does, you owe a game worth 22, and your hearts are worth 20. Then 61 points no longer win it. You say 20 instead.',
          },
        ],
      },
      do: 'bid 20; pass; pass',
      text: '*Zwanzig*. Right is gone, and Left, the dealer, does not even start. You play alone for 20.',
    },
    {
      ask: {
        q: 'Right said yes to 18 and gave up at 20. You hold ♣J yourself. What does that tell you about him?',
        options: [
          {
            text: 'He wanted to play diamonds, and he has ♠J',
            right: true,
            why: 'Eighteen is diamonds in two steps, with or without one. With one takes ♣J, and that is yours. So he is without one, and ♠J is his highest trump.',
          },
          {
            text: 'He has nothing worth playing',
            why: 'Then he would have passed at once. Eighteen was fine for him, twenty was too much: diamonds. And since ♣J is yours, he is without one and holds ♠J.',
          },
          {
            text: 'He has hearts as well',
            why: 'Hearts would have carried him to 20. He stopped at 18, so his suit is diamonds, and without ♣J that means without one: he holds ♠J.',
          },
        ],
      },
      text: 'Two strong hints, free of charge: diamonds are his suit, and the only card that beats your ♥J is in his hand. Without two would have been worth 27, and he would not have stopped so soon.',
    },
    {
      do: 'pickup',
      text: 'You pick up ♦8 and ♦7. No ace, no trump, no points. That happens all the time, and it is why a bid has to stand on the ten cards you were dealt.',
      say: 'nicht-auf-den-skat',
    },
    {
      ask: {
        q: 'Twelve cards, two have to go. Which ones?',
        options: [
          {
            text: '♦8 and ♦7, straight back',
            right: true,
            why: 'Two duds here, two duds there: on points it is a draw. But Right is going to lead his suit, and now you have none of it.',
          },
          {
            text: '♠9 and ♠8',
            why: 'Without the auction this would be exactly as good. But somebody has told you his suit, and it was diamonds: he holds the big ones, and you would have to follow. The diamonds go.',
          },
          {
            text: '♣8 and ♠8, one from each',
            why: 'You still have three losers, one spade and two diamonds, because ♣A wins on its own. But now you have to follow when Right leads his suit, and there is no suit you can trump from the start. Better one suit gone completely, and Right has told you which: diamonds.',
          },
        ],
      },
      do: 'declare H D8 D7',
      text: 'Both diamonds go back, and you announce *Herz*. No points in the skat, but no diamonds in your hand either. We checked: on 2,500 simulated layouts that fit his bids (all cards open) this wins 70 games in 100, with ♠9 ♠8 away it is 53.',
      say: 'herz-hat-jeder',
    },
    {
      do: 'DA H10 DK',
      text: 'Right leads ♦A, as announced. You trump with the ten: only a jack could beat it, and only if Left had no diamond at all. He has exactly one, the king. 25 points in the first trick.',
      think:
        'I sit in the middle and somebody plays after me, so I do not trump with the nine and hope. The ten is safe enough, and its ten points are home.',
    },
    {
      do: 'H9 H7 HK',
      text: 'Trumps now, but from below. ♠J is still with Right, so you offer him nothing worth taking. He wins with ♥K and keeps the jack: four points.',
      think: 'Five trumps were out. Two have fallen, three are left: ♠J, ♦J and ♥8.',
    },
    {
      do: 'CK CA C7',
      text: 'Right tries ♣K. Your ace takes it, 15 points. You have 40.',
    },
    {
      do: 'CJ H8 SJ',
      text: '♣J pulls two trumps at once, and there is ♠J, in the hand where the auction had put it. 44.',
      think: 'Three out, two fell. One left, ♦J, and my ♥J is higher.',
    },
    {
      do: 'HJ DJ CQ',
      text: '♥J fetches the last one. Right throws ♣Q, which looks like a present of three points. He wants to be out of clubs, so that he can put a ten on the next one his partner wins.',
      think:
        'I have 51. ♥A and ♥Q are the only trumps left in the game, fourteen points nobody can take from me. 65. This is won.',
      say: 'gewonnen-verloren',
    },
    {
      do: 'C8 C10 D10',
      text: 'Now the losers may go. Left takes ♣8 with the ten, and Right adds ♦10, just as he had planned. 20 points for them, 24 together.',
    },
    {
      do: 'SA S10 S8',
      text: 'Left cashes ♠A, and Right puts ♠10 on it. That is how partners feed each other. 45.',
      say: 'gut-schmiert',
    },
    {
      do: 'SQ SK S9',
      text: '♠Q, ♠K and your ♠9. They have 52, and you have no loser left. That was their last trick.',
    },
    {
      do: 'DQ HQ C9',
      text: 'Diamonds again. You still have none, so ♥Q trumps.',
    },
    {
      do: 'HA S7 D9',
      text: '♥A takes the last trick: 68 to 52. With one, game two, times ten: you write down 20. With 60 points it would have been minus 40.',
      say: 'wer-schreibt',
    },
  ],
  takeaways: [
    'The limit stood before the first word: hearts, 20. The auction itself took ten seconds.',
    'One *ja* and one *weg* told you the suit Right would lead and the place of ♠J.',
    'The skat brought nothing, and the game was still good. That is what a sound bid looks like.',
  ],
};

export const HERZ_GAMES: Walkthrough[] = [LISTENING];
