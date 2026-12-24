// biome-ignore-all format: generated table
/**
 * Which card to try first in the open-card solver. Fitted by scripts/bench-order.ts on positions from real searches:
 * for every kind of decision, which cards settle the question most often? The numbers change how fast an answer is
 * found, never the answer.
 *
 * One string per decision (three leaders times three seats in the trick), one character per number (code minus 80).
 * `SUIT[decision][owner of the suit's top card * 9 + how many cards the two others hold there]`
 * `CARD[decision][what the card does to the trick * 11 + kind of card]`, see `order` in solver.ts.
 */
const decode = (rows: readonly string[], width: number): Int8Array => {
  const out = new Int8Array(9 * width);
  rows.forEach((row, d) => { for (let i = 0; i < row.length; i++) out[d * width + i] = row.charCodeAt(i) - 80; });
  return out;
};

export const SUIT = decode([
  '4ZB[}V?YW<;:CRQ9POMMMB_Y2QVMB3MaLMPR', // declarer leads
  'U?3WB1YRENCGCHNCJTOOOYahRbfOYHO^CO]a', // left defender, second
  'ZXbGBG.0DRMMHE>JNXQQQTV]LMaQ^WQgmQd^', // right defender, last
  'J}R7Y8>|O_cGHESSYFVVVDaNMoQVZJVQGVZA', // left defender leads
  'PMY.=>#.;PKLJ89DSRJJJVSYRRZJTNJ_ZJ[a', // right defender, second
  'B79;?><44LIPQCQSMTLLLWPXUScLP^LPWL[_', // declarer, last
  'S37}Yl]?KoOP]CWID4VVVbLVR;HVFPVaeVFd', // right defender leads
  '?;;;<9<32PJTPCNQLTMMM^PQaYcMScMMaM]k', // declarer, second
  'W>2OD;_UDPPH@?PL2POOOXZjUXjOZOObTO_]', // left defender, last
], 36);

export const CARD = decode([
  // declarer leads
  'mkli[DKHPYYPD>xRJ@@18]e]^FRbQN7=YhWJGRdMI8@Y',
  // left defender, second
  '6%###DDDDDDDDDDDNRTQKJDDDDDDDDDDDDDDDDDDDDDDRags}DDDDDDDDDDDdNZDNPDDDDDDDDDDDDDDDDDDDDDD5###D&#####JJWnaZcas[JDDDDDDDDDDDDDDDDDDDDDDGP?=DRZR]DBO[gioWaXk]CDDDDDDDDDDDDDDDDDDDDDD',
  // right defender, last
  'ZGF(#RRRRRRRRRRR}}x}}wGW]myENLQLHRRRRR:JBDE2RRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRN0##RB5,##%jtt}}my}}}lDMPLSAUWaX2DPUgaJ]ZZaBRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRR',
  // left defender leads
  'ea_b]HNX_XULONXQQ<CEFcY]]]QSLIILIRKI=QPTW<8O',
  // right defender, second
  'WWWWWWWWWWWWWWWWWWWWWWo}}}}WWWWWWWWWWW_kacqbWWWWWWWWWWWWWWWWWWWWWWKA>93WWWWWWWWWWW2=/*32WWWWWWWWWWWWWWWWWWWWWWKZ^^WvwcsOLHYdr}WVW]W}WWWWWWWWWWWWWWWWWWWWWWRJH>WYMLMFEPPTHDNFJJNW',
  // declarer, last
  'XUP;4@7741>QQQQQfmmyjgQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQF4)#;P76##,blktrisp}}tQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQ',
  // right defender leads
  'dgb_aMMI[]NHHINQSAHHIlQTS?QTPI=BMRY]WQFVHXY@',
  // declarer, second
  'MMI82RRRRRRRRRRRcmirnfRRRRRRRRRRRRRRRRRRRRRRVTP5;RRRRRRRRRRRTTVNJORRRRRRRRRRRRRRRRRRRRRRD:+*RU?4#(0phezsnzv}}}RRRRRRRRRRRRRRRRRRRRRRF6>MRY@@;AGYQKTdaP^>>[RRRRRRRRRRRRRRRRRRRRRR',
  // left defender, last
  '[KE(#A<@=A4QQQQQy}u}|uKZaowQQQQQQQQQQQ584I<(QQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQcE:##PJ7B-<QZw}}OTtapl@Q]pQPdaa=6<AJcVIQT[[GQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQ',
], 176);
