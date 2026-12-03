export async function boundedText(response,max,timeoutMs=5000){
 if(!response.body)return '';
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,text='',timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('body_timeout')),timeoutMs);});
 try{
  while(true){const {done,value}=await Promise.race([reader.read(),deadline]);if(done)break;size+=value.byteLength;if(size>max)throw Error('oversized');text+=decoder.decode(value,{stream:true});}
  return text+decoder.decode();
 }catch(error){void reader.cancel().catch(()=>{});throw error;}
 finally{clearTimeout(timer);reader.releaseLock();}
}
