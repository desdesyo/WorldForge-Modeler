import test from 'node:test';
import assert from 'node:assert/strict';
import {searchCommonsImages} from './worldforge-reference-search.mjs';

test('Commons search returns only usable images with permissive licenses', async()=>{
 const fakeFetch=async url=>{
  const parsed=new URL(url);
  assert.equal(parsed.searchParams.get('origin'),' *'.trim());
  return {ok:true,json:async()=>({query:{pages:{
   1:{title:'File:Cucumber.jpg',imageinfo:[{thumburl:'https://img.test/cucumber.jpg',url:'https://img.test/full.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Cucumber.jpg',width:1200,height:800,extmetadata:{LicenseShortName:{value:'CC BY-SA 4.0'},Artist:{value:'<a>Photographer</a>'}}}]},
   2:{title:'File:Restricted.jpg',imageinfo:[{thumburl:'https://img.test/restricted.jpg',url:'https://img.test/restricted.jpg',extmetadata:{LicenseShortName:{value:'All rights reserved'}}}]}
  }}})};
 };
 const results=await searchCommonsImages('cucumber',{fetchImpl:fakeFetch});
 assert.equal(results.length,1);
 assert.equal(results[0].title,'Cucumber.jpg');
 assert.equal(results[0].license,'CC BY-SA 4.0');
 assert.equal(results[0].author,'Photographer');
});

test('Commons search rejects short queries and HTTP errors',async()=>{
 await assert.rejects(()=>searchCommonsImages('x'),/минимум два/);
 await assert.rejects(()=>searchCommonsImages('chair',{fetchImpl:async()=>({ok:false,status:429})}),/HTTP 429/);
});
