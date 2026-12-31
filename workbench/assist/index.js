// SPDX-License-Identifier: MIT
'use strict';
const {answer}=require('./retrieval.js');
const {suggest}=require('./quote.js');
const {documents,history,sampleRequest}=require('./seeds.js');

module.exports={answer,suggest,documents,history,sampleRequest};
