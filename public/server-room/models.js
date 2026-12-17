// Shared by the room and the standalone element viewer.
function minLabModels(T){
  return roomModels(T, 'MinLab', 'minlab', rack=>rack.t)
}
function roomModels(T,site,promptName,rackName){
  function mergeG(gs){let nv=0,ni=0;for(const g of gs){nv+=g.attributes.position.count;ni+=g.index.count}
    const hu=gs.every(g=>g.attributes.uv),Pa=new Float32Array(nv*3),Na=new Float32Array(nv*3),Ua=hu?new Float32Array(nv*2):null,Ia=new(nv>65535?Uint32Array:Uint16Array)(ni);let ov=0,oi=0;
    for(const g of gs){Pa.set(g.attributes.position.array,ov*3);Na.set(g.attributes.normal.array,ov*3);if(hu)Ua.set(g.attributes.uv.array,ov*2);const ix=g.index.array;for(let i=0;i<ix.length;i++)Ia[oi+i]=ix[i]+ov;ov+=g.attributes.position.count;oi+=ix.length;g.dispose()}
    const m=new T.BufferGeometry();m.setAttribute('position',new T.BufferAttribute(Pa,3));m.setAttribute('normal',new T.BufferAttribute(Na,3));if(hu)m.setAttribute('uv',new T.BufferAttribute(Ua,2));m.setIndex(new T.BufferAttribute(Ia,1));return m}
  function parts(){
    const pieces=[],colors=[];
    function put(g,color){
      const c=new T.Color(color);
      for(let j=0;j<g.attributes.position.count;j++)colors.push(c.r,c.g,c.b);
      pieces.push(g)
    }
    function block(x,y,z,w,h,d,color){put(new T.BoxGeometry(w,h,d).translate(x,y,z),color)}
    function cord(curve,radius,color,minSteps=24){put(new T.TubeGeometry(curve,Math.max(minSteps,Math.ceil(curve.getLength()*72)),radius,6,false),color)}
    function finish(){
      const geo=mergeG(pieces);
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));return geo
    }
    return {put,block,cord,finish,get vertices(){return colors.length/3}}
  }

  function buildCart({cart,hardware,cartWheels=[],frameKick=()=>{},projectName=id=>id,anisotropy=1}){
    const add=(mesh,parent)=>{parent.add(mesh);return mesh};
    function plane(w,h,material,x,y,z,parent){
      const mesh=new T.Mesh(new T.PlaneGeometry(w,h),material);
      mesh.position.set(x,y,z);
      return add(mesh,parent)
    }
    function mkc(w,h){
      const c=document.createElement('canvas');c.width=w;c.height=h;
      return [c,c.getContext('2d')]
    }
    function ctex(canvas){
      const texture=new T.CanvasTexture(canvas);texture.encoding=T.sRGBEncoding;texture.anisotropy=anisotropy;return texture
    }
    function xtex(w,h,paint){const [canvas,ctx]=mkc(w,h);paint(ctx);return ctex(canvas)}
    const body=parts(),graphite='#101419',alloy='#73808b',trim='#25313a';
    const accent='#d95d09',inset='#080e13';
    // Round the corners with a short arc per quadrant. All static parts share one mesh.
    function shell(x,y,z,w,h,d,r,color){
      const g=new T.CylinderGeometry(r,r,h,12,1,false,Math.PI/12);
      const pos=g.attributes.position;
      for(let i=0;i<pos.count;i++){
        const u=pos.getX(i),v=pos.getZ(i);
        pos.setX(i,u+Math.sign(u)*(w/2-r));
        pos.setZ(i,v+Math.sign(v)*(d/2-r))
      }
      body.put(g.translate(x,y,z),color)
    }
    const caster=parts();
    for(const [r,d,color] of [[.047,.033,inset],[.032,.035,'#53616d'],[.014,.048,alloy]])
      caster.put(new T.CylinderGeometry(r,r,d,12).rotateZ(Math.PI/2),color);
    for(const side of [-1,1])for(let k=0;k<3;k++)
      caster.put(new T.BoxGeometry(.002,.012,.005).translate(side*.018,.024,0)
        .rotateX(k*2*Math.PI/3),k?alloy:accent);
    const tires=add(new T.InstancedMesh(caster.finish(),hardware,4),cart);
    const fork=parts();
    for(const side of [-1,1])fork.block(side*.021,.021,0,.005,.054,.025,trim);
    fork.block(0,.046,0,.046,.009,.032,trim);
    const wheelGeo=fork.finish();
    for(const side of [-1,1]){
      const x=side*.218;
      shell(x,.121,0,.066,.045,.47,.025,'#495762');
      for(const end of [-1,1]){
        const z=end*.193;
        shell(x,.121,z,.069,.048,.087,.026,graphite);
        body.block(x,.146,z,.031,.003,.008,accent);
        const wheel=add(new T.Mesh(wheelGeo,hardware),cart);
        wheel.position.set(x,.049,z);
        const index=cartWheels.length,spin=new T.Matrix4(),pose=new T.Matrix4();
        let angle=0;
        wheel.roll=(yaw,travel)=>{
          angle=(angle+travel/.047)%(2*Math.PI);
          wheel.rotation.y=yaw;wheel.updateMatrix();
          tires.setMatrixAt(index,pose.multiplyMatrices(wheel.matrix,spin.makeRotationX(angle)));
          tires.instanceMatrix.needsUpdate=true
        };
        wheel.roll(0,0);cartWheels.push(wheel)
      }
    }
    body.block(0,.121,-.045,.40,.041,.092,trim);
    shell(0,.162,-.045,.157,.052,.132,.022,graphite);
    shell(0,.412,-.045,.117,.49,.09,.012,alloy);
    body.block(0,.412,.001,.065,.47,.004,trim);
    body.block(0,.412,.004,.038,.47,.003,inset);
    shell(0,.652,-.045,.132,.046,.105,.012,graphite);
    shell(0,.803,-.045,.085,.27,.069,.01,'#465560');
    body.block(0,.651,.012,.062,.021,.016,accent);
    for(let j=0;j<5;j++)body.block(0,.71+j*.035,-.009,.017,.005,.004,graphite);
    // Lower tray, zipped tool case and strapped spare patch lead.
    shell(0,.516,.084,.383,.022,.174,.017,trim);
    for(const side of [-1,1])body.block(side*.186,.541,.084,.012,.034,.15,graphite);
    body.block(0,.536,.166,.357,.022,.012,graphite);
    shell(-.075,.555,.08,.185,.056,.124,.021,graphite);
    shell(-.075,.559,.08,.187,.005,.126,.021,accent);
    body.block(-.075,.584,.08,.076,.003,.018,trim);
    for(const y of [.532,.541,.55])
      body.put(new T.TorusGeometry(.055,.0045,4,14).rotateX(Math.PI/2).translate(.099,y,.08),'#146e87');
    for(const z of [.025,.135])body.block(.099,.542,z,.018,.03,.017,graphite);
    // Shallow lockable drawer under a bumper-edged worktop.
    shell(0,.912,0,.424,.089,.355,.024,trim);
    body.block(0,.913,.178,.376,.067,.008,inset);
    body.block(0,.913,.183,.364,.059,.005,'#394751');
    body.block(0,.914,.187,.145,.023,.005,graphite);
    body.block(0,.923,.191,.148,.007,.012,alloy);
    body.put(new T.CylinderGeometry(.011,.011,.006,10).rotateX(Math.PI/2).translate(.15,.914,.188),alloy);
    body.block(.15,.914,.192,.003,.012,.002,inset);
    shell(0,.972,0,.574,.032,.435,.034,graphite);
    shell(0,.987,0,.56,.013,.422,.028,'#303a43');
    for(const side of [-1,1]){
      body.block(side*.272,1.0,-.025,.012,.018,.324,trim);
      body.block(side*.205,.973,.251,.023,.024,.099,trim);
      body.block(side*.249,.973,.217,.032,.009,.003,accent);
      body.block(side*.128,1.008,-.114,.063,.012,.016,graphite)
    }
    const grip=(x,w,r,color)=>body.put(new T.CylinderGeometry(r,r,w,10)
      .rotateZ(Math.PI/2).translate(x,.973,.296),color);
    grip(0,.434,.014,trim);grip(0,.365,.017,inset);
    for(const side of [-1,1])grip(side*.18,.012,.018,accent);
    // Notebook, touchpad and wireless mouse.
    shell(0,.999,0,.355,.011,.236,.009,'#64707a');
    body.block(0,1.005,.076,.121,.002,.066,trim);
    body.block(0,1.006,.076,.116,.001,.061,'#515d67');
    shell(.222,.999,.048,.06,.011,.103,.029,graphite);
    body.put(new T.SphereGeometry(1,10,4,0,Math.PI*2,0,Math.PI/2)
      .scale(.03,.023,.051).translate(.222,1.004,.048),trim);
    body.block(.222,1.026,.031,.005,.005,.014,inset);
    const tilt=-.21;
    body.put(new T.BoxGeometry(.355,.219,.012).rotateX(tilt).translate(0,1.112,-.135),graphite);
    body.block(0,1.217,-.151,.007,.003,.002,'#455564');
    add(new T.Mesh(body.finish(),hardware),cart);
    const shade=xtex(256,256,c=>{
      function spot(x,y,r,alpha){
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,`rgba(0,0,0,${alpha})`);g.addColorStop(1,'rgba(0,0,0,0)');
        c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
      }
      spot(126,138,116,.26);spot(128,116,81,.14);
      for(const x of [58,198])for(const y of [66,190])spot(x,y,20,.65)
    });
    const shadow=plane(.8,.8,new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}),0,.01,0,cart);
    shadow.rotation.x=-Math.PI/2;shadow.raycast=()=>{};
    // Keep the notebook and rack selector in sync without a render target.
    // Pack the screen, key legends and asset tag into a single draw.
    const display=ctex(mkc(768,768)[0]);
    const ink=display.image.getContext('2d');
    ink.fillStyle='#12191f';ink.fillRect(0,448,768,320);
    ink.textAlign='center';ink.font='bold 21px monospace';
    ['1234567890-+=','QWERTYUIOP[]','ASDFGHJKL;','ZXCVBNM,./',''].forEach((line,row)=>{
      for(let k=0;k<15;k++){
        if(row===4&&k>3&&k<11)continue;
        const x=4+k*51,y=453+row*46;
        ink.fillStyle=row===0&&!k?accent:'#36424e';ink.fillRect(x,y,row===4&&k===3?403:46,41);
        ink.fillStyle='#e0e6eb';ink.fillText(line[k-1]||'',x+23,y+28)
      }
    });
    ink.textAlign='left';ink.fillStyle='#ff9237';ink.fillRect(0,697,14,71);
    ink.font='bold 43px sans-serif';ink.fillStyle='#ecf3f6';ink.fillText(site+'   MC-01   ·   손잡이 끌기',32,748,590);
    for(let i=0;i<20;i++)ink.fillRect(651+i*5,710,1+i%3,44);
    function decal(w,h,x,y,z,angle,top,height){
      const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setY(i,1-(top+(1-uv.getY(i))*height)/768);
      return g.rotateX(angle).translate(x,y,z)
    }
    let displayedRack;
    const cartScreen=rack=>{
      if(displayedRack===rack)return;
      displayedRack=rack;
      const c=display.image.getContext('2d');
      c.fillStyle='#081319';c.fillRect(0,0,768,444);
      c.fillStyle='#1f333d';c.fillRect(0,0,768,65);
      c.font='bold 28px monospace';c.fillStyle='#d8ebf2';c.fillText(site+'   /   POD-01',30,42);
      c.fillStyle='#52eab0';c.font='bold 54px monospace';
      c.fillText(rack?'RACK '+rack.c+'   /   LINKED':'>_ Console',42,149);
      if(rack){
        const bays=rack.items.filter(o=>o.id);
        c.font='bold 32px sans-serif';
        bays.forEach((o,i)=>{
          const x=42+i%2*338,y=232+Math.floor(i/2)*61;
          c.fillStyle='#72e9bc';c.fillText('U'+String(o.u).padStart(2,'0'),x,y);
          c.fillStyle='#d8ebf2';c.fillText(projectName(o.id),x+83,y,245)
        });
        if(!bays.length)c.fillText('예비 랙',42,232)
      }else{
        c.font='32px monospace';c.fillStyle='#bed3dc';c.fillText('TTY 01   /   CONSOLE READY',42,215);
        c.font='25px monospace';c.fillStyle='#7fa2b1';c.fillText('ls    ping    traceroute    help',42,252);
        c.fillStyle='#52eab0';c.fillText(promptName+' $ _',42,293)
      }
      c.fillStyle='#1d3943';c.fillRect(0,343,768,3);
      for(let i=0;i<5;i++){
        c.fillStyle=i<4?'#52eab0':'#536d79';c.fillRect(650+i*14,47-i*6,9,6+i*6)
      }
      c.font='bold 32px sans-serif';c.fillStyle='#52eab0';
      c.fillText(rack?rackName(rack):'랙 연결  /  터미널 열기',42,394);
      display.needsUpdate=true;frameKick()
    };
    cartScreen(null);
    add(new T.Mesh(mergeG([
      decal(.334,.193,0,1.114,-.128,tilt,0,444),
      decal(.322,.123,0,1.005,-.035,-Math.PI/2,449,236),
      decal(.32,.028,0,.973,.218,0,697,70)
    ]),new T.MeshBasicMaterial({map:display,toneMapped:false})),cart);
    return {cartScreen,tilt}
  }
  return {parts,mergeG,buildCart}
}
