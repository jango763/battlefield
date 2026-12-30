'use strict';
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const check = require('./syntax.cjs');
const pairs = JSON.parse(fs.readFileSync(0,'utf8'));
const errors = new Map();
const modules = new Set();
function inspect(file,hash) {
  const key = file + ':' + hash;
  if (!errors.has(key)) {
    const source = execFileSync('git',['cat-file','blob',hash],{encoding:'utf8',maxBuffer:16*1024*1024});
    try {
      check(file,source,null,modules);
      errors.set(key,'');
    } catch (error) {
      errors.set(key,error.message.split('\n')[0]);
    }
  }
  return errors.get(key);
}
// Gather module entry points from changed pages, then compare both revisions
// in the same mode. No historical scripts are evaluated.
for (const [,file,a,b] of pairs) if (file.endsWith('.html')) {
  inspect(file,a);
  inspect(file,b);
}
const hits = [];
for (const [ref,file,a,b] of pairs) {
  const before = inspect(file,a);
  if (before && !inspect(file,b)) hits.push([ref,file,before]);
}
process.stdout.write(JSON.stringify(hits));
