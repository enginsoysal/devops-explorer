const test=require('node:test'),assert=require('node:assert/strict');
const {redactDiagnostics,lineOutput,TransferLogs}=require('../electron/diagnostics.cjs');
test('diagnostics redact secrets split across chunks and preserve complete UTF-8 lines',()=>{
 const lines=[],secret='synthetic-private-token',output=lineOutput(line=>lines.push(line),[secret]);
 const data=Buffer.from('é file\nAuthorization: Bearer '+secret+'\n'+Buffer.from(':'+secret).toString('base64')+'\rfinal');
 for(let i=0;i<data.length;i+=1)output.write(data.subarray(i,i+1));output.flush();
 assert.equal(lines[0],'é file');assert.equal(lines[1],'Authorization: Bearer [redacted]');assert.equal(lines[2],'[redacted]');assert.equal(lines[3],'final');
 assert.equal(redactDiagnostics('\x1b[31m{"access_token":"private"} https://example.invalid/path?sig=private\x1b[0m'),' {"access_token":"[redacted]"} https://example.invalid/path?[redacted]'.trim());
});
test('session logs retain every chronological entry and support independent cursors',()=>{
 const logs=new TransferLogs(()=> 'synthetic-time');logs.start('a');logs.start('b');
 for(let i=0;i<1001;i++)logs.append('a','Step '+i);
 assert.equal(logs.read('a').entries.length,1001);assert.deepEqual(logs.read('a',1000),{entries:[{sequence:1001,time:'synthetic-time',text:'Step 1000'}],cursor:1001});
 assert.equal(logs.read('b').entries.length,0);assert.throws(()=>logs.read('missing'));assert.throws(()=>logs.read('a',-1));
 assert.equal(new TransferLogs().sessions.size,0);
});
