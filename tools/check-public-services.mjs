import assert from 'node:assert/strict';
import {writeFile,mkdir,appendFile} from 'node:fs/promises';

// 跟随士多官网的商城接口，只做匿名 GET，不创建会话或发送业务写请求。
const base='https://api2.ldcstore.com/api/shop';
const headers={
  Accept:'application/json',
  'User-Agent':'FluxDO-Plugins (+https://github.com/Lingyan000/fluxdo-plugins)',
  // 不将巡检流量计入个性化推荐。
  'X-Discovery-Privacy':'opt-out',
};
const evidence=[];
let outcome='passed',reason='';
class ServiceUnavailable extends Error {}
async function read(path){
  const endpoint=path.split('?')[0];
  const start=performance.now();let response;
  try{response=await fetch(base+path,{headers,signal:AbortSignal.timeout(15000),redirect:'error'});}
  catch{
    evidence.push({path:endpoint,status:null,ms:Math.round(performance.now()-start)});
    throw new ServiceUnavailable(`${base}${endpoint} 网络不可达，未完成接口契约验证`);
  }
  evidence.push({path:endpoint,status:response.status,ms:Math.round(performance.now()-start)});
  if([401,403,429].includes(response.status)||response.status>=500){
    const challenge=response.headers.get('cf-mitigated')==='challenge'?'（人机验证）':'';
    throw new ServiceUnavailable(`${base}${endpoint} 返回 HTTP ${response.status}${challenge}，未完成接口契约验证`);
  }
  assert.equal(response.status,200,path);assert.match(response.headers.get('content-type')||'',/json/);
  const json=await response.json();assert.equal(json.success,true);assert.ok(json.data&&typeof json.data==='object');return json.data;
}
try{
  const categories=await read('/categories');assert.ok(Array.isArray(categories.categories));
  const catalog=await read('/products?page=1&pageSize=3');assert.ok(Array.isArray(catalog.products));assert.ok(catalog.pagination);
  if(!catalog.products.length)throw new ServiceUnavailable('商品列表为空，无法校验商品详情和评论');
  for(const summary of catalog.products.slice(0,2)){
    assert.ok(summary.id!=null);const id=encodeURIComponent(summary.id);
    const detail=await read('/products/'+id);assert.equal(String(detail.product?.id),String(summary.id));
    assert.equal(typeof detail.product.name,'string');
    const comments=await read('/products/'+id+'/comments?page=1&pageSize=1');assert.ok(Array.isArray(comments.comments));
  }
  console.log(`${base} 的分类、商品、详情和评论校验通过，共 ${evidence.length} 次匿名请求`);
}catch(error){
  outcome=error instanceof ServiceUnavailable?'unavailable':'contract_failed';reason=error.message;
  console.error(reason);process.exitCode=1;
}finally{
  await mkdir('artifacts',{recursive:true});
  await writeFile('artifacts/public-contract.json',JSON.stringify({base,outcome,reason,requests:evidence},null,2)+'\n');
  if(process.env.GITHUB_STEP_SUMMARY){
    const summary=reason||'分类、商品、详情和评论均通过校验';
    await appendFile(process.env.GITHUB_STEP_SUMMARY,`公开服务检查 ${outcome}\n\n${base} · ${evidence.length} 次匿名请求\n\n${summary}\n`);
  }
}
