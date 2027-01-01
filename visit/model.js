/* MIT License. Synthetic training pairs written for this demo, no visit data. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VisitModel = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Each pair supplies two independent documents with the same topic label.
  const examples = {
    quality: [
      ["燈罩邊緣有裂縫，表面掉漆","Chipped paint and a crack on the shade"],
      ["燈串接觸不良，部分不亮","Lights fail to illuminate during testing"],
      ["機芯馬達卡住不轉","Motor stalls during operation"],
      ["玩偶接縫開線，車縫歪斜","Stitching came apart at the seam"],
      ["絨毛填充不均，縫線脫落","Uneven stuffing and loose threads"],
      ["支架孔距和孔位超出尺寸公差","Mounting hole spacing exceeds the drawing tolerance"],
      ["外徑超標，尺寸偏大","Oversized shaft diameter fails fit check"],
      ["開關按鍵無反應","Button stuck when pressed"],
      ["亮燈閃爍，電池盒過熱","Flickering light and overheating battery housing"],
      ["試裝時底座無法固定","Base will not fit onto the bracket"],
      ['成品外殼有刮傷和刮痕', 'Scratches on the product housing'],
      ['零件尺寸超出公差', 'Part dimensions outside tolerance'],
      ['量測尺寸偏差超規', 'Measured diameter out of spec'],
      ['LED 指示燈不亮', 'LED indicator does not light up'],
      ['燈珠閃爍亮度不均', 'LEDs flicker with uneven brightness'],
      ['開關失靈功能測試失敗', 'Switch malfunction failed functional test'],
      ['電源無法開機通電無反應', 'Power failure unit will not turn on'],
      ['表面塗裝不均有色差', 'Uneven surface finish and color mismatch'],
      ['塗層剝落掉漆有氣泡', 'Paint peeling and bubbles in coating'],
      ['塑膠外殼裂開有裂痕', 'Cracked plastic casing with hairline cracks'],
      ['金屬零件變形邊緣毛邊', 'Deformed metal parts with sharp burrs'],
      ['成品外觀瑕疵凹痕', 'Visible defects and dents on product'],
      ['接頭漏水密封不良', 'Connector leaks water through faulty seal'],
      ['螺絲鬆動零件鬆脫', 'Loose screws on assembly'],
      ['焊點不良有虛焊短路', 'Poor solder joints and short circuit'],
      ['產品故障率上升不良品增加', 'Product failures and defect rate increased']
    ],
    packaging: [
      ["紙箱壓損，封底有裂口","Carton flaps are crushed and bottom is open"],
      ["條碼機掃不到條碼","Barcode unreadable when scanned"],
      ["包裝盒內漏放隔板","Box divider absent"],
      ["運輸外箱沒有方向標示","Carton has no handling symbols"],
      ["彩盒印刷顏色偏差","Retail box printing faded"],
      ["吊牌缺漏洗標內容錯誤","Hangtag information omitted on care label"],
      ["貼紙條碼內容錯誤","Wrong UPC code printed on sticker"],
      ["箱入數與裝箱標籤不同","Case pack count differs from carton label"],
      ["產品袋口沒有封好","Polybag seal is open"],
      ["內包裝缺少防護，紙卡破損","Damaged blister card and inner packaging"],
      ['外箱破損邊角壓傷', 'Outer cartons damaged at corners'],
      ['紙箱受潮變軟', 'Cardboard boxes wet and soft'],
      ['包裝破裂封口不牢', 'Torn packaging with weak seal'],
      ['包材缺少緩衝泡棉', 'Packing materials missing foam padding'],
      ['內盒缺少保護內襯', 'Inner box missing protective insert'],
      ['標籤貼錯位置歪斜', 'Labels applied in wrong position'],
      ['箱外漏貼標籤', 'Missing label on carton'],
      ['條碼模糊無法掃描', 'Blurry barcode will not scan'],
      ['條碼印錯品號不符', 'Incorrect barcodes and wrong item code'],
      ['外箱箱嘜印刷錯誤', 'Carton shipping marks printed incorrectly'],
      ['包裝袋有破洞', 'Holes in packaging bags'],
      ['封箱膠帶脫落', 'Box sealing tape coming loose'],
      ['棧板纏繞膜鬆開', 'Loose stretch wrap on pallet'],
      ['包裝內缺少說明書', 'Instruction leaflet absent from package'],
      ['每箱裝箱數量不符', 'Incorrect quantity packed per box'],
      ['產品標示與標籤內容不一致', 'Product label text does not match markings']
    ],
    delivery: [
      ["物料缺料導致交期延後","Component shortage delaying shipment"],
      ["貨櫃船期延後，交期趕不及","Sailing postponed and delivery at risk"],
      ["庫存盤點數量不足","Inventory below planned levels"],
      ["缺料造成出貨延誤","Material delay affecting dispatch"],
      ["零件到料太晚，產線待料","Components arrived late for production"],
      ["出貨日提前到本週","Ship date brought forward"],
      ["備料不足只能分批出貨","Partial shipment due to shortage"],
      ["客戶交期要重新安排","Reschedule delivery after delay"],
      ["倉庫缺貨，備料無法配齊","Warehouse stock shortage"],
      ["出貨排程延遲，訂艙需改期","Booking changed due to shipping delay"],
      ['出貨日期延後兩天', 'Shipment delayed by two days'],
      ['交期延誤無法如期交貨', 'Delivery late and deadline missed'],
      ['訂單交貨時間提前', 'Order delivery date moved forward'],
      ['確認預計出貨時程', 'Confirm expected shipping schedule'],
      ['缺料影響生產排程', 'Material shortage affects production schedule'],
      ['原料短缺供應商延遲到貨', 'Supplier late with raw materials'],
      ['成品庫存不足需要補貨', 'Insufficient stock needs replenishment'],
      ['庫存短缺安全存量偏低', 'Inventory shortage and low stock levels'],
      ['缺貨等待補料', 'Out of stock awaiting supplies'],
      ['物流運輸延遲送達', 'Transport delay in transit'],
      ['本週無法準時發貨', 'Cannot ship on time this week'],
      ['客戶要求分批出貨', 'Customer requests split shipments'],
      ['訂單積壓交期推遲', 'Order backlog postpones delivery'],
      ['船期變動貨櫃延誤', 'Vessel schedule change delays container'],
      ['產能不足導致出貨延期', 'Capacity constraints postpone dispatch'],
      ['採購交期拉長到料延後', 'Procurement lead time extended']
    ],
    process: [
      ["檢驗紀錄缺少簽核","Unsigned inspection form"],
      ["點檢表未按時填寫","Checklist left blank"],
      ["扭力工具未完成校驗","Torque tool calibration past due"],
      ["操作員跳過作業流程","Operator skipped a required step"],
      ["設備保養沒有留紀錄","Equipment maintenance log not signed"],
      ["工站沒有最新版作業指導書","Outdated instructions at workstation"],
      ["未依規定執行首件檢驗","First piece inspection skipped"],
      ["產線人員未完成培訓","Training logs for line workers incomplete"],
      ["組裝未按規定順序操作","Assembly sequence differs from instructions"],
      ["量測儀器未定期校正","Calibration overdue on measuring instrument"],
      ['現場未依標準作業程序 SOP 操作', 'Operator did not follow standard procedure SOP'],
      ['作業指導書版本未更新', 'Work instructions require revision'],
      ['製程步驟順序錯誤', 'Process steps performed out of sequence'],
      ['產線換線流程未落實', 'Production line changeover procedure skipped'],
      ['機台保養逾期', 'Machine maintenance overdue'],
      ['設備每日點檢表漏填', 'Daily equipment checklist incomplete'],
      ['治具磨損需要更換', 'Worn fixture needs replacement'],
      ['模具清潔保養未執行', 'Mold cleaning and maintenance skipped'],
      ['量具校正過期', 'Gauge calibration expired'],
      ['品管檢驗紀錄缺漏', 'QC inspection records missing'],
      ['抽檢記錄未填寫', 'Sampling inspection log incomplete'],
      ['首件檢查未簽名', 'First article inspection unsigned'],
      ['巡檢紀錄表未更新', 'Routine check records outdated'],
      ['生產參數設定未記錄', 'Production settings not documented'],
      ['人員操作訓練不足', 'Operator training incomplete'],
      ['工裝工具未定期維護', 'Tooling requires regular servicing']
    ]
  };

  const ignore = new Set(('the a an is was are were be been to of in on at by for from with ' +
    'and or as does do did will not up out this needs require requires missing incorrect wrong ' +
    'two day week today time product part customer order work confirm expected regular daily ' +
    'change increased perform turn forward outside per following follow standard cannot short too open came next all need during together ' +
    '未填 需要 無法 不足 缺少 錯誤 不符 產品').split(' '));

  // Binary term frequency. Keep original spellings for the evidence display.
  function tokens(text) {
    const terms = new Map();
    function add(key, raw) {
      if (!ignore.has(key) && !terms.has(key)) terms.set(key, raw);
    }
    for (const raw of text.match(/[\u3400-\u9fff]+|[A-Za-z]+/g) || []) {
      if (/^[A-Za-z]/.test(raw)) {
        const word = raw.toLowerCase();
        if (word.length < 2 || ignore.has(word)) continue;
        const stem = word.replace(/(ches|xes)$/, s => s.slice(0, -2)).replace(/([^s])s$/, '$1');
        add(stem, raw);
      } else {
        for (const size of [2, 3]) {
          for (let i = 0; i + size <= raw.length; i++) {
            const term = raw.slice(i, i + size);
            add(term, term);
          }
        }
      }
    }
    return terms;
  }

  const docs = [];
  const df = new Map();
  const counts = {};
  for (const [category, pairs] of Object.entries(examples)) {
    counts[category] = pairs.length * 2;
    for (const text of pairs.flat()) {
      const terms = tokens(text);
      docs.push({ category, terms });
      for (const key of terms.keys()) df.set(key, (df.get(key) || 0) + 1);
    }
  }
  const idf = new Map();
  for (const [key, n] of df) idf.set(key, 1 + Math.log((1 + docs.length) / (1 + n)));

  function norm(terms) {
    let sum = 0;
    // Unseen terms contribute only to length, never to the dot product.
    for (const key of terms.keys()) sum += (idf.get(key) || 1.25) ** 2;
    return Math.sqrt(sum) || 1;
  }
  for (const doc of docs) doc.norm = norm(doc.terms);

  function classify(text) {
    const query = tokens(typeof text === 'string' ? text : '');
    const length = norm(query);
    const groups = {};
    for (const category of Object.keys(counts)) groups[category] = [];
    for (const doc of docs) {
      const matched = [];
      let dot = 0;
      for (const key of doc.terms.keys()) {
        if (!query.has(key)) continue;
        dot += idf.get(key) ** 2;
        matched.push(key);
      }
      if (dot) groups[doc.category].push({ cosine: dot / (length * doc.norm), matched });
    }
    // Use the nearest example and two supporting neighbors in each class.
    const ranked = Object.entries(groups).map(([category, hits]) => {
      hits.sort((a, b) => b.cosine - a.cosine);
      const support = hits.slice(0, 3).reduce((sum, hit, i) => sum + hit.cosine * [0.7, 0.2, 0.1][i], 0);
      return { category, support, hits };
    }).sort((a, b) => b.support - a.support);
    const [best, second] = ranked;
    const close = second.support >= best.support * 0.48;
    const category = best.support < 0.13 || close ? 'review' : best.category;
    const terms = [];
    for (const group of close ? [best, second] : [best]) {
      const keys = group.hits.slice(0, 3).flatMap(hit => hit.matched);
      keys.sort((a, b) => idf.get(b) - idf.get(a) || b.length - a.length);
      const selected = [];
      for (const key of keys) {
        const raw = query.get(key);
        if (selected.some(other => other.includes(raw))) continue;
        // Join overlapping n-grams only where they form a verbatim input span.
        const i = selected.findIndex(s => /[\u3400-\u9fff]/.test(raw) &&
          s.endsWith(raw.slice(0, 2)) && text.includes(s + raw.slice(2)));
        if (i >= 0) selected[i] += raw.slice(2);
        else selected.push(raw);
        if (selected.length === (close ? 2 : 4)) break;
      }
      for (const key of selected) if (!terms.includes(key)) terms.push(key);
    }
    return { category, terms, score: Math.min(1, best.support) };
  }

  return {
    classify,
    meta: Object.freeze({
      algorithm: 'Binary TF-IDF + cosine similarity (top 3 per class, weighted 0.7/0.2/0.1)',
      trainingCount: docs.length,
      perCategory: Object.freeze(counts),
      languages: ['zh-TW', 'en'],
      source: 'Handwritten synthetic examples',
      score: 'Weighted similarity, not a probability'
    })
  };
});
