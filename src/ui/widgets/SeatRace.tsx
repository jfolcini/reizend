/** The same 32 cards as a Grand, once with the lead and once without it. */
import { GRAND } from '../../engine/index.ts';
import { type DealtHands, LineViewer, type PlayedLine } from './LineViewer.tsx';

export const RACE_DEAL: DealtHands = {
  hands: [
    'CJ HJ SA S10 SK S8 S7 HA H8 D9',
    'SJ S9 HK H9 H7 DA D10 DK D8 D7',
    'DJ SQ H10 HQ CA C10 CK C9 C8 C7',
  ],
  skat: 'CQ DQ',
  game: GRAND,
  declarer: 0,
};

export const RACE_LINES: readonly PlayedLine[] = [
  {
    label: 'You lead',
    de: 'Du spielst aus',
    leader: 0,
    play: 'CJ SJ DJ SA S9 SQ S10 D7 C7 SK D8 C8 S8 H7 C9 S7 DK CK HA H9 HQ H8 HK H10 CA HJ D10 D9 DA C10',
    notes: [
      'You hold ♣J and ♥J, five spades from the top and ♥A. Left has ♠J, Right has ♦J.',
      'One lead takes both enemy jacks. ♥J is now the only trump in the game.',
      'Now the flute. ♠A pulls the last two spades.',
      'Nobody can follow any more. From here on they have to throw something away on every note.',
      'They still have duds to give.',
      'The eight wins a trick as if it were an ace.',
      'So does the seven. Right has no dud left, and Left wants to keep ♥9 beside ♥K. Both of them part with a king.',
      '♥A makes 62. The game is won after seven tricks.',
      'Now they get one.',
      '♥J, saved until now, brings in 23 more.',
      '**85 to 35.** Now try the other button.',
    ],
  },
  {
    label: 'Right leads',
    de: 'Rechts spielt aus',
    leader: 2,
    play: 'CA CJ S9 HJ SJ DJ DA H10 D9 D10 C10 H8 DK CK S7 D7 HQ S8 D8 SQ SK HK C7 HA SA H7 C8 S10 H9 C9',
    notes: [
      'The same cards, but Right leads and you sit in the middle.',
      'Right leads ♣A. You have no club, and Left behind you may have none either, so you trump with ♣J. Left throws the only spade away.',
      '♥J pulls the other two jacks, exactly as before. But this time ♠J takes the trick. All four jacks are gone and Left is on lead.',
      'So Left plays the flute. Right adds ♥10.',
      '♣10 as well. 47 points for them.',
      'You can only watch and throw.',
      'Your small spades would be winners, if you were on lead.',
      'Five diamonds in a row, and 65 points for them.',
      'Left has run out of diamonds. ♥A gets you in at last.',
      'Now ♠A and ♠10 win.',
      '**55 to 65.** The same 32 cards, and thirty points less for you.',
    ],
  },
];

export const SeatRace = () => <LineViewer deal={RACE_DEAL} lines={RACE_LINES} />;
