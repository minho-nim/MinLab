// Real filesystem probe: uses the same Workspace implementation as the Windows app.
use minfolder_lib::filesystem::Workspace;
use serde_json::{json,Value};
use std::{fs,io::{self,BufRead,Write},path::Path,time::Instant};
fn prepare(base:&Path,large_mib:u64)->Result<Value,String>{
 fs::create_dir_all(base).map_err(|e|e.to_string())?;
 let block:Vec<u8>=(0..1024*1024).map(|n|((n*31+n/251)%251) as u8).collect();
 for (name,count,mib) in [("small-100",100,0),("large-100",100,large_mib)]{
  let dir=base.join(name);fs::create_dir_all(&dir).map_err(|e|e.to_string())?;
  for n in 0..count{let mut file=fs::File::create(dir.join(format!("업무자료_{n:03}.pdf"))).map_err(|e|e.to_string())?;
   if mib==0{file.write_all(&block[..4096]).map_err(|e|e.to_string())?;}else{for _ in 0..mib{file.write_all(&block).map_err(|e|e.to_string())?;}}file.sync_all().map_err(|e|e.to_string())?;
  }
 }
 let tree=base.join("tree-100");for n in 0..100{let dir=tree.join(format!("공사폴더_{n:03}"));fs::create_dir_all(&dir).map_err(|e|e.to_string())?;for f in 0..100{fs::write(dir.join(format!("절차서_{f:03}.pdf")),&block[..4096]).map_err(|e|e.to_string())?;}}
 Ok(json!({"small-100":{"files":100,"bytes":409600},"large-100":{"files":100,"bytes":100*large_mib*1024*1024},"tree-100":{"folders":100,"nestedFiles":10000,"bytes":40960000}}))
}
fn action(ws:&mut Workspace,v:&Value)->Result<Value,String>{
 let op=v["cmd"].as_str().ok_or("missing cmd")?;let a=&v["args"];
 match op{
  "prepare"=>prepare(Path::new(a["path"].as_str().ok_or("path")?),a["largeMib"].as_u64().unwrap_or(10)),
  "connect_root"=>serde_json::to_value(ws.connect(Path::new(a["path"].as_str().ok_or("path")?))?).map_err(|e|e.to_string()),
  "list_directory"=>serde_json::to_value(ws.list(a["id"].as_str().ok_or("id")?,a["reset"].as_bool().unwrap_or(false))?).map_err(|e|e.to_string()),
  "move_history"=>serde_json::to_value(ws.move_history()?).map_err(|e|e.to_string()),
  _=>Err(format!("Unsupported read-only benchmark command: {op}"))
 }
}
fn main(){let mut ws=Workspace::default();for line in io::stdin().lock().lines(){let start=Instant::now();let result=line.map_err(|e|e.to_string()).and_then(|s|serde_json::from_str::<Value>(&s).map_err(|e|e.to_string())).and_then(|v|action(&mut ws,&v));let elapsed=start.elapsed().as_secs_f64()*1000.;let value=match result{Ok(data)=>json!({"ok":true,"data":data,"elapsedMs":elapsed}),Err(error)=>json!({"ok":false,"error":error,"elapsedMs":elapsed})};println!("{value}");io::stdout().flush().unwrap();}}
