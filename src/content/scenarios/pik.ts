import type { Scenario } from '../scenario.ts'

export const PIK_SCENARIOS: Scenario[] = [
  {
    id: 'three-aces',
    level: 'pik',
    title: 'Three aces',
    titleDe: 'Drei Asse',
    kind: 'bid',
    dealer: 1,
    hands: [
      'CA C9 C7 SA SQ S8 HA H8 DK D9',
      'SJ DJ C10 CK CQ SK S9 H10 HQ H9',
      'CJ HJ DA D10 DQ D8 S10 S7 HK C8',
    ],
    skat: 'H7 D7',
    situation:
      'You are middlehand and speak first. You hold three aces, a king, a queen, and no jack.',
    question: 'What do you say?',
    options: [
      {
        pick: 'pass',
        verdict: 'best',
        why: 'Three aces win three tricks, and then you are alone with small cards. Whatever you made trumps, you would have three of them at most, against eight. For a defender the same three aces are a treasure.',
      },
      {
        pick: '18',
        verdict: 'bad',
        why: 'With which game? Clubs or spades would give you three trumps and not one jack. The others would draw your trumps instead of you drawing theirs, and trump your aces with what is left.',
      },
    ],
    think: [
      'Length first. Three clubs, three spades, two hearts, two diamonds. Too short everywhere.',
      'Jacks: none. The four highest trumps would all be against me.',
      'Aces: three. But an ace only wins if nobody trumps it, and I could never pull all their trumps.',
      'This is a hand to defend with. I pass and hope that somebody else plays.',
    ],
    say: 'bunter-hund',
    takeaway: 'Length and jacks make a game. Aces help it along, they do not replace it.',
    after: 'pass; pass; bid 18',
  },
  {
    id: 'loose-ends',
    level: 'pik',
    title: 'Seven hearts and some loose ends',
    titleDe: 'Sieben Herz und ein paar lose Enden',
    kind: 'discard',
    dealer: 1,
    hands: [
      'SJ HJ HA HK H9 H7 SA S8 C10 D9',
      'CJ DJ CQ C7 SQ S9 HQ DA DK D8',
      'CA CK C9 C8 S10 SK S7 H10 D10 D7',
    ],
    skat: 'H8 DQ',
    before: 'bid 18; pass; pass; pickup',
    situation:
      'You play hearts, that much is clear: seven trumps with ♠J ♥J ♥A ♥K, with four out against you. The other five cards are ♠A ♠8, ♣10, ♦Q ♦9.',
    question: 'Hearts it is. Which two cards go into the skat?',
    options: [
      {
        pick: 'C10 DQ H',
        verdict: 'best',
        why: 'Thirteen points are yours for good. ♣10 stands alone while ♣A is still out, so it would be caught the first time clubs are led. Now you have no clubs and can trump them.',
      },
      {
        pick: 'C10 S8 H',
        verdict: 'fine',
        why: 'Just as good. ♣10 is safe, and ♠A no longer has a loser behind it. You keep ♦Q ♦9 instead.',
      },
      {
        pick: 'C10 D9 H',
        verdict: 'fine',
        why: 'The important card is in the skat. ♦Q would have brought three points more than ♦9, and it wins nothing in your hand.',
      },
      {
        pick: 'DQ D9 H',
        verdict: 'bad',
        why: 'Emptying a suit is a good idea, but this is the wrong one. ♣10 now waits in your hand for ♣A: ten points gone, plus whatever the other defender throws on it.',
      },
      {
        pick: 'S8 D9 H',
        verdict: 'bad',
        why: 'It feels tidy to throw away what is worth nothing. But then the skat is worth nothing too, and ♣10 and ♦Q stay behind to be caught.',
      },
    ],
    otherwise: 'Trumps and ♠A stay. Look for the card that is worth a lot and cannot win a trick.',
    think: [
      'Which points would I lose in play? ♣10: it is bare and the ace is out.',
      'In the skat those ten points are mine whatever happens, and clubs are gone from my hand.',
      'For the second card I look at the rest: ♦Q wins nothing either and is worth three.',
    ],
    say: 'soldat',
    takeaway: 'A bare ten without its ace belongs in the skat.',
  },
  {
    id: 'four-loose-cards',
    level: 'pik',
    title: 'Two pairs of losers',
    titleDe: 'Zwei Paar zum Drücken',
    kind: 'discard',
    dealer: 1,
    hands: [
      'CJ SJ CA CK C9 C7 HA H10 SK DQ',
      'CQ SA SQ S9 S7 HQ H9 H7 D10 D8',
      'HJ DJ C10 C8 S10 HK H8 DA DK D7',
    ],
    skat: 'S8 D9',
    before: 'bid 18; pass; pass; pickup',
    situation:
      'Clubs with six trumps, ♣J ♠J on top. Outside you hold ♥A ♥10, and two weak pairs: ♠K ♠8 and ♦Q ♦9.',
    question: 'You play clubs. What do you put away?',
    options: [
      {
        pick: 'DQ D9 C',
        verdict: 'best',
        why: 'Diamonds are closed: whenever they are led, you trump. Of the two pairs you keep the one that can still do something. ♠K wins a trick once ♠A and ♠10 are gone, ♦Q hardly ever does.',
      },
      {
        pick: 'SK S8 C',
        verdict: 'fine',
        why: 'This closes a suit too, and the skat is one point richer. But ♦Q ♦9 stay behind, and they win nothing any more. A small difference.',
      },
      {
        pick: 'SK DQ C',
        verdict: 'bad',
        why: 'Seven points look better than three. But ♠8 and ♦9 stay behind, one in each suit, and on both of them the defenders bring an ace home with something fat on top. In this deal it costs the game.',
      },
      {
        pick: 'S8 D9 C',
        verdict: 'bad',
        why: 'Nothing in the skat and two open suits. ♠K and ♦Q alone win no trick against ace and ten, they only make the defenders’ tricks fatter.',
      },
      {
        pick: 'SK H10 C',
        verdict: 'bad',
        why: '♥10 was not in danger. Behind ♥A it is the highest heart and wins a trick of its own. A ten needs saving only when its ace is in another hand.',
      },
    ],
    otherwise: 'Trumps, ♥A and ♥10 win tricks. The skat is for the cards that lose them.',
    think: [
      'Which cards lose? ♠K ♠8 ♦Q ♦9. Two of the four can go.',
      'Two from one suit: that suit is closed, and I can trump it. Two from two suits: both stay open, and every open suit costs a trick, usually a fat one.',
      'So I close one. Which? ♠K may still win something later, ♦Q will not. The diamonds go.',
    ],
    takeaway: 'Two cards of one suit are better in the skat than one card of each.',
  },
  {
    id: 'four-and-four',
    level: 'pik',
    title: 'Four spades, four hearts',
    titleDe: 'Vier Pik, vier Herz',
    kind: 'discard',
    dealer: 1,
    hands: [
      'CJ SJ SA S10 SK S7 HQ H9 H8 H7',
      'HJ DJ C10 C8 C7 S9 S8 H10 D10 D9',
      'CA CK CQ SQ HA HK DA DQ D8 D7',
    ],
    skat: 'DK C9',
    before: 'bid 18; pass; pass; pickup',
    situation:
      'You hold the two black jacks, ♠A ♠10 ♠K ♠7 and ♥Q ♥9 ♥8 ♥7. Spades or hearts, you would have six trumps either way. The skat brought ♦K and ♣9, which will go straight back.',
    question: 'Which suit do you make trumps?',
    options: [
      {
        pick: 'DK C9 H',
        verdict: 'best',
        why: 'Low hearts do a trump’s work as well as high ones. Your spades stay outside, and there ♠A ♠10 ♠K are three tricks as soon as the trumps are drawn.',
      },
      {
        pick: 'DK C9 S',
        verdict: 'bad',
        why: 'Spades are worth a little more, and ace, ten and king look like trumps. But then ♥Q ♥9 ♥8 ♥7 lie outside, four losers in one suit. In this deal that ends at 54 points, even if you play it perfectly.',
      },
    ],
    otherwise:
      '♦K and ♣9 are the two cards that win nothing and belong to no plan. Put those away.',
    think: [
      'Six trumps in both cases, so length decides nothing.',
      'What does the other suit do for me? Spades outside: three winners from the top. Hearts outside: four losers.',
      'With two black jacks I can draw trumps, even if they are small. After that nobody can stop ♠A ♠10 ♠K.',
    ],
    takeaway: 'With equal length make the low suit trumps and keep the high one outside.',
  },
  {
    id: 'another-ten',
    level: 'pik',
    title: 'Another ten',
    titleDe: 'Noch eine Zehn',
    kind: 'discard',
    dealer: 1,
    hands: [
      'CJ SJ DA DK D9 D7 H10 HK HQ C9',
      'DJ C10 C7 SA S10 S7 HA H9 H7 D8',
      'HJ CA CK C8 SK SQ S9 H8 D10 DQ',
    ],
    skat: 'CQ S8',
    before: 'bid 18; pass; pass; pickup',
    situation:
      'You play diamonds with six trumps, the two black jacks among them. Outside: ♥10 ♥K ♥Q without the ace, ♣Q ♣9 and ♠8.',
    question: 'What goes into the skat this time?',
    options: [
      {
        pick: 'CQ C9 D',
        verdict: 'best',
        why: 'Clubs are closed. ♥10 stays, because it is not alone: ♥K or ♥Q can go first and take ♥A away. After that the other two hearts are the highest ones out.',
      },
      {
        pick: 'CQ S8 D',
        verdict: 'fine',
        why: 'Close. Spades are empty instead of clubs, and ♥10 stays with its king and queen. The loser you keep is ♣9.',
      },
      {
        pick: 'H10 CQ D',
        verdict: 'bad',
        why: 'Thirteen points saved, but now hearts win one trick instead of two, and ♣9 and ♠8 are open on top of it. You gave away more than you put away.',
      },
      {
        pick: 'H10 S8 D',
        verdict: 'bad',
        why: 'The rule about the ten in its simple form. It saves ten points and gives up a trick that would have brought more. In this deal it ends sixty to sixty, which is lost.',
      },
      {
        pick: 'H10 HK D',
        verdict: 'bad',
        why: 'Fourteen points in the skat, but ♥Q ♣Q ♣9 ♠8 stay behind, and not one of them wins a trick.',
      },
    ],
    otherwise:
      'Keep the trumps and the three hearts together. Two of the other three cards have to go.',
    think: [
      'Is ♥10 in danger? Only if it has to fall on ♥A. With ♥K and ♥Q beside it I can offer one of those instead.',
      'So hearts lose one trick and win two. That is a suit, not a problem.',
      'The real losers are ♣Q ♣9 ♠8. Two of one suit go, and clubs are closed.',
    ],
    takeaway: 'A bare ten goes into the skat. A ten with king and queen stays and works.',
  },
  {
    id: 'six-hearts',
    level: 'pik',
    title: 'Six hearts and a promise',
    titleDe: 'Sechs Herz und ein Versprechen',
    kind: 'discard',
    dealer: 2,
    hands: [
      'CJ SA S10 S9 S8 HA HK H9 DQ C9',
      'SJ HJ CQ SK SQ S7 H7 DA D10 D7',
      'DJ CA C10 CK C8 C7 HQ DK D9 D8',
    ],
    skat: 'H10 H8',
    before: 'bid 18; hold; bid 20; hold; bid 22; hold; pass; pass; pickup',
    situation:
      'You said yes to 22 with spades in mind. The skat brings ♥10 and ♥8, and suddenly hearts are longer and stronger: ♣J ♥A ♥10 ♥K ♥9 ♥8, six trumps. In spades you have five.',
    question: 'What do you play, and which cards go?',
    options: [
      {
        pick: 'DQ C9 S',
        verdict: 'best',
        why: 'Spades with one are worth 22, exactly your bid. And the hearts are not wasted: once the trumps are out, ♥A ♥10 ♥K run as a side suit.',
      },
      {
        pick: 'DQ C9 H',
        verdict: 'bad',
        why: 'The better trumps, but hearts with one are worth only 20, and you said 22. Now 61 points are not enough. Only 90, Schneider, would lift the game to 30. Here you would finish with a proud 88 and lose.',
      },
      {
        pick: 'DQ C9 G',
        verdict: 'bad',
        why: 'Grand is worth 48 and covers the bid, but you have one jack against three. Every one of them takes a trick from your aces and tens.',
      },
    ],
    otherwise:
      '♦Q and ♣9 are the only cards outside your two long suits. They go, and then you choose the game.',
    think: [
      'First question after picking up: what does my bid allow? I said 22.',
      'Hearts with one: 20. Too little. Spades with one: 22. Clubs with one would cover it too, but I hold a single small one.',
      'Then spades it is, five trumps with ace and ten, and a side suit most people would dream of.',
    ],
    takeaway: 'Before you fall for a new suit, check that it covers your bid.',
  },
  {
    id: 'nothing-fits',
    level: 'pik',
    title: 'Nothing fits',
    titleDe: 'Nichts passt',
    kind: 'discard',
    dealer: 0,
    hands: [
      'SJ DJ DK D9 D8 D7 C10 C7 H8 S9',
      'CA CQ SA SK S8 HA HK H9 DA DQ',
      'CJ HJ CK C9 C8 S10 SQ H10 H7 D10',
    ],
    skat: 'S7 HQ',
    before: 'pass; bid 18; pass; pickup',
    situation:
      'You bid 18 on diamonds and hoped for help. The skat has ♠7 and ♥Q. You still have no ace, no ten that is safe, and ♣J is out.',
    question: 'What do you make of these twelve cards?',
    options: [
      {
        pick: 'C10 HQ N',
        verdict: 'best',
        why: 'Null: now low cards are the good ones, and it is worth 23. ♦7 ♦8 ♦9 ♦J ♦K can always get under what is led, so can ♠7 ♠9 ♠J. ♣10 and ♥Q were the dangerous ones. ♥8 is the only small hole left.',
      },
      {
        pick: 'HQ H8 N',
        verdict: 'fine',
        why: 'The right game. Hearts are empty now, but ♣10 above ♣7 can still be caught if they lead the eight and the nine. A lone ♥8 is the smaller risk.',
      },
      {
        pick: 'HQ SJ N',
        verdict: 'fine',
        why: 'The right game, and ♥Q had to go. ♠7 ♠9 ♠J are watertight, ♣10 above ♣7 is not, so ♣10 was the better second card. It holds all the same.',
      },
      {
        pick: 'HQ DK N',
        verdict: 'fine',
        why: 'The right game, and ♥Q had to go. ♦K is safe as the fifth diamond, ♣10 above ♣7 is not, so ♣10 was the better second card. It holds all the same.',
      },
      {
        pick: 'C10 HQ D',
        verdict: 'bad',
        why: 'Six trumps and thirteen points in the skat, but not one sure trick. ♣J, ♥J, ♦A and ♦10 are all against you, and every side suit is open. You would not even get out of Schneider.',
      },
      {
        pick: 'C10 DK N',
        verdict: 'bad',
        why: '♦K is the fifth diamond and never has to win. ♥Q above ♥8 does: the defenders lead a low heart twice, and you are caught.',
      },
    ],
    otherwise:
      'If you play diamonds, you lose. If you play Null, throw the high cards of your short suits and keep the sevens.',
    think: [
      'Diamonds: six trumps, no top card. Outside not a single trick. That does not reach 61.',
      'Everything here is small. So I turn the question round: can I lose every trick?',
      'In Null the order is A K Q J 10 9 8 7. Seven, nine and jack of spades hold, five diamonds hold. ♥Q and ♣10 do not, so they go.',
      'My bid was 18, and Null is worth 23. That fits.',
    ],
    say: 'mauer',
    takeaway:
      'When the skat does not help and your cards are low, Null for 23 is a way out up to a bid of 23.',
  },
  {
    id: 'same-cards-new-plan',
    level: 'pik',
    title: 'Same cards, new plan',
    titleDe: 'Gleiche Karten, neuer Plan',
    kind: 'discard',
    dealer: 2,
    hands: [
      'HJ DJ HA HK HQ H9 H7 SA S9 D8',
      'CJ CA CK CQ C9 C7 SK SQ DA D9',
      'C10 S10 S8 S7 H10 H8 D10 DK DQ D7',
    ],
    skat: 'SJ C8',
    before:
      'bid 18; hold; bid 20; hold; bid 22; hold; bid 23; hold; bid 24; hold; pass; pass; pickup',
    situation:
      'You may know this hand from level 2. You said yes to 24 on hearts without two, and then ♠J came out of the skat: hearts are now worth 20, less than your bid.',
    question: 'What do you play instead?',
    options: [
      {
        pick: 'C8 D8 G',
        verdict: 'best',
        why: 'Grand without one is worth 48 and covers everything. Three jacks, five hearts from the ace down, ♠A and the first lead: you give up ♣J, maybe ♥10, and a spade.',
      },
      {
        pick: 'C8 S9 G',
        verdict: 'fine',
        why: 'The right game. ♠A stands alone now and ♦8 is the loser. That works too.',
      },
      {
        pick: 'S9 D8 G',
        verdict: 'fine',
        why: 'The right game. You keep ♣8 as the one loser instead of ♠9, which makes little difference.',
      },
      {
        pick: 'C8 D8 H',
        verdict: 'bad',
        why: 'Eight trumps, but 61 points no longer win. Hearts without one are worth 20, so you would need Schneider to cover 24: ninety points for a game worth 30. Grand asks for 61 and pays 48.',
      },
    ],
    otherwise:
      'Hearts do not cover 24 any more. Keep the three jacks, all hearts and ♠A, and look for the game that is worth enough.',
    think: [
      'Hearts are worth 20 now, my bid is 24. I could only win them with 90 points.',
      'What did the skat give me? A third jack. Which game lives on jacks? Grand.',
      'Three jacks, two aces and the first lead: that is plenty for a Grand. My hearts run once ♥10 has fallen.',
    ],
    takeaway: 'If the skat takes your game away, look at what it brought instead.',
  },
  {
    id: 'look-or-leave-it',
    level: 'pik',
    title: 'Two cards, face down',
    titleDe: 'Zwei verdeckte Karten',
    kind: 'choice',
    dealer: 0,
    hands: [
      'CJ SJ HA HK H9 H8 H7 CA C9 D8',
      'HJ C10 CQ SA SK S9 H10 DA DQ D9',
      'DJ CK C8 S10 SQ S8 S7 HQ D10 DK',
    ],
    skat: 'C7 D7',
    before: 'pass; bid 18; pass',
    situation:
      'You got the game for 18. Hearts: seven trumps with ♣J ♠J, ♣A outside, no spades at all. The skat is still on the table, face down.',
    question: 'What do you do?',
    options: [
      {
        pick: 'Leave it and play hearts Hand',
        verdict: 'best',
        why: 'This hand needs no help. Without looking, the game is worth one step more: with two, game three, Hand four, times ten: 40 instead of 30. And the points in the skat still count for you.',
      },
      {
        pick: 'Pick it up and play hearts',
        verdict: 'fine',
        why: 'Safe, and nobody will laugh. You throw two losers away and collect 30. But you pay ten points for a look you did not need.',
      },
      {
        pick: 'Hearts Hand, Schneider announced',
        verdict: 'bad',
        why: 'Sixty if it works, minus 120 if not. Now you need 90 points instead of 61, and with ♣9 and ♦8 to lose you would miss that more often than not. In this deal even perfect play stops at 85.',
      },
    ],
    think: [
      'Can I win without the skat? Seven trumps, the two highest among them. Four are out, and I pull them quickly.',
      'What do I lose? ♣9, ♦8, and perhaps a trump trick. Two or three tricks will hardly cost 60 points.',
      'Then the skat has to earn its place. It could make a safe game a little safer, but it costs a step.',
    ],
    say: 'hand-allerhand',
    takeaway: 'If the game stands without the skat, leave the skat where it is.',
    after: 'declare H hand',
  },
]
