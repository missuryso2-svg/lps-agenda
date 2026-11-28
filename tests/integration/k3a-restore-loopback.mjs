import http from "node:http";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const socketPath = "\\\\.\\pipe\\dockerDesktopLinuxEngine";
const side = process.argv[2];
assert.ok(["source","restore"].includes(side));
const run = "lps-k3a-" + side + "-7604190";
const items = [["db","5432/tcp"],["inbucket","8025/tcp"],["kong","8000/tcp"]];
function request(method,path,body) {
  return new Promise((resolve,reject)=>{
    const json=body&&JSON.stringify(body);
    const req=http.request({socketPath,method,path,headers:json?{"Content-Type":"application/json","Content-Length":Buffer.byteLength(json)}:{}},r=>{
      let b="";
      r.on("data",d=>b+=d);
      r.on("end",()=>{
        if(r.statusCode>=400) reject(new Error("Docker "+method+" status "+r.statusCode));
        else resolve(b?JSON.parse(b):null);
      });
    });
    req.on("error",reject); req.end(json);
  });
}
(async()=>{
  for(const [service,port] of items){
    const name="supabase_"+service+"_"+run;
    const old=await request("GET","/containers/"+name+"/json");
    const binding=old.HostConfig.PortBindings?.[port];
    assert.equal(Object.keys(old.HostConfig.PortBindings).length,1);
    assert.equal(binding.length,1);
    assert.match(binding[0].HostPort,/^599[01][124]$/);
    if (binding[0].HostIp === "127.0.0.1") {
      if (!old.State.Running) await request("POST", "/containers/" + name + "/start");
      continue;
    }
    if(old.State.Running) await request("POST","/containers/"+name+"/stop");
    const networks=Object.fromEntries(Object.entries(old.NetworkSettings.Networks).map(([n,e])=>[n,{Aliases:e.Aliases??[]}]));
    let config=old.Config;
    if(service==="kong"){
      const image="lps-k3a-kong-local:"+side;
      execFileSync("docker",["commit",old.Id,image],{stdio:["ignore","pipe","pipe"]});
      config={...config,Image:image};
    }
    const host={...old.HostConfig,PortBindings:{[port]:[{HostIp:"127.0.0.1",HostPort:binding[0].HostPort}]}};
    await request("POST","/containers/"+old.Id+"/rename?name="+name+"-before-bind");
    await request("POST","/containers/create?name="+name,{...config,HostConfig:host,NetworkingConfig:{EndpointsConfig:networks}});
    await request("POST","/containers/"+name+"/start");
    const published=execFileSync("docker",["port",name,port],{encoding:"utf8"}).trim();
    assert.equal(published,"127.0.0.1:"+binding[0].HostPort);
    console.log("PASS "+side+" "+service+" loopback "+published);
  }
})().catch(error=>{console.log("FAIL local isolation "+error.message);process.exitCode=1;});
