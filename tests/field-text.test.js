import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'manifold-3d';
import { FIELDS } from '../src/controls.js';
import { matrixDefaults } from '../src/matrix.js';
import { defaultsForDesign, DESIGNS } from '../src/io/historical.js';
import { validateConfig, toEditorConfig } from '../src/io/config.js';
import { fieldPresentation, fieldUnit, measurementGuideData, fieldErrorMessage } from '../src/field-text.js';
import { dictionaries } from '../src/i18n.js';
import { generateAssembly } from '../src/assembly.js';
import { localizeModel, summaryLines } from '../src/model-text.js';
const wasm=await Module(); wasm.setup();
const field=key=>FIELDS.find(f=>f.key===key);

test('plug uses the effective ring controls and reports both bearing widths in ES and EN',()=>{
 const p=defaultsForDesign('plug'), model=generateAssembly(wasm,p);
 for(const lang of ['es','en']){
  for(const [key,hint] of Object.entries({cartridgeRim:'effectiveRing',gridStandOff:'plugExtension',cartridgeOverlap:'plugBearing'}))
   assert.equal(fieldPresentation(field(key),p,lang).hintKey,'hint.'+hint);
  const lines=summaryLines(localizeModel(model,lang),lang);
  assert.ok(lines.some(line=>/0[,.]987/.test(line)&&/0[,.]947/.test(line)));
  assert.ok(!lines.some(line=>line.includes(' C ')));
 }
});

test('every numeric field identifies its unit, including angles and counts, in ES and EN',()=>{
 const p=defaultsForDesign('captured');
 for(const f of FIELDS)for(const lang of ['es','en']){
  const numeric=!f.checkbox&&!f.options, unit=fieldUnit(f.key),text=fieldPresentation(f,p,lang);
  if(numeric||f.key==='segments'){
   const expected=['rotation','threadAngle'].includes(f.key)?'degrees':f.key==='threadStarts'?'starts':f.key==='slotCount'?'slots':f.key==='ribCount'?'ribs':f.key==='segments'?'segments':f.key==='oRingSqueeze'?'percent':'mm';
   assert.equal(unit,expected,f.key);
   assert.ok(text.label.endsWith(`(${dictionaries[lang]['unit.'+expected]})`),text.label);
  }else assert.equal(unit,null,f.key);
 }
 assert.equal((fieldPresentation(field('rotation'),p,'es').label.match(/°/g)||[]).length,1);
});

test('all applicable field names and descriptions resolve in both languages for every model and option',()=>{
 const covered=new Set();
 for(const design of Object.keys(DESIGNS))for(const lang of ['es','en'])for(const shape of DESIGNS[design].construction==='integral'?['cylinder','cone']:['cylinder'])for(const custom of [false,true]){
  const p={...defaultsForDesign(design),shape,openingMode:custom?'custom':'auto',cartSizing:custom?'fixed':'auto',chamferMode:custom?'custom':'auto',shoulderSizing:custom?'custom':'auto',slotSizing:custom?'custom':'auto',clampSizing:custom?'custom':'auto',sleeveLip:custom,perimeterPolicy:custom?'close':'clip',...(custom&&design==='insert'?{mountLength:14,stop:'flange'}:{}),...(custom&&['outer','slotted','sleeve'].includes(design)?{stop:'shoulder'}:{}),...(custom&&design==='sleeve'?{innerFit:-.1,interference:true}:{}),...(custom&&design==='captured'?{frontFace:'measured'}:{})};
  if(custom && ['outer','insert','slotted'].includes(p.mode))p.oRingCount='two';
  if(custom && design==='sleeve')p.ribCount=2;
  for(const f of FIELDS.filter(f=>f.show(p))){
   const text=fieldPresentation(f,p,lang);assert.ok(text.label.trim());
   covered.add(f.key);
   if(f.key!=='design')assert.ok(text.hint.trim(),`${design}/${lang}/${f.key}`);
   assert.ok(!text.label.includes('undefined'));assert.ok(!text.hint.includes('Z=−juego'));
  }
  const guide=measurementGuideData(p,lang);
  for(const m of guide.measurements){
   const input=fieldPresentation(field(m.field),p,lang);
   assert.equal(m.label,input.label);assert.ok(input.label.startsWith(m.symbol+' · '));
  }
 }
 for(const position of ['internal','external'])for(const lang of ['es','en']){
  const p=matrixDefaults({position,retention:'threaded',construction:'visor'});
  for(const f of FIELDS.filter(f=>f.show(p))){
   const text=fieldPresentation(f,p,lang);
   assert.ok(text.label.trim() && text.hint.trim());
   covered.add(f.key);
  }
  assert.equal(measurementGuideData(p,lang).measurements[0].labelKey,position==='internal'?'field.threadMinor':'field.threadMajor');
 }
 assert.deepEqual([...covered].sort(),FIELDS.map(f=>f.key).sort());
});
test('A is always the optic mounting measure; B/C describe its front face, not the printed body',()=>{
 for(const lang of ['es','en']){
  const p=defaultsForDesign('captured'),guide=measurementGuideData(p,lang);
  assert.deepEqual(guide.measurements.map(m=>[m.symbol,m.field]),[['A','diameter'],['L','mountLength'],['C','visorRimOpening']]);
  assert.deepEqual(measurementGuideData({...p,frontFace:'measured'},lang).measurements.map(m=>[m.symbol,m.field]),[['A','diameter'],['L','mountLength'],['B','visorRimOuter'],['C','visorRimOpening']]);
  const text=fieldPresentation(field('diameter'),p,lang);assert.equal(text.labelKey,'controls.diameterOuter');
  const error=fieldErrorMessage({code:'error.positive',params:{field:'diameter'}},p,FIELDS,lang);
  assert.ok(error.includes(text.label));assert.ok(!error.includes('D ·'));
 }
});
test('taper schematic and labels identify the same two measured ends and axial length',()=>{
 for(const design of ['insert','outer','sleeve','slotted'])for(const lang of ['es','en']){
  const p={...defaultsForDesign(design),shape:'cone',mountLength:14,diameterEnd:39},guide=measurementGuideData(p,lang);
  assert.deepEqual(guide.measurements.map(m=>[m.symbol,m.field]),[['A1','diameter'],['A2','diameterEnd'],['L','mountLength']]);
  assert.ok(guide.orientation.includes('A1')&&guide.orientation.includes('A2'));
  const d=validateConfig(p);assert.ok(d.p.shape==='cone');
  assert.ok(fieldPresentation(field('clearance'),p,lang).hint.includes('A1'));
 }
});
test('lens reference labels and summary match the actual transformed axial positions',()=>{
 for(const design of ['insert','outer','sleeve','slotted','captured','plug']){
  const p={...defaultsForDesign(design),lensRecess:5,...(['captured','plug'].includes(design)?{gridStandOff:2}:{}),...(design==='captured'?{visorRimOpening:33}:{})};
  const m=generateAssembly(wasm,p),d=validateConfig(p),text=fieldPresentation(field('lensRecess'),p,'es');
  assert.equal(text.hintKey,design==='plug'?'hint.lensSeatReference':design==='captured'?'hint.lensFrontReference':'hint.lensNominal');
  assert.equal(m.parameters.lensDistance,5);
  const lines=summaryLines(localizeModel(m,'es'),'es');
  assert.ok(lines.includes(dictionaries.es[design==='plug'?'summary.originPlug':design==='captured'?'summary.originCaptured':'summary.originGrid']));
  if(design==='captured'||design==='plug'){
   const minGap=d.gridStart+m.parameters.lensDistance-(design==='captured'?p.cartridgeAxialPlay/2:0);
   assert.ok(lines.some(line=>line.includes('panal–lente')&&line.includes(String(minGap))));
  }
 }
 const p={...defaultsForDesign('outer'),stop:'shoulder',stopPosition:3,lensRecess:5};
 assert.equal(validateConfig(p).p.lensDistance,8);assert.equal(fieldPresentation(field('lensRecess'),p,'en').hintKey,'hint.lensStopReference');
 const old=toEditorConfig(JSON.parse(fs.readFileSync('examples/v3/cartridge_visor.json'))).config;
 assert.ok(fieldPresentation(field('lensRecess'),old,'es').hint.includes('negativo'));
 assert.ok(summaryLines(localizeModel(generateAssembly(wasm,old),'es'),'es').some(line=>line.startsWith('Origen axial conservado')));
});
test('an insert without a mounting skirt describes its actual ring fit test and omits skirt dimensions',()=>{
 const m=generateAssembly(wasm,defaultsForDesign('insert')),es=localizeModel(m,'es'),en=localizeModel(m,'en');
 assert.match(es.couponDescription,/Aro abierto de 5 mm/);assert.match(en.couponDescription,/Open ring 5 mm/);
 assert.equal(m.coupons[0].bounds.max[2]-m.coupons[0].bounds.min[2],5);
 assert.ok(summaryLines(es,'es').every(line=>!line.includes('Ø exterior de falda')));
});
test('slotted O-ring hints identify the clamp panel, active bridge control and rear reference in both languages',()=>{
 const p={...defaultsForDesign('slotted'),shape:'cone',oRingCount:'two'};
 for(const lang of ['es','en']){
  const text=(key,values)=>fieldPresentation(field(key),values,lang);
  const hint=text('oRingCount',p);
  assert.ok(hint.hint.includes(dictionaries[lang]['group.slots']));
  assert.equal(hint.hint,fieldErrorMessage({code:'error.slotRingShoulder'},p,FIELDS,lang));
  assert.equal(text('bridge',p).labelKey,'field.autoBridge');
  assert.equal(text('bridge',{...p,slotSizing:'custom'}).labelKey,'field.bridge');
  const withStop={...p,stop:'shoulder'};
  assert.equal(text('oRingPosition',withStop).hintKey,'hint.slottedRingPosition');
  assert.equal(text('oRingSecondPosition',withStop).hintKey,'hint.slottedSecondPosition');
 }
});

test('calculated error values are identified as calculated, without relabelling them as measured dimensions',()=>{
 const p=defaultsForDesign('slotted'),issue={code:'error.positive',params:{field:'slotLength'}};
 assert.match(fieldErrorMessage(issue,p,FIELDS,'es'),/calculado/);
 assert.match(fieldErrorMessage(issue,{...p,slotSizing:'custom'},FIELDS,'en'),/^Total slot length/);
 const captured=defaultsForDesign('captured');
 assert.ok(fieldErrorMessage({code:'error.bearingSpace'},captured,FIELDS,'en').includes('A/C'));
 assert.ok(fieldErrorMessage({code:'error.bearingSpace'},{...captured,frontFace:'measured'},FIELDS,'en').includes('B/C'));
 assert.ok(!fieldErrorMessage({code:'error.bearingSpace'},defaultsForDesign('plug'),FIELDS,'en').includes('B/C'));
});
test('a tapered mount with a stop distinguishes nominal endpoints from the measured bearing plane',()=>{
 for(const design of ['insert','outer','sleeve','slotted']){
  const p={...defaultsForDesign(design),shape:'cone',diameter:40,diameterEnd:38,mountLength:14,stop:design==='insert'?'flange':'shoulder',stopPosition:3,sleeveFrontGap:4,bridge:4};
  const d=validateConfig(p),guide=measurementGuideData(p,'es');
  assert.deepEqual(guide.measurements.map(m=>m.symbol),['A1','A2','L','P']);
  assert.equal(fieldPresentation(field('diameter'),p,'es').hintKey,'hint.coneStopEntrance');
  assert.ok(guide.caption.includes('prolongación nominal'));
  const u=design==='insert'?3/14:1-3/14,opticAtStop=40-2*u;
  const effective=design==='insert'?d.fitAt(-3)+p.clearance:design==='sleeve'?d.fitAt(-3)-p.innerFit-2*p.sleeveThickness-p.outerFit:d.fitAt(-3)-p.clearance;
  assert.ok(Math.abs(opticAtStop-effective)<1e-8);
  const lines=summaryLines(localizeModel(generateAssembly(wasm,p),'es'),'es');
  assert.ok(lines.some(line=>line.includes('perfil del visor en el plano del tope P')));
 }
});
