// 虛構零件 P-20，圖面 B 版。數值只用於示範名目尺寸比較，單位為 mm。
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.InspectCase = api;
})(globalThis, function () {
  'use strict';

  // 名目尺寸與雙向公差均以 0.01 mm 為單位。
  const specs = [
    ['01 孔徑', 1200n, 5n],
    ['02 長',   8000n, 20n],
    ['03 寬',   5000n, 20n],
    ['04 厚',    800n, 10n]
  ];
  const examples = [
    ['12.05', '80.00', '50.00', '8.00'],
    ['12.06', '80.00', '50.00', '8.00'],
    ['',      '80.00', '50.00', '8.00']
  ];

  function format(units, digits) {
    const text = units.toString().padStart(digits + 1, '0');
    return text.slice(0, -digits) + '.' + text.slice(-digits);
  }

  function evaluate(values) {
    const issues = [];
    const incomplete = [];
    const rows = specs.map(([name, nominal, tolerance], i) => {
      const bottom = nominal - tolerance;
      const top = nominal + tolerance;
      const range = format(bottom, 2) + '–' + format(top, 2);
      const raw = Array.isArray(values) ? values[i] : undefined;
      const text = typeof raw === 'string' ? raw.trim() : '';
      if (raw == null || (typeof raw === 'string' && !text)) {
        incomplete.push(name);
        return [name, range, '—', '待補'];
      }
      if (!/^\d+(?:\.\d+)?$/.test(text)) {
        incomplete.push(name);
        return [name, range, '—', '格式有誤'];
      }

      // 保留量測值的小數位數。12.0501 不可四捨五入成合格的 12.05。
      const [whole, fraction = ''] = text.split('.');
      const digits = Math.max(2, fraction.length);
      const factor = 10n ** BigInt(digits - 2);
      const value = BigInt(whole + fraction.padEnd(digits, '0'));
      const low = bottom * factor;
      const high = top * factor;
      const outside = value < low || value > high;
      if (outside) {
        const delta = format(value < low ? low - value : value - high, digits);
        const direction = value < low ? '低於下限' : '超過上限';
        issues.push(name + direction + (delta.length <= 15 ? ' ' + delta + ' mm' : ''));
      }
      return [name, range, text, outside ? '超出範圍' : '範圍內'];
    });

    if (issues.length) {
      const more = issues.length > 1 ? '，共 ' + issues.length + ' 項超差' : '';
      const missing = incomplete.length ? '，另有 ' + incomplete.length + ' 項待補正' : '';
      return {
        status: 'hold',
        title: '尺寸超差，暫停送審',
        reason: issues[0] + more + missing + '。',
        action: '核對圖面版次與量具，複測超差項目，補齊紀錄後交由品保判斷。',
        rows
      };
    }
    if (incomplete.length) {
      return {
        status: 'missing',
        title: '量測資料不完整',
        reason: incomplete.join('、') + ' 缺值或格式有誤，無法完成判定。',
        action: '依圖面補測或更正欄位，使用非負十進位數字，單位為 mm。',
        rows
      };
    }
    return {
      status: 'review',
      title: '尺寸在範圍內，待覆核',
      reason: '四項量測值均在 B 版圖面的名目公差內，含上下限。',
      action: '交由品保覆核量測紀錄。本例僅示範尺寸判讀，不能作為量產放行依據。',
      rows
    };
  }

  function get(i) {
    if (!Number.isInteger(i) || i < 0 || i >= examples.length) {
      throw new RangeError('請選擇案例 0、1 或 2。');
    }
    return evaluate(examples[i]);
  }

  return Object.freeze({ get, evaluate });
});
