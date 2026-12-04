// Git attribute matching for LFS selection only. File bytes are otherwise preserved.
function tokens(line){
 const result=[];let at=0;
 while(at<line.length){while(/\s/.test(line[at]||'')&&at<line.length)at++;if(at===line.length)break;
  let value='';
  if(line[at]==='"'){
   at++;let closed=false;const bytes=[];
   while(at<line.length){let c=line[at++];if(c==='"'){closed=true;break;}if(c==='\\'){
    c=line[at++];if(c===undefined)throw Error('Invalid quoted attribute pattern.');
    if(/[0-7]/.test(c)){let oct=c;for(let i=0;i<2&&/[0-7]/.test(line[at]||'');i++)oct+=line[at++];if(value){bytes.push(Buffer.from(value));value='';}bytes.push(Buffer.from([parseInt(oct,8)]));continue;}
    value+=({n:'\n',r:'\r',t:'\t',b:'\b',f:'\f',v:'\v'}[c]??c);
   }else value+=c;}
   if(!closed)throw Error('Invalid quoted attribute pattern.');
   if(bytes.length){bytes.push(Buffer.from(value));value=Buffer.concat(bytes).toString('utf8');}
  }else{while(at<line.length&&!/\s/.test(line[at]))value+=line[at++];}
  result.push(value);
 }return result;
}
function glob(pattern){
 let out='';
 for(let i=0;i<pattern.length;i++){
  const c=pattern[i];
  if(c==='\\'){if(++i===pattern.length)throw Error('Invalid attribute escape.');out+=pattern[i].replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
  else if(c==='*'){
   if(pattern[i+1]==='*'&&(i===0||pattern[i-1]==='/')&&(i+2===pattern.length||pattern[i+2]==='/')){
    i++;if(pattern[i+1]==='/'){out+='(?:.*/)?';i++;}else out+='.*';
   }else out+='[^/]*';
  }else if(c==='?')out+='[^/]';
  else if(c==='['){let end=i+1;if(pattern[end]==='!'||pattern[end]==='^')end++;if(pattern[end]===']')end++;while(end<pattern.length&&pattern[end]!==']')end++;if(end===pattern.length)throw Error('Invalid attribute character class.');let cls=pattern.slice(i+1,end);if(cls.startsWith('!'))cls='^'+cls.slice(1);out+='(?!/)['+cls+']';i=end;}
  else out+=c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 }return new RegExp('^'+out+'$');
}
function parseAttributes(text,base=''){
 const rules=[];
 for(const line of text.replace(/^\ufeff/,'').split(/\r?\n/)){
  if(!line.trim()||line.trimStart().startsWith('#'))continue;
  const [pattern,...attributes]=tokens(line);if(!pattern||!attributes.length)continue;
  if(pattern.startsWith('[attr]'))throw Error('Custom attribute macros need review before using the built-in uploader. Expand the macro in .gitattributes first.');
  if(pattern.startsWith('!'))throw Error('Negative attribute patterns are not supported by Git. Review .gitattributes.');
  if(pattern.endsWith('/'))continue;
  const trimmed=pattern.replace(/^\//,'');rules.push({base,basename:!pattern.startsWith('/')&&!trimmed.includes('/'),match:glob(trimmed),attributes});
 }return rules;
}
function filterFor(file,rules){
 let filter;
 for(const rule of rules){
  if(rule.base&&!file.startsWith(rule.base+'/'))continue;
  const relative=rule.base?file.slice(rule.base.length+1):file;
  if(!rule.match.test(rule.basename?relative.split('/').pop():relative))continue;
  for(const attr of rule.attributes){if(attr.startsWith('filter='))filter=attr.slice(7);else if(['-filter','!filter','filter'].includes(attr))filter=undefined;}
 }return filter;
}
function literalAttributePath(file){
 // Escape glob metacharacters, then C-quote the resulting root-relative pattern.
 return JSON.stringify('/'+file.replace(/[\\*?\[\]]/g,'\\$&'));
}
module.exports={parseAttributes,filterFor,literalAttributePath};
