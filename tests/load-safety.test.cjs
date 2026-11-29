const {test}=require('node:test');const assert=require('node:assert/strict');
const {localBaseUrl,protectedPageOk,portalDestination,writeRecorded}=require('./load/checks.js');
test('load tools reject production, malformed URLs and credential-bearing targets',()=>{
 for(const target of ['https://upc-connect.vercel.app','https://www.upc-connect.org','http://localhost.evil.test:3340','http://user:pass@localhost:3340','http://localhost:3340/portal','https://localhost:3340'])assert.throws(()=>localBaseUrl(target),/isolated local/);
 for(const target of ['http://127.0.0.1:3340','http://localhost:3340/','http://host.docker.internal:3340','http://[::1]:3340'])assert.equal(localBaseUrl(target),target.replace(/\/$/,''));
});
test('protected content validation rejects HTTP200 error shells and unexpected redirects',()=>{
 const response={status:200,headers:{},body:'Account menu Member Registrations'};
 assert(protectedPageOk(response,'Member Registrations'));
 assert(!protectedPageOk({...response,body:response.body+' Dashboard could not be loaded'},'Member Registrations'));
 assert(!protectedPageOk({...response,headers:{Location:'/login'}},'Member Registrations'));
 assert(!protectedPageOk({...response,body:'Sign in to your account'},'Member Registrations'));
 assert.equal(portalDestination('http://127.0.0.1:3340/portal/reports','http://127.0.0.1:3340'),'/portal/reports');
 assert.equal(portalDestination('https://other.test/portal/reports','http://127.0.0.1:3340'),null);
 assert.equal(portalDestination('/login','http://127.0.0.1:3340'),null);
 assert.equal(portalDestination(null,'http://127.0.0.1:3340','<meta id="__next-page-redirect" http-equiv="refresh" content="1;url=/portal/reports"/>'),'/portal/reports');
 assert.equal(portalDestination(null,'http://127.0.0.1:3340','<meta id="__next-page-redirect" http-equiv="refresh" content="1;url=https://evil.test/portal/reports"/>'),null);
 assert(writeRecorded({status:200,body:'1:{"outcome":"recorded"}'}));
 assert(!writeRecorded({status:200,body:'1:{"outcome":"duplicate"}'}));
 assert(!writeRecorded({status:200,body:'1:E{"digest":"failed"}'}));
});
