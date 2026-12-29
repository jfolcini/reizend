import type { Walkthrough } from '../walkthrough.ts'

export const FIRST_GAME: Walkthrough = {
  id: 'first-game',
  level: 'karo',
  title: 'Your first game',
  titleDe: 'Dein erstes Spiel',
  intro: 'You sit in forehand with six trumps. Watch how the points add up, trick by trick.',
  dealer: 2,
  hands: [
    'CJ HJ DA DK D9 D7 SA S8 C10 H8',
    'SJ DQ D8 CA C8 S10 SQ S7 HK H9',
    'DJ D10 CK C9 C7 SK S9 H10 HQ H7',
  ],
  skat: 'HA CQ',
  steps: [
    {
      text: 'Your ten cards. Two jacks and four diamonds make six trumps if you play diamonds, and ♠A will win a trick on its own.',
      think:
        'Six trumps out of eleven, the highest one among them, and an ace. That is worth a try.',
    },
    {
      do: 'pass; bid 18; hold; pass',
      text: 'The auction. The player on your left passes: *weg*, gone. The dealer says *achtzehn*, eighteen, the lowest bid there is. You answer *ja*, yes, my game is worth that too, and now he passes as well. You play alone against both of them.',
      say: 'geben-hoeren-sagen',
    },
    {
      do: 'pickup',
      text: 'You pick up the skat: ♥A and ♣Q. The ace is a present. Now you hold twelve cards and have to put two away.',
    },
    {
      do: 'declare D C10 CQ',
      text: 'You put ♣10 and ♣Q away and announce *Karo*. Thirteen points are already yours, and you have no clubs left: whenever clubs are led, you may trump.',
      think:
        'The ten would have been caught by the ace of clubs sooner or later. In the skat it is safe.',
      say: 'soldat',
    },
    {
      do: 'CJ D8 DJ',
      text: 'You lead ♣J, the highest card in the game. Both have to follow with trumps. Four points for you.',
      think: 'Eleven trumps, six are mine, five are out. Two just fell. Three left.',
      say: 'der-alte',
    },
    {
      do: 'HJ SJ D10',
      text: '♥J goes next, to force out the one jack that beats it. It costs a trick with 14 points, but only one trump is left against you.',
      think: 'Three out, two fell, one left: ♦Q. Nothing beats my ♦A and ♦K any more.',
    },
    {
      do: 'CA CK DA',
      text: 'The left player cashes ♣A and his partner adds the king. You have no clubs and play last, so you trump with your ace. Nobody can beat it any more: 26 points in one trick.',
      think:
        'Playing last is the best seat. I can put my most valuable trump on this and it is safe.',
    },
    {
      do: 'DK DQ C7',
      text: 'One more round of trumps pulls the last one out. That makes 50 points.',
      think: 'No trumps left out there. My aces cannot be trumped now.',
      say: 'trumpf-seele',
    },
    {
      do: 'HA H9 H7',
      text: '♥A wins eleven points, and eleven is exactly what was missing: 61. The game is won after five tricks.',
    },
    {
      do: 'SA S7 S9',
      text: '♠A brings you to 72.',
    },
    {
      do: 'S8 S10 SK',
      text: 'Now the small cards. ♠8 loses to the ten, with a king on top. These points no longer hurt.',
    },
    {
      do: 'HK H10 H8',
      text: 'Hearts next. The partner puts his ten on the king: he knows it is their last chance to take points home.',
    },
    {
      do: 'C9 D7 C8',
      text: 'You trump the club with your small diamond.',
    },
    {
      do: 'D9 SQ HQ',
      text: 'The last trump takes the last trick. Final count: 78 for you, 42 for them. You write down 18: with one, game two, times nine for diamonds. Level 2 explains why your two jacks count as one.',
      say: 'wer-schreibt',
    },
  ],
  takeaways: [
    'Trumps first: three rounds cleared the way for your aces.',
    'Two cards in the skat were worth 13 points and gave you a suit to trump in.',
    'Playing last, you can win with an expensive card and nobody can take it from you.',
  ],
}
