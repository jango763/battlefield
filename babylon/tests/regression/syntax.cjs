'use strict';
const { Script } = require('node:vm');
const { wrap } = require('node:module');
const { execFileSync } = require('node:child_process');
const path = require('node:path').posix;

function parse(file, source, module = false) {
  if (!file.endsWith('.cjs')) require('./browser-api.cjs')(source);
  if (module || file.endsWith('.mjs')) {
    execFileSync(process.execPath,['--input-type=module','--check'],{input:source,stdio:'pipe'});
  } else {
    // A plain parse misses collisions with CommonJS bindings like "module".
    const code = file.endsWith('.cjs') ? wrap(source.replace(/^#![^\n]*/,'')) : source;
    new Script(code,{filename:file});
  }
}

function attribute(attrs, name) {
  const match = attrs.match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))','i'));
  return match && (match[1] ?? match[2] ?? match[3]);
}

module.exports = function check(file, source, tracked, modules = new Set()) {
  if (/\.c?js$|\.mjs$/.test(file)) return parse(file,source,modules.has(file));
  if (!file.endsWith('.html')) return;
  const html = source.replace(/<!--[\s\S]*?-->/g,'');
  for (const [,attrs,body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const type = (attribute(attrs,'type') || '').toLowerCase();
    if (type && !/^(?:module|(?:text|application)\/(?:java|ecma)script)$/.test(type)) continue;
    const src = attribute(attrs,'src');
    if (src === null) parse(file,body,type === 'module');
    else if (!/^(?:[a-z]+:|\/)/i.test(src)) {
      const target = path.join(path.dirname(file),decodeURIComponent(src.split(/[?#]/)[0]));
      if (type === "module") modules.add(target);
      if (tracked && !tracked.has(target)) throw Error('Missing local script ' + target);
    }
  }
};
