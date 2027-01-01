// SPDX-License-Identifier: MIT
(function(root, build){
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = build(require('./model.js'));
  else root.Visit = build(root.VisitModel);
})(globalThis, function(model){
  'use strict';
  const schema = 'hovlem-visit/1';
  const actions = Object.freeze({
    quality: 'Recheck the affected units and send the retest results with photos.',
    packaging: 'Verify the corrected packaging and share a photo of the revised pack.',
    process: 'Update the work instructions and share the completed inspection record.',
    delivery: 'Confirm the recovery plan and the revised shipment date.',
    review: ''
  });
  const limits = Object.freeze({owner:60, due:10, priority:12, category:15, action:280, evidence:240});
  const categories = Object.freeze(Object.keys(actions));
  function ensure(ok, code) { if (!ok) throw new Error(code); }
  function plain(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
  function clean(value, max, required=false) {
    ensure(typeof value==='string' && value.length<=max &&
      !/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/u.test(value), 'TEXT');
    const s=value.trim();
    ensure(!required || s.length>0, 'EMPTY');
    return s;
  }
  function isDate(s) {
    if (typeof s!=='string' || !/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(s)) return false;
    const t=Date.parse(s+'T00:00:00Z');
    return Number.isFinite(t) && new Date(t).toISOString().slice(0,10)===s;
  }
  function dates(date,asOf) {
    ensure(isDate(date) && isDate(asOf) && date<=asOf, 'DATES');
  }
  function one(matches) { return matches.length===1 ? matches[0] : ''; }
  function extract(source) {
    const parts=source.split(/\s*[|｜;；]\s*/u);
    const labels={owner:[],due:[],priority:[]}, body=[];
    for (const part of parts) {
      let m;
      if ((m=/^(?:負責(?:人|單位)?|owner|assignee)\s*[:：=]\s*(.*)$/iu.exec(part)))
        labels.owner.push(m[1].trim());
      else if ((m=/^(?:期限|截止(?:日期)?|due(?: date)?)\s*[:：=]\s*(.*)$/iu.exec(part)))
        labels.due.push(m[1].trim());
      else if ((m=/^(?:優先度|等級|priority)\s*[:：=]\s*(.*)$/iu.exec(part)) ||
        (m=/^(重大|一般|high|normal)$/iu.exec(part))) labels.priority.push(m[1].trim());
      else body.push(part);
    }
    const owner=one(labels.owner), due=one(labels.due), priority=one(labels.priority);
    const unsure=/^(?:tbd|unknown|unassigned|none|n\/a|待定|未定|待確認|待指派|未指派|無|[-?？]+)$/iu;
    return {owner:owner.length<=limits.owner && !unsure.test(owner) ? owner : '',
      due:isDate(due)?due:'',
      priority:/^(重大|high)$/iu.test(priority)?'high':/^(一般|normal)$/iu.test(priority)?'normal':'',
      body:body.join(' ').trim()};
  }
  // Templates may mention an observed topic, never personal names or copied text.
  function requestFor(category,body) {
    if(category==='quality' && /\bLEDs?\b|閃爍|燈珠/i.test(body))
      return 'Retest the lighting function on the affected batch and share a short video of the results.';
    if(category==='packaging' && /條碼|barcode|\bUPC\b/i.test(body))
      return 'Verify the barcode against the approved artwork and share a scan result and label photo.';
    if(category==='process' && /首件|first (article|piece)/i.test(body))
      return 'Review the first-piece inspection step and share the completed inspection record.';
    if(category==='delivery' && /缺料|缺貨|短缺|shortage/i.test(body))
      return 'Confirm when the missing materials will arrive and send a revised shipping plan.';
    return actions[category];
  }
  function row(source,i) {
    const {body,owner,due,priority}=extract(source);
    ensure(body.length>0,'OBSERVATION');
    const suggestion=model.classify(body);
    const category=suggestion.category;
    return {id:'F'+String(i+1).padStart(2,'0'),source,body,suggestion,
      owner,due,priority,category,action:requestFor(category,body),evidence:'',closedOn:'',state:'pending'};
  }
  function create({site,date,asOf,notes}) {
    dates(date,asOf);
    site=clean(site,60,true);
    ensure(typeof notes==='string' && notes.length<=32000,'LENGTH');
    const lines=notes.replace(/\t/g,' ').split(/\r\n?|\n/).map(s=>s.trim()).filter(Boolean);
    ensure(lines.length>0 && lines.length<=50,'COUNT');
    return {schema,site,date,asOf,items:lines.map((s,i)=>row(clean(s,600,true),i))};
  }
  // Append reviewed media notes without discarding prior finding IDs or evidence.
  function append(board,notes) {
    const fresh=create({...board,notes});
    ensure(board.items.length+fresh.items.length<=50,'COUNT');
    const all=[...board.items,...fresh.items.map((r,i)=>({...r,id:'F'+String(board.items.length+i+1).padStart(2,'0')}))];
    ensure(all.map(i=>i.source).join('\n').length<=32000,'LENGTH');
    return {...board,items:all};
  }
  function at(board,asOf) {
    dates(board.date,asOf);
    ensure(board.items.every(i=>!i.closedOn || i.closedOn<=asOf),'DATES');
    return {...board,asOf};
  }
  function change(board,id,update) {
    const i=board.items.findIndex(r=>r.id===id);
    ensure(i!==-1,'ID');
    const items=board.items.slice();
    items[i]=update(items[i]);
    return {...board,items};
  }
  function edit(board,id,patch) {
    ensure(plain(patch),'FIELDS');
    return change(board,id,item=>{
      const next={...item,state:'pending',closedOn:''};
      for (const [key,value] of Object.entries(patch)) {
        ensure(Object.hasOwn(limits,key),'FIELDS');
        next[key]=clean(value,limits[key]);
      }
      ensure(categories.includes(next.category) && ['','high','normal'].includes(next.priority),'FIELDS');
      ensure(!next.due || isDate(next.due),'DATES');
      if (next.category!==item.category && !Object.hasOwn(patch,'action') &&
          (!item.action || item.action===requestFor(item.category,item.body)))
        next.action=requestFor(next.category,item.body);
      return next;
    });
  }
  function missing(item,board) {
    const fields=[];
    if (item.category==='review') fields.push('category');
    if (!item.owner || !extract('Owner: '+item.owner).owner || /[|｜;；]/u.test(item.owner)) fields.push('owner');
    if (!isDate(item.due) || item.due<board.date) fields.push('due');
    if (!item.priority) fields.push('priority');
    if (!item.action || !/[a-zA-Z]/.test(item.action)) fields.push('action');
    return fields;
  }
  function confirmItem(board,id) {
    return change(board,id,item=>{
      ensure(item.state==='pending','STATE');
      ensure(!missing(item,board).length,'MISSING');
      return {...item,state:'open'};
    });
  }
  function close(board,id,proof,closedOn=board.asOf) {
    return change(board,id,item=>{
      ensure(item.state==='open','STATE');
      ensure(isDate(closedOn) && closedOn>=board.date && closedOn<=board.asOf,'CLOSED_DATE');
      return {...item,evidence:clean(proof,240,true),state:'closed',closedOn};
    });
  }
  function exclude(board,id,reason) {
    return change(board,id,item=>{
      ensure(item.state==='pending','STATE');
      return {...item,evidence:clean(reason,240,true),state:'excluded'};
    });
  }
  function reopen(board,id) {
    return change(board,id,item=>{
      ensure(['closed','excluded'].includes(item.state),'STATE');
      return {...item,state:'pending',closedOn:''};
    });
  }
  function late(item,board) {
    return ['pending','open'].includes(item.state) && isDate(item.due) &&
      item.due>=board.date && item.due<board.asOf;
  }
  function summary(board) {
    const counts={pending:0,open:0,closed:0,excluded:0,overdue:0,high:0};
    for (const item of board.items) {
      counts[item.state]++;
      if (late(item,board)) counts.overdue++;
      if (['pending','open'].includes(item.state) && item.priority==='high') counts.high++;
    }
    return counts;
  }
  function email(board) {
    const {pending,open}=summary(board);
    if (pending || !open) return '';
    const lines=board.items.filter(i=>i.state==='open').map(item=>
      item.id+' / '+item.category+' — '+item.action+' '+
      (late(item,board)?'The '+item.due+' target has passed. Please suggest a new date.':
        'Please respond by '+item.due+'.'));
    return ['Subject: Follow-up on our '+board.date+' factory visit','','Hi team,','',
      'Thanks for walking us through the line. Could you follow up on these items?','',
      ...lines,'','Please reference each item ID in your reply and flag any schedule risks.',
      'We’ll review the evidence before closing each item.','','Thank you.'].join('\n');
  }
  function csv(board,english=false) {
    const header=english?
      ['Site','Visited','As of','ID','Observation','Model','Category','Priority','Owner','Due','State','Overdue','Action','Evidence or reason','Closed on']:
      ['工廠代號','訪廠日','追蹤基準日','編號','觀察','模型建議','覆核分類','優先度','責任人','改善期限','狀態','逾期','英文改善要求','佐證或原因','結案日'];
    const zh={quality:'品質',packaging:'包裝',delivery:'交期',process:'製程',review:'待判斷',
      high:'重大',normal:'一般',pending:'待覆核',open:'列管中',closed:'已結案',excluded:'不列管'};
    const label=k=>english?k:(zh[k]||k);
    const rows=board.items.map(i=>[board.site,board.date,board.asOf,i.id,i.body,label(i.suggestion.category),
      label(i.category),label(i.priority),i.owner,i.due,label(i.state),late(i,board)?'1':'0',i.action,i.evidence,i.closedOn]);
    function quote(s) {
      const value=/^\s*[=+\-@＝＋－＠]/u.test(s)?"'"+s:s;
      return '"'+value.replace(/"/g,'""')+'"';
    }
    return '\uFEFF'+[header,...rows].map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
  }
  // Treat imported records as untrusted drafts. Recompute model output and clear decisions.
  function restore(text) {
    ensure(typeof text==='string' && text.length<=650000,'FORMAT');
    let raw;
    try { raw=JSON.parse(text); } catch { throw new Error('FORMAT'); }
    ensure(plain(raw) && raw.schema===schema && Array.isArray(raw.items) &&
      raw.items.length>=1 && raw.items.length<=50,'FORMAT');
    const notes=raw.items.map(item=>{
      ensure(plain(item),'FORMAT');
      return clean(item.source,600,true);
    }).join('\n');
    let board=create({site:raw.site,date:raw.date,asOf:raw.asOf,notes});
    raw.items.forEach((item,i)=>{
      ensure(item.id===board.items[i].id && ['pending','open','closed','excluded'].includes(item.state),'FORMAT');
      const patch=Object.fromEntries(Object.keys(limits).map(k=>[k,item[k]]));
      board=edit(board,item.id,patch);
      const prior=item.closedOn || item.priorClosure;
      if(prior && isDate(prior) && prior>=board.date && prior<=board.asOf)
        board.items[i].priorClosure=prior;
    });
    return board;
  }
  return Object.freeze({actions,categories,create,append,at,edit,confirmItem,close,exclude,reopen,
    late,missing,summary,email,csv,restore,isDate});
});
