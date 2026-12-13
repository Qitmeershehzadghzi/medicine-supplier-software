import mongoose from 'mongoose';
import {indexes} from './src/utils/performanceIndexes.js';
const mode=process.argv[2]||'plan';
if(!process.env.MONGO_URI || !['plan','apply','rollback'].includes(mode))throw Error('Set MONGO_URI, use plan, apply or rollback');
try {
 await mongoose.connect(process.env.MONGO_URI,{autoIndex:false,autoCreate:false});
 if(mode!=='plan' && process.env.CONFIRM_DB!==mongoose.connection.name)throw Error('Set CONFIRM_DB to the exact database name');
 // Production autoIndex is off. Install missing pre-existing compound register
 // indexes under their normal Mongoose names, but never roll them back here.
 const prerequisites=[];
 for(const name of new Set(indexes.map(i=>i[0]))){
   const {default:model}=await import('./src/models/'+name+'.js');
   for(const [key,opts] of model.schema.indexes()){
     if(opts.unique||opts.name||Object.keys(key).length<2) continue;
     prerequisites.push([name,key,Object.entries(key).flat().join('_')]);
   }
 }
 for(const [name,key,index,partialFilterExpression] of [...prerequisites,...indexes]){
   const {default:model}=await import('./src/models/'+name+'.js');
   const coll=model.collection;
   const existing=await coll.indexes().catch(error=>{
     if(error.code===26)return [];
     throw error;
   });
   const same=existing.find(i=>JSON.stringify(i.key)===JSON.stringify(key)&&JSON.stringify(i.partialFilterExpression)===JSON.stringify(partialFilterExpression));
   console.log(mongoose.connection.name,name,index,same?.name||'missing');
   if(mode==='apply'&&!same) await coll.createIndex(key,{name:index,...(partialFilterExpression?{partialFilterExpression}:{})});
   if(mode==='rollback'&&index.startsWith('perf_')&&same?.name===index&&process.argv.slice(3).includes(index))await coll.dropIndex(index);
 }
}finally{await mongoose.disconnect()}
