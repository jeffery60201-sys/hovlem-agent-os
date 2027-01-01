// SPDX-License-Identifier: MIT
'use strict';
const { DatabaseSync }=require('node:sqlite');
const {assess}=require('./core.js');
const {rank}=require('./prospects.js');

// This is a local history of submitted document sets. A new version is always unapproved.
function openArchive(filename){
  const db=new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS bundles(
      id INTEGER PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, po TEXT NOT NULL,
      sku TEXT NOT NULL, documents TEXT NOT NULL, ready INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS by_po ON bundles(po,id);
    CREATE TABLE IF NOT EXISTS runs(
      id INTEGER PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP,
      bundle INTEGER NOT NULL REFERENCES bundles(id), phase TEXT NOT NULL, log TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS leads(row TEXT PRIMARY KEY);`);
  function transact(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const value=fn();db.exec('COMMIT');return value;}
    catch(err){db.exec('ROLLBACK');throw err;}
  }
  const latest=po=>db.prepare('SELECT * FROM bundles WHERE po=? ORDER BY id DESC LIMIT 1').get(po);
  function save(input){
    const check=assess(input);
    if(!check.documents.some(d=>d.type==='PO'&&d.id===check.po)||
       check.documents.filter(d=>d.type==='PO').length!==1||
       check.documents.some(d=>d.po!==check.po))throw Error('Import one complete order at a time');
    const docs=check.documents.slice().sort((a,b)=>a.id<b.id?-1:1);
    const raw=JSON.stringify(docs);
    return transact(()=>{
      const current=latest(check.po);
      if(current?.documents===raw)return {id:current.id,unchanged:true,check};
      const sku=docs.find(d=>d.type==='PO').sku;
      const stmt=db.prepare('INSERT INTO bundles (po,sku,documents,ready) VALUES (?,?,?,?)');
      const id=stmt.run(check.po,sku,raw,Number(check.ready)).lastInsertRowid;
      return {id,unchanged:false,check};
    });
  }
  function load(po){
    const row=latest(po);
    if(!row)throw Error('No matching order');
    return {id:row.id,documents:JSON.parse(row.documents)};
  }
  function record(id,snapshot){
    return transact(()=>{
      const current=latest(snapshot.check.po);
      if(!current||current.id!==id)throw Error('A newer document set exists. Review it first.');
      const docs=snapshot.check.documents.slice().sort((a,b)=>a.id<b.id?-1:1);
      if(current.documents!==JSON.stringify(docs))throw Error('The reviewed documents differ.');
      const audit={days:snapshot.days,actions:snapshot.log,decisions:snapshot.state?.events||[],
        source:snapshot.state?.mode||'documents'};
      db.prepare('INSERT INTO runs(bundle,phase,log) VALUES(?,?,?)').run(id,snapshot.phase,JSON.stringify(audit));
    });
  }
  function history(term=''){
    const stmt=db.prepare(`SELECT b.id, b.po, b.sku, b.created, b.ready, b.documents,
      (SELECT phase FROM runs WHERE bundle=b.id ORDER BY id DESC LIMIT 1) AS lastPhase
      FROM bundles b WHERE instr(lower(po),lower(?)) OR instr(lower(sku),lower(?))
      ORDER BY b.id DESC LIMIT 100`);
    return stmt.all(term,term).map(({documents,ready,...row})=>{
      const c=assess(JSON.parse(documents));
      return {...row,ready:Boolean(ready),unitCents:c.unitCents,amountCents:c.amountCents,issues:c.issues};
    });
  }
  function audit(id){
    return db.prepare('SELECT created,phase,log FROM runs WHERE bundle=? ORDER BY id DESC LIMIT 100')
      .all(id).map(r=>({...r,log:JSON.parse(r.log)}));
  }
  function addProspects(rows){
    const keys=['company','country','domain','category','channel','contacted','blocked'];
    if(!Array.isArray(rows)||!rows.length||rows.length>5000)throw Error('Provide 1–5000 leads');
    return transact(()=>{
      const insert=db.prepare('INSERT OR IGNORE INTO leads(row) VALUES (?)');
      let added=0;
      for(const row of rows){
        if(!row||Object.keys(row).length!==keys.length||!keys.every(k=>Object.hasOwn(row,k))||
          !keys.slice(0,5).every(k=>typeof row[k]==='string'&&row[k].length<=256)||
          typeof row.contacted!=='boolean'||typeof row.blocked!=='boolean'||rank([row]).length!==1)
          throw Error('Review the lead list. All rows must have a usable domain and explicit flags.');
        added+=insert.run(JSON.stringify(Object.fromEntries(keys.map(k=>[k,row[k]])))).changes;
      }
      return added;
    });
  }
  const search=(query='')=>rank(db.prepare('SELECT row FROM leads ORDER BY rowid').all().map(r=>JSON.parse(r.row)),query);
  return {save,load,record,history,audit,addProspects,search,close:()=>db.close()};
}
module.exports={openArchive};
