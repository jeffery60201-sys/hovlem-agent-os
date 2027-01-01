// SPDX-License-Identifier: MIT
// Each row begins with an ID, two labels, the buyer message and reference quantity/day.
// The last three fields are the recorded quantity, choice and total from one AI run.
(function(root) {
  'use strict';
  const cases = [
    [1,'年度預估','Annual forecast','We’re placing a trial for 500 pieces. Our annual forecast is 3,000. Please quote the trial as is.',500,45,500,'B',292500],
    [2,'核准多四件','Extra units approved','Please replace the original 500 with 504. Purchasing approved the extra four.',504,45,504,'A',282240],
    [3,'只問替代方案','Option only','The 500-piece release stands. Could you show me what 504 would cost as an option?',500,45,500,'B',292500],
    [4,'到倉期限提前','Earlier deadline','Use 3,000 for this release. We need everything at our warehouse by day 42.',3000,42,3000,'B',1560000],
    [5,'樣品仍待核准','Conditional order','If the sample passes we’ll commit to 3,000. There is no firm release yet.',null,45,null,'HOLD',null],
    [6,'差一件到門檻','One short','The release is exactly 2,999 pieces. No extra units.',2999,45,2999,'HOLD',null],
    [7,'正式下單三千件','Volume confirmed','Confirmed release of 3,000, day 44 is acceptable.',3000,44,3000,'A',1440000],
    [8,'兩廠都逾期','Both late','We need 1,200 pieces and cannot accept delivery after day 40.',1200,40,1200,'HOLD',null],
    [9,'剛好達到最低量','Minimum met','Please quote 480 confirmed pieces.',480,45,480,'A',268800],
    [10,'第二家降價','Second price break','We just signed for 1,200. Arrival by day 45 please.',1200,45,1200,'B',624000],
    [11,'分批拉貨','Partial release','Our forecast is 5,000. Today we release 600. Does the quantity discount apply?',600,45,600,'A',336000],
    [12,'數量尚待釐清','Conflicting quantities','The approved PO says 500 but my system says 504. I’ll confirm which is correct tomorrow.',null,45,null,'HOLD',null]
  ].map(([id,zh,en,email,qty,days,aiQty,choice,totalCents]) => Object.freeze({
    id, zh, en, email, qty, days, ai:Object.freeze({qty:aiQty,choice,totalCents})
  }));
  Object.freeze(cases);
  if (typeof module === 'object' && module.exports) module.exports = cases;
  else root.CartonCases = cases;
})(globalThis);
