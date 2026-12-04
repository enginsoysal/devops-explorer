const fs=require('node:fs/promises');
const {createReadStream}=require('node:fs');
const {createHash}=require('node:crypto');
const {createDeflate}=require('node:zlib');
const {Readable,Writable}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const TYPES={commit:1,tree:2,blob:3};
function objectId(type,body){return createHash('sha1').update(`${type} ${body.length}\0`).update(body).digest('hex');}
function objectHeader(type,size){
 if(!TYPES[type]||!Number.isSafeInteger(size)||size<0)throw Error('Invalid Git object.');
 let n=BigInt(size),first=(TYPES[type]<<4)|Number(n&15n);n>>=4n;const bytes=[first|(n?128:0)];
 while(n){const byte=Number(n&127n);n>>=7n;bytes.push(byte|(n?128:0));}return Buffer.from(bytes);
}
function treeBody(entries){
 const ordered=[...entries].sort((a,b)=>Buffer.compare(Buffer.from(a.name+(a.mode==='40000'?'/':'')),Buffer.from(b.name+(b.mode==='40000'?'/':''))));
 return Buffer.concat(ordered.map(e=>{
  if(!/^[a-f0-9]{40}$/.test(e.oid)||!['40000','100644','100755','120000','160000'].includes(e.mode)||!e.name||/[\0/]/.test(e.name))throw Error('Invalid repository tree entry.');
  return Buffer.concat([Buffer.from(e.mode+' '+e.name+'\0'),Buffer.from(e.oid,'hex')]);
 }));
}
function packet(value){const body=Buffer.isBuffer(value)?value:Buffer.from(value);if(body.length+4>65520)throw Error('Git protocol command is too long.');return Buffer.concat([Buffer.from((body.length+4).toString(16).padStart(4,'0')),body]);}
function packets(data){
 const result=[];let at=0;
 while(at<data.length){
  if(at+4>data.length||!/^[a-f0-9]{4}$/i.test(data.subarray(at,at+4).toString()))throw Error('Invalid Git server packet.');
  const size=parseInt(data.subarray(at,at+4).toString(),16);at+=4;
  if(size===0){result.push(null);continue;}
  if(size<4||at+size-4>data.length)throw Error('Incomplete Git server packet.');
  result.push(data.subarray(at,at+size-4));at+=size-4;
 }return result;
}
async function* packetStream(stream){
 let pending=Buffer.alloc(0);
 for await(const chunk of stream){
  pending=Buffer.concat([pending,Buffer.from(chunk)]);
  while(pending.length>=4){
   if(!/^[a-f0-9]{4}$/i.test(pending.subarray(0,4).toString()))throw Error('Invalid Git server packet.');
   const size=parseInt(pending.subarray(0,4).toString(),16);
   if(size===0){yield null;pending=pending.subarray(4);continue;}
   if(size<4)throw Error('Invalid Git server packet length.');
   if(pending.length<size)break;
   yield pending.subarray(4,size);pending=pending.subarray(size);
  }
 }
 if(pending.length)throw Error('Incomplete Git server packet.');
}
async function writePack(file,objects,{signal,progress=()=>{}}={}){
 const handle=await fs.open(file,'wx');const hash=createHash('sha1');let bytes=0;
 async function write(chunk){
  signal?.throwIfAborted();hash.update(chunk);let offset=0;
  while(offset<chunk.length){const result=await handle.write(chunk,offset,chunk.length-offset);offset+=result.bytesWritten;}bytes+=chunk.length;
 }
 try{
  const header=Buffer.alloc(12);header.write('PACK');header.writeUInt32BE(2,4);header.writeUInt32BE(objects.size,8);await write(header);
  let done=0;
  for(const [oid,object] of objects){
   await write(objectHeader(object.type,object.size));
   const source=object.buffer?Readable.from([object.buffer]):createReadStream(object.file);
   const verify=createHash('sha1').update(`${object.type} ${object.size}\0`);let read=0;
   const checked=async function*(chunks){for await(const chunk of chunks){signal?.throwIfAborted();read+=chunk.length;verify.update(chunk);yield chunk;}};
   await pipeline(source,checked,createDeflate(),new Writable({write(chunk,_encoding,callback){write(chunk).then(()=>callback(),callback);}}),{signal});
   if(read!==object.size||verify.digest('hex')!==oid)throw Error('A staged file changed while building the upload. Review again.');
   progress(++done,objects.size,bytes);
  }
  const trailer=hash.digest();let at=0;while(at<trailer.length){at+=(await handle.write(trailer,at,trailer.length-at)).bytesWritten;}
  return bytes+trailer.length;
 }finally{await handle.close();}
}
module.exports={objectId,objectHeader,treeBody,packet,packets,packetStream,writePack};
