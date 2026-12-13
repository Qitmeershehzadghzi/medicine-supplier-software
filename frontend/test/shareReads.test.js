import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shareReads} from '../src/api/shareReads.js';
test('same-user reads share transport, cancellation is per subscriber and writes separate generations',async()=>{
 const queue=[];
 const send=shareReads(config=>new Promise(resolve=>queue.push({resolve,config})),()=>Error('cancelled'));
 const req={url:'/customers',method:'get',headers:{Authorization:'A'}};
 const c=new AbortController();
 const a=send({...req,signal:c.signal}),b=send(req),other=send({...req,headers:{Authorization:'B'}});
 assert.equal(queue.length,2);
 c.abort();
 await assert.rejects(a,/cancelled/);
 assert.equal(queue[0].config.signal.aborted,false);
 const write=send({...req,method:'post'});
 const fresh=send(req);
 assert.equal(queue.length,4);
 queue.forEach(({resolve},data)=>resolve({data}));
 assert.deepEqual((await Promise.all([b,other,write,fresh])).map(x=>x.data),[0,1,2,3]);
});
