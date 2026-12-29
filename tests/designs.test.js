import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'manifold-3d';
import { DESIGNS, defaultsForDesign } from '../src/io/historical.js';
import { validateConfig, serializeConfig, toEditorConfig, toEditorConfig as migrateConfig } from '../src/io/config.js';
import { generateAssembly } from '../src/assembly.js';
import { validateMesh } from '../src/geometry.js';
import { encodeSTL } from '../src/io/stl.js';
import { GROUPS } from '../src/controls.js';
import { setLanguage } from '../src/i18n.js';
import { localizeModel, summaryLines } from '../src/model-text.js';
const wasm=await Module(); wasm.setup();
const cfg=(design,extra={})=>({...defaultsForDesign(design),...(design==='captured'?{visorRimOpening:33,...(Object.hasOwn(extra,'visorRimOuter')?{frontFace:'measured'}:{})}:{}),...extra});
const near=(a,b,tol=5e-5)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const solid=piece=>new wasm.Manifold(new wasm.Mesh({numProp:3,vertProperties:piece.positions,triVerts:piece.indices}));
function noIntersection(a,b,move=[0,0,0],angle=0){
 const handles=[];const own=x=>(handles.push(x),x);
 try{const x=own(solid(a)),y=own(own(own(solid(b)).rotate([0,0,angle])).translate(move)),z=own(x.intersect(y));assert.ok(z.volume()<1e-5,`intersection ${z.volume()}`)}finally{handles.reverse().forEach(x=>x.delete())}
}
function radialTravel(d, angle) {
 // Maximum +X displacement allowed by every face of the polygonal socket,
 // for this cartridge rotation. `drift` is a bound, not an available motion.
 const n=d.p.segments, rotation=angle*Math.PI/180;
 let limit=Infinity;
 for(let i=0;i<n;i++){
  const normal=(i+.5)*2*Math.PI/n, projection=Math.cos(normal);
  if(projection<=1e-8)continue;
  let support=-Infinity;
  for(let j=0;j<n;j++)support=Math.max(support,d.cartridgeRadius*Math.cos(j*2*Math.PI/n+rotation-normal));
  limit=Math.min(limit,(d.pocketRadius*d.cos-support)/projection);
 }
 return Math.max(0,limit-2e-5);
}
for(const design of Object.keys(DESIGNS))test(`v4 ${design}: all final printable pieces, canonical JSON and ES/EN STL equivalence`,()=>{
 setLanguage('es');const a=generateAssembly(wasm,defaultsForDesign(design));
 const json=JSON.parse(JSON.stringify(serializeConfig(a.parameters)));
 assert.equal(json.schemaVersion,5);assert.equal(json.design,undefined);assert.ok(json.optic&&json.grid&&json.fit&&json.body&&json.printing);
 assert.equal(json.mode,undefined);assert.equal(toEditorConfig(json).config.design,design);assert.equal(json.derived.mark,true);
 setLanguage('en');const b=generateAssembly(wasm,json);
 assert.deepEqual(serializeConfig(a.parameters),serializeConfig(b.parameters));assert.deepEqual(a.stats,b.stats);
 for(const kind of ['components','coupons'])for(let i=0;i<a[kind].length;i++){
  const x=a[kind][i],y=b[kind][i];assert.ok(validateMesh(x.positions,x.indices)>0);
  assert.deepEqual(encodeSTL(x.positions,x.indices),encodeSTL(y.positions,y.indices));
 }
 assert.equal(a.components.length,design==='plug'?3:['sleeve','captured'].includes(design)?2:1);
 for(const lang of ['es','en'])assert.ok(summaryLines(localizeModel(a,lang),lang).every(x=>x&&!x.includes('NaN')));
 setLanguage('es');
});
for(const design of ['captured','plug']){
 test(`v4 ${design}: aperture changes leave cartridge fit fixed and minimum frame intact`,()=>{
  const a=validateConfig(cfg(design)),b=validateConfig(cfg(design,{openingMode:'custom',opticalDiameter:30}));
  near(a.cartridgeRadius,b.cartridgeRadius);near(a.pocketRadius,b.pocketRadius);
  assert.ok(b.frameActual>=b.p.cartridgeRim);assert.ok(b.openingRadius<a.openingRadius);
  const fixed=validateConfig(cfg(design,{cartSizing:'fixed',cartDiameter:2*a.cartridgeRadius}));near(fixed.cartridgeRadius,a.cartridgeRadius);
 });
 test(`v4 ${design}: stand-off is physical, grid depth independent and all clearances collision-free`,()=>{
  const first = 0;
  const p=cfg(design,{height:3,gridStandOff:2,lensRecess:5}),d=validateConfig(p),m=generateAssembly(wasm,p),base=generateAssembly(wasm,{...p,gridStandOff:first});
  near(m.stats.totalLength-base.stats.totalLength,2-first);near(d.gridStart-d.ringStart,2);
  const cart=m.components[1];near(cart.bounds.min[2],d.ringStart);near(cart.bounds.max[2],d.gridStart+3);
  near(m.parameters.lensDistance,5);near(m.dimensions.supportZ,0);
  for(const axial of design==='captured'?[-p.cartridgeAxialPlay/2,0,p.cartridgeAxialPlay/2]:[0,p.cartridgeAxialPlay])for(const angle of [0,19,77]){
   const travel=radialTravel(d,angle);
   noIntersection(m.components[0],cart,[travel,0,axial],angle);
   if(design==='plug')noIntersection(m.components[2],cart,[travel,0,axial],angle);
  }
  assert.ok(m.coupons[1].volume<cart.volume); // Same fit frame, no honeycomb.
  assert.deepEqual(m.coupons[1].bounds,cart.bounds);
 });
 test(`v4 ${design}: axial play never moves the measured bearing/lens datum`,()=>{
  const a=validateConfig(cfg(design,{lensRecess:7})),b=validateConfig(cfg(design,{lensRecess:7,cartridgeAxialPlay:0.8}));
  near(a.supportZ,0);near(b.supportZ,0);near(a.p.lensDistance,b.p.lensDistance);near(a.minZ,b.minZ);
 });
}
test('v4 captured: front face measured separately from mounting diameter, and bearing failure is explicit',()=>{
 const d=validateConfig(cfg('captured',{visorRimOuter:38}));near(d.p.visorRimOuter,38);assert.ok(d.pocketRadius<19);
 const m=generateAssembly(wasm,d.p);near(m.reference.outerRadius,19);near(m.reference.z,0);
 for(const extra of [{visorRimOuter:32},{visorRimOpening:40},{visorRimOuter:42},{visorRimOpening:38,visorRimOuter:38.2}])assert.throws(()=>validateConfig(cfg('captured',extra)),e=>['error.frontSurface','error.bearingSpace','error.cartridgeBearingWidth'].includes(e.code));
});
test('v4 integral auto sizing preserves minimum wall, root, collar and measured clamp width',()=>{
 for(const design of ['insert','outer','sleeve','slotted'])for(const shape of ['cylinder','cone']){
  const p=cfg(design,{shape,...(shape==='cone'?{mountLength:14,diameterEnd:39}:{})}),d=validateConfig(p),m=generateAssembly(wasm,p);
  assert.ok(d.p.chamfer<=.4);assert.ok(d.p.chamfer<=p.skirt-.25);assert.ok(m.stats.volume>0);
  if(design==='slotted'){
   assert.ok(d.p.slotLength<=p.mountLength-p.bridge);near(d.p.slotLength,12);
   near(d.p.clampPosition-d.p.chamfer,d.p.slotLength-p.slotWidth/2-d.p.clampPosition-p.clampWidth);
  }
 }
 const d=validateConfig(cfg('outer',{stop:'shoulder',stopPosition:3}));assert.ok(d.p.stopOpening>0);assert.ok(d.opticalFree<=d.p.stopOpening);
 assert.ok(generateAssembly(wasm,d.p).stats.volume>0);
});
test('v4 malformed choices, impossible aperture, slot root and explicit interference are rejected',()=>{
 for(const design of Object.keys(DESIGNS))assert.throws(()=>validateConfig(cfg(design,{openingMode:'custom',opticalDiameter:0})),e=>e.fields.includes('opticalDiameter'));
 assert.throws(()=>validateConfig(cfg('captured',{calculation:'housing',openingMode:'custom',opticalDiameter:35})),e=>e.code==='error.resolvedOpening');
 assert.throws(()=>validateConfig(cfg('captured',{shape:'cone'})),e=>e.code==='error.cartridgeMode');
 assert.equal(validateConfig(cfg('plug',{gridStandOff:.2})).p.gridStandOff,.2);
 assert.throws(()=>validateConfig(cfg('slotted',{mountLength:3,bridge:2,slotWidth:2}))); // no usable rounded slot
 assert.throws(()=>validateConfig(cfg('sleeve',{innerFit:-.2})),e=>e.code==='error.interferenceRequired');
 assert.throws(()=>validateConfig(cfg('outer',{chamferMode:'unknown'})),e=>e.code==='error.choice');
 assert.throws(()=>migrateConfig({schemaVersion:4,design:'unknown'}));
 assert.throws(()=>migrateConfig({schemaVersion:4,design:'outer',optic:'bad'}),e=>e.code==='error.invalidConfig');
});
test('v1/v2/v3 editor migration preserves existing solids, dimensions and exported coordinates',()=>{
 const inputs=[{schemaVersion:1,diameter:40,height:8,hexSize:3,wall:.6,rim:1.2,clearance:.2,rotation:0,segments:192}];
 for(const version of ['v2','v3'])for(const file of fs.readdirSync(`examples/${version}`))if(file.endsWith('.json'))inputs.push(JSON.parse(fs.readFileSync(`examples/${version}/${file}`)));
 for(const design of ['captured','plug'])inputs.push({...generateAssembly(wasm,cfg(design)).parameters,schemaVersion:3,construction:DESIGNS[design].construction,opticalDiameter:0});
 for(const input of inputs){
  const a=generateAssembly(wasm,input),migration=toEditorConfig(input),b=generateAssembly(wasm,migration.config);
  assert.equal(migration.config.calculation,'legacy');assert.equal(migration.config.chamferMode,'custom');
  near(a.stats.volume,b.stats.volume);near(a.stats.totalLength,b.stats.totalLength);near(a.stats.minZ,b.stats.minZ);
  for(const kind of ['components','coupons'])for(let i=0;i<a[kind].length;i++){
   assert.deepEqual(a[kind][i].bounds,b[kind][i].bounds);
   assert.deepEqual(encodeSTL(a[kind][i].positions,a[kind][i].indices),encodeSTL(b[kind][i].positions,b[kind][i].indices));
  }
 }
});
test('the matrix precedes measurements and grid dimensions; exact fit/print settings remain available',()=>{
 for(const design of Object.keys(DESIGNS)){
  const p=cfg(design),basic=GROUPS.filter(([, , advanced])=>!advanced).flatMap(([,fields])=>fields).filter(f=>f.show(p));
  assert.deepEqual(basic.slice(0,4).map(f=>f.key),['position','shape','construction','retention']);
  assert.ok(!basic.some(f=>f.key==='design'));
  assert.ok(basic.filter(f=>!GROUPS[0][1].includes(f)).length<=8);
 }
 const advanced=GROUPS.filter(([, , advanced])=>advanced).flatMap(([,fields])=>fields.map(f=>f.key));
 for(const key of ['clearance','chamfer','stopOpening','cartridgeClearance','gridStandOff','slotLength','clampPosition','retainerInterference','segments','perimeterPolicy'])assert.ok(advanced.includes(key));
});
test('switching back to automatic or cylindrical sizing ignores inactive incomplete custom values',()=>{
 for(const design of Object.keys(DESIGNS)){
  const p=cfg(design,{opticalDiameter:NaN,diameterEnd:NaN,residualWidth:NaN});
  assert.ok(generateAssembly(wasm,p).stats.volume>0);
  assert.throws(()=>validateConfig({...p,openingMode:'custom'}),e=>e.fields.includes('opticalDiameter'));
 }
});
test('lens distances use the selected physical datum, without imposing a limit on transformed coordinates',()=>{
 const p=cfg('outer',{stop:'shoulder',stopPosition:3,lensRecess:200}),d=validateConfig(p);
 near(d.p.lensDistance,203);assert.equal(d.p.lensKnown,true);
 assert.ok(generateAssembly(wasm,p).stats.volume>0);
 assert.throws(()=>validateConfig({...p,lensRecess:0}),e=>e.code==='error.lensContact');
 const old={...toEditorConfig({schemaVersion:2,mode:'outer',stop:'shoulder',stopPosition:3,stopOpening:32,opticalDiameter:30,lensKnown:true,lensDistance:.2}).config};
 assert.ok(old.lensRecess<0);near(validateConfig(old).p.lensDistance,.2);
});

test('captured starts with a valid example; clearing C still requires a measurement',()=>{
 const p=defaultsForDesign('captured');
 assert.equal(p.visorRimOpening,33);assert.equal(p.visorRimOuter,null);assert.equal(p.frontFace,'flush');
 const initial=validateConfig(p);near(initial.p.visorRimOuter,p.diameter);
 for(const missing of [null,NaN])assert.throws(()=>validateConfig({...p,visorRimOpening:missing}),e=>e.code==='error.requiredMeasurement'&&e.params.field==='visorRimOpening');
 const d=validateConfig({...p,diameter:45,visorRimOpening:33.1});
 near(d.fitEntrance,45.2);near(d.p.visorRimOuter,45);
 assert.throws(()=>validateConfig({...p,frontFace:'measured',visorRimOpening:33.1}),e=>e.code==='error.requiredMeasurement'&&e.params.field==='visorRimOuter');
});
test('captured housing solver sizes the cartridge from its pocket and permits an inward frame',()=>{
 const a=cfg('captured',{calculation:'housing',gridStandOff:0,visorRimOpening:33.1}),b={...a,visorRimOpening:37.5},c={...a,cartridgeRim:3.5};
 const da=validateConfig(a),db=validateConfig(b),dc=validateConfig(c);
 near(da.cartridgeRadius,db.cartridgeRadius);near(da.cartridgeRadius,dc.cartridgeRadius);
 assert.ok(dc.openingRadius<da.openingRadius);
 assert.throws(()=>validateConfig({...b,calculation:'resolved'}),e=>e.code==='error.bearingSpace');
 for(const p of [a,b,c]){
  const m=generateAssembly(wasm,p);for(const piece of [...m.components,...m.coupons])assert.ok(validateMesh(piece.positions,piece.indices)>0);
  noIntersection(m.components[0],m.components[1]);
 }
});
test('captured support limit reports chosen bearing width and actual clearance instead of a fixed diameter difference',()=>{
 const p=cfg('captured',{visorRimOpening:38});
 assert.throws(()=>validateConfig(p),e=>e.code==='error.cartridgeBearingWidth'&&e.params.required===.4&&e.params.available<.4);
 const d=validateConfig({...p,cartridgeOverlap:.3});assert.ok(d.cartridgeRadius>0);
 assert.ok(generateAssembly(wasm,d.p).stats.volume>0);
});
test('earlier v4 automatic calculations retain their interpretation while new files identify the pocket-based solver',()=>{
 const raw=JSON.parse(fs.readFileSync('tests/fixtures/v4/captured_resolved.json'));
 assert.equal(raw.calculation,'resolved');
 const m=generateAssembly(wasm,raw),json=serializeConfig(m.parameters);
 assert.equal(m.parameters.frontFace,'measured');assert.equal(json.calculation,'resolved');
 const current=generateAssembly(wasm,cfg('captured'));
 assert.equal(current.parameters.calculation,'extendedRing');assert.equal(serializeConfig(current.parameters).optic.frontFace,'flush');
 assert.ok(current.dimensions.cartridgeDiameter>m.dimensions.cartridgeDiameter);
});

for(const design of ['captured','plug'])test(`extended ring ${design}: actual radial wall and axial recess in both final meshes`,()=>{
 for(const [segments,wall,extension] of [[96,.8,.4],[192,1.2,.6],[384,2.4,3]]){
  const p=cfg(design,{segments,cartridgeRim:wall,gridStandOff:extension});
  const m=generateAssembly(wasm,p), d=validateConfig(p);
  const rear=design==='plug'?p.cartridgeSeat:p.cartridgeAxialPlay/2, front=rear+extension+p.height;
  for(const piece of [m.components[1],m.coupons[1]]){
   const radii=[], gridZ=[];
   for(let i=0;i<piece.positions.length;i+=3){
    const [x,y,z]=piece.positions.subarray(i,i+3),r=Math.hypot(x,y);
    if(Math.abs(z-rear)<1e-5)radii.push(r);
    if(r<d.openingRadius-.1)gridZ.push(z);
   }
   assert.ok(radii.length>=segments*2);
   near((Math.max(...radii)-Math.min(...radii))*Math.cos(Math.PI/segments),wall);
   near(piece.bounds.min[2],rear);near(piece.bounds.max[2],front);
   if(piece===m.components[1]){
    near(Math.min(...gridZ)-rear,extension);near(Math.max(...gridZ),front);
   }else assert.equal(gridZ.length,0);
  }
  if(design==='plug'){
   near(d.retainerZ-front,p.cartridgeAxialPlay);
   near(m.stats.totalLength,p.mountLength+front+p.cartridgeAxialPlay+p.retainerLength+p.retainerThickness);
  }else{
   near(d.lipZ-front,rear);near(m.stats.totalLength,p.mountLength+extension+p.height+p.cartridgeAxialPlay+p.frameDepth);
  }
  assert.ok(d.supportRadius*d.cos>=d.openingRadius+d.drift-1e-8);
  assert.ok(d.cartridgeRadius*d.cos-d.drift-d.supportRadius>=p.cartridgeOverlap);
 }
});

test('plug: measure seat, chamfered tip, head stop and axial play in finished parts and coupons', () => {
 const radiiAt = (piece, plane) => {
  const radii = [], xyz = piece.positions;
  for (let i=0; i<xyz.length; i+=3) {
   if (Math.abs(xyz[i+2]-plane)<1e-5) radii.push(Math.hypot(xyz[i],xyz[i+1]));
  }
  assert.ok(radii.length);
  return [Math.min(...radii), Math.max(...radii)];
 };
 for (const extension of [0,.05,.6]) {
  const p=cfg('plug',{gridStandOff:extension,visorRimOpening:null,visorRimOuter:null,lensRecess:0});
  const m=generateAssembly(wasm,p),d=m.dimensions,c=Math.cos(Math.PI/p.segments);
  near(d.gridDiameter,37.589613);near(d.opticalFree,d.gridDiameter);
  near(d.gridStart,p.cartridgeSeat+extension);
  for(const [body,cart,plug] of [m.components,m.coupons]){
   const [seat,pocket]=radiiAt(body,p.cartridgeSeat);
   const [bore,tip]=radiiAt(plug,plug.bounds.min[2]);
   const [,shank]=radiiAt(plug,plug.bounds.min[2]+p.retainerChamfer);
   const [,outer]=radiiAt(cart,p.cartridgeSeat);
   near(bore,seat);near(shank-tip,p.retainerChamfer);
   near((shank-pocket)*2*c,p.retainerInterference);
   near(outer*c-(pocket-outer*c)-seat,d.seatBearing);
   near(Math.min(d.seatBearing,(tip-bore)*c),d.tipBearing);
   near(d.seatBearing,.986733);near(d.tipBearing,.947349);
   near(plug.bounds.min[2]-cart.bounds.max[2],p.cartridgeAxialPlay);
   near(plug.bounds.max[2]-body.bounds.max[2],p.retainerThickness);
   near(radiiAt(plug,body.bounds.max[2])[1],body.bounds.max[0]);
  }
  const [inside,outside]=radiiAt(m.coupons[1],p.cartridgeSeat);
  near((outside-inside)*c,p.cartridgeRim);
 }
});

test('plug: neither bearing may be narrower than requested, even with a valid press fit', () => {
 const p=cfg('plug',{retainerChamfer:1.04});
 assert.throws(()=>generateAssembly(wasm,p),e=>e.code==='error.tipBearing' && e.fields[0]==='retainerChamfer'
  && e.params.available===.207448 && e.params.required===.4);
 const m=generateAssembly(wasm,{...p,cartridgeOverlap:.2});
 near(m.dimensions.tipBearing,.207448);near(m.dimensions.gridDiameter,37.589613);
 const limit=validateConfig(cfg('plug')).tipBearing;
 near(validateConfig(cfg('plug',{cartridgeOverlap:limit})).tipBearing,limit);
 assert.throws(()=>validateConfig(cfg('plug',{cartridgeOverlap:limit+.00001})),e=>e.code==='error.tipBearing');
 for(const sizing of [{cartridgeRim:.45},{openingMode:'custom',opticalDiameter:39}])
  assert.throws(()=>validateConfig(cfg('plug',sizing)),e=>e.code==='error.seatBearing'
   && e.fields[0]===(sizing.openingMode?'opticalDiameter':'cartridgeRim'));
 assert.throws(()=>validateConfig(cfg('plug',{cartSizing:'fixed',cartDiameter:42,cartridgeBodyWall:.4,cartridgeRim:.8})),
  e=>e.code==='error.seatOpening');
});

test('plug: previous JSON retains its bore and origin, new dimensions do not depend on the optic face',()=>{
 const saved=JSON.parse(fs.readFileSync('tests/fixtures/v4/plug_resolved.json'));
 const previous=generateAssembly(wasm,toEditorConfig(saved).config);
 near(previous.dimensions.gridDiameter,37.584581);near(previous.stats.totalLength,24);
 delete saved.calculation;delete saved.grid.gridStandOff;
 const early=validateConfig(saved);
 near(early.gridStart,1);assert.equal(early.p.calculation,'resolved');
 const shared={cartSizing:'fixed',cartDiameter:36,openingMode:'custom',opticalDiameter:32};
 const plug=validateConfig(cfg('plug',{...shared,visorRimOpening:10}));
 const captured=validateConfig(cfg('captured',shared));
 near(plug.opticalFree,32);near(plug.frameActual,captured.frameActual);
 near(plug.supportRadius,captured.supportRadius);
});

test('C affects support and the optical path, never the printed ring or the honeycomb',()=>{
 const a=generateAssembly(wasm,cfg('captured')),b=generateAssembly(wasm,cfg('captured',{visorRimOpening:37.5}));
 near(a.dimensions.frameActual,1.2);near(a.dimensions.opticalFree,33);
 assert.ok(a.dimensions.gridDiameter>36.5);near(b.dimensions.opticalFree,a.dimensions.gridDiameter);
 for(const key of ['components','coupons'])for(const [i,piece] of a[key].entries()){
  assert.deepEqual(encodeSTL(piece.positions,piece.indices),encodeSTL(b[key][i].positions,b[key][i].indices));
 }
 const specified=cfg('captured',{openingMode:'custom',opticalDiameter:35,cartridgeRim:NaN});
 const m=generateAssembly(wasm,specified),saved=serializeConfig(m.parameters);
 near(m.dimensions.gridDiameter,35);near(m.dimensions.opticalFree,33);
 assert.ok(saved.grid.cartridgeRim>1.9);near(saved.grid.cartridgeRim,m.dimensions.frameActual);
 assert.deepEqual(generateAssembly(wasm,saved).stats,m.stats);
});

for(const design of ['captured','plug'])test(`${design}: switching between wall and grid sizing preserves the resolved cartridge`,()=>{
 for(const diameter of [40,150]){
  const initial=validateConfig(cfg(design,{diameter,hexSize:5}));
  const byGrid=validateConfig({...initial.p,openingMode:'custom'});
  const back=validateConfig({...byGrid.p,openingMode:'auto'});
  for(const d of [byGrid,back]){
   near(d.openingRadius,initial.openingRadius,1e-10);
   near(d.p.cartridgeRim,initial.p.cartridgeRim,1e-10);
  }
 }
});

test('extended ring rejects lost contact, negative extension and missing walls',()=>{
 for(const [extra,code,field] of [
  [{gridStandOff:-.01},'error.nonnegative','gridStandOff'],
  [{cartridgeRim:.6,cartridgeClearance:.4},'error.frontLipBearing','cartridgeRim'],
  [{clearance:1},'error.bodyStopPlay','clearance'],
  [{openingMode:'custom',opticalDiameter:38},'error.frontLipBearing','opticalDiameter'],
  [{openingMode:'custom',opticalDiameter:39},'error.ringSize','opticalDiameter'],
  [{cartSizing:'fixed',cartDiameter:40},'error.bearingSpace','cartDiameter'],
 ])assert.throws(()=>validateConfig(cfg('captured',extra)),e=>e.code===code&&e.fields.includes(field));
});

test('housing JSON keeps its earlier optical cutoff and optional zero extension',()=>{
 const saved=JSON.parse(fs.readFileSync('tests/fixtures/v4/captured_housing.json'));
 const m=generateAssembly(wasm,toEditorConfig(saved).config);
 assert.equal(m.parameters.calculation,'housing');assert.equal(m.stats.cells,73);near(m.stats.totalLength,20.2);
 delete saved.grid.gridStandOff;
 const old=generateAssembly(wasm,saved);
 near(old.dimensions.gridStart,.1);near(old.stats.totalLength,18.2);
 assert.ok(old.dimensions.frameActual>2.5);
});
