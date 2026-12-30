'use strict';
// Narrow checks for client-side API mistakes that survive a JavaScript parse.
// Apply only to browser source, not to fixtures or CI scripts.
module.exports = function checkBrowserApi(code) {
  // Ignore whole-line comments and keep original line numbers for diagnostics.
  code = code.replace(/^[ \t]*(?:\/\/|\*)[^\n]*/gm,'');
  const issues = [];
  function reject(pattern, message) {
    const found = pattern.exec(code);
    if (found) issues.push('line ' + code.slice(0,found.index).split('\n').length + ': ' + message);
  }
  reject(/\.LoadAssetContainerAsync\s*\(\s*["']{2}\s*,\s*["'][^"'\n]+["']\s*,\s*["'][^"'\n]+["']\s*,/,
    'Loader scene argument is a string. Check root URL and file name.');
  reject(/\.is(?:Skinned)?Mesh\b/, 'Three.js flag in Babylon code. Check material and skeleton.');
  reject(/\.(?:add|remove)Event(?!Listener\b)\w+\s*\(\s*['"](?:resize|pointer\w+|click|key\w+)['"]/,
    'Check DOM event listener spelling.');
  reject(/\.querySelector\s*\([^()]*\)\s*\??\.forEach\s*\(/,
    'querySelector returns one element, not a collection.');
  if (/\b(?:const|let|var)\s+\$\s*=\s*\w+\s*=>\s*document\.querySelector\(/.test(code)) {
    reject(/(?<![\w$])\$\s*\([^()]*\)\s*\??\.forEach\s*\(/,
      'Single-element selector used as a list.');
  }
  if (issues.length) throw Error(issues.join('\n'));
};
