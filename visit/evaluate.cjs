// SPDX-License-Identifier: MIT
// Run with node visit/evaluate.cjs. No network, timing or private inputs.
'use strict';
const {classify,meta}=require('./model.js');
const assert=require('node:assert/strict');
const labels=['quality','packaging','delivery','process','review'];
const development=require('./heldout.json');
const final=require('./final-set.json');
const distinct=new Set();
function measure(rows){
  const confusion=Object.fromEntries(labels.map(k=>[k,Object.fromEntries(labels.map(j=>[j,0]))]));
  let matches=0, deferred=0, wrong=0, suggested=0, correctSuggestions=0;
  const errors=[];
  for(const {text,expected,lang} of rows){
    assert.ok(text.trim() && !distinct.has(text) && ['zh','en'].includes(lang) && labels.includes(expected));
    distinct.add(text);
    const {category}=classify(text);
    confusion[expected][category]++;
    if(category===expected) matches++;
    else {
      if(category==='review') deferred++;
      else wrong++;
      errors.push({text,expected,actual:category});
    }
    if(category!=='review'){
      suggested++;
      if(category===expected) correctSuggestions++;
    }
  }
  return {total:rows.length,matches,deferred,wrong,suggested,correctSuggestions,confusion,errors};
}
if(require.main===module){
  console.log(JSON.stringify({model:meta,development:measure(development),final:measure(final)},null,2));
}
