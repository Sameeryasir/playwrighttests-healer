const {test}=require('node:test');const assert=require('node:assert/strict');
const {suggest,diagnose,analyze,formatDiagnosis,rank,REASON_LABELS}=require('../dist/matcher');
const old={role:'button',name:'Login',tag:'button',testId:'auth-submit',type:'submit',context:'login-form'};

test('renamed button with stable id',()=>assert.equal(suggest(old,[{...old,name:'Sign In'}]).locator,'page.getByTestId("auth-submit")'));
test('ambiguous candidates rejected',()=>assert.equal(suggest(old,[{...old,name:'A'},{...old,name:'B'}]),undefined));
test('weak match rejected',()=>assert.equal(suggest(old,[{role:'button',name:'Delete'}]),undefined));
test('different roles rejected',()=>assert.equal(suggest(old,[{...old,role:'link'}]),undefined));

test('diagnose renamed label Login to Sign In',()=>{
  const d=diagnose(old,{...old,name:'Sign In'});
  assert.equal(d.reason,'label-renamed');
  assert.equal(d.reasonLabel,'Label renamed');
  assert.match(d.summary,/Login/);
  assert.match(d.summary,/Sign In/);
  assert.match(d.summary,/auth-submit/);
  const nameChange=d.changes.find(c=>c.field==='name');
  assert.equal(nameChange.status,'changed');
  assert.equal(nameChange.expected,'Login');
  assert.equal(nameChange.actual,'Sign In');
  assert.ok(d.details.some(line=>line.includes('name:')&&line.includes('Login')&&line.includes('Sign In')));
});

test('diagnose missing element',()=>{
  const d=diagnose(old,undefined);
  assert.equal(d.reason,'element-missing');
  assert.match(d.summary,/no similar element/i);
});

test('score explanation includes matched signals',()=>{
  const [best]=rank(old,[{...old,name:'Sign In'}]);
  assert.ok(best.score>=60);
  assert.equal(best.confidence,'High');
  assert.match(best.scoreExplanation,/matched testId \(\+50\)/);
  assert.match(best.scoreExplanation,/same role \(\+20\)/);
  assert.ok(best.scoreParts.some(p=>p.label==='matched testId'&&p.matched));
});

test('analyze packages recommendation with diagnosis and alternatives',()=>{
  const result=analyze(old,[{...old,name:'Sign In'},{role:'button',name:'Cancel',tag:'button'}]);
  assert.equal(result.recommendation.locator,'page.getByTestId("auth-submit")');
  assert.equal(result.diagnosis.reason,'label-renamed');
  assert.ok(result.alternatives.length>=1);
  const text=formatDiagnosis(result.diagnosis,result.recommendation,result.alternatives,{
    step:'login-submit',url:'https://example.test/login',title:'Login'
  });
  assert.match(text,/Failed step: login-submit/);
  assert.match(text,/Page URL: https:\/\/example\.test\/login/);
  assert.match(text,/Failure reason: Label renamed/);
  assert.match(text,/Expected: button named "Login"/);
  assert.match(text,/Found: button named "Sign In"/);
  assert.match(text,/Confidence: High/);
  assert.match(text,/Suggested locator: page\.getByTestId\("auth-submit"\)/);
  assert.match(text,/Replace with: page\.getByTestId\("auth-submit"\)/);
  assert.match(text,/Score explanation:/);
  assert.match(text,/Top alternatives:/);
});

test('analyze marks element-removed when no candidates',()=>{
  const result=analyze(old,[]);
  assert.equal(result.recommendation,undefined);
  assert.equal(result.diagnosis.reason,'element-removed');
  assert.equal(result.diagnosis.reasonLabel,REASON_LABELS['element-removed']);
});

test('analyze marks wrong-role when only other roles exist',()=>{
  const result=analyze(old,[{role:'link',name:'Login',tag:'a'}]);
  assert.equal(result.recommendation,undefined);
  assert.equal(result.diagnosis.reason,'wrong-role');
});

test('analyze marks duplicate-matches when scores are close',()=>{
  const result=analyze(old,[
    {role:'button',name:'A',tag:'button',type:'submit',context:'login-form'},
    {role:'button',name:'B',tag:'button',type:'submit',context:'login-form'},
  ]);
  assert.equal(result.recommendation,undefined);
  assert.equal(result.diagnosis.reason,'duplicate-matches');
  assert.ok(result.alternatives.length===2);
});
