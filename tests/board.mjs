import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const host = path.resolve(process.env.CERUNE_ROOT || '../Cerune', 'tools/gui/host.mjs');
const saved = process.env.BOARD_SAVED === '1';
const { frames } = await import(new URL('./protocol.mjs',pathToFileURL(host)));
const names = ['Asteria', 'OrbitKit', 'Lumina', 'Atlas', 'Celesta'];
const windows = process.platform === 'win32';

function setup(base, targets) {
  const gitPath = windows ? execFileSync('where.exe', ['$PATH:git.exe'], {windowsHide:true,encoding:'utf8'}).split(/\r?\n/)[0]
    : process.env.PATH.split(':').map(p => path.resolve(p, 'git')).find(p => fs.existsSync(p));
  const env = { HOME:base, XDG_CONFIG_HOME:base,
    GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:path.join(base,'empty'), GIT_CEILING_DIRECTORIES:base };
  if (windows) env.SystemRoot = process.env.SystemRoot;
  const config = JSON.parse(fs.readFileSync(path.join(root,'git.windows.example.json')));
  if (!windows) {
    config.platform = 'linux';
    config.linux_supervisor = process.env.CERUNE_TEST_PROCESS_SUPERVISOR;
    assert.ok(config.linux_supervisor);
  }
  config.targets = targets.map(name => {
    const i = names.indexOf(name);
    const directory = path.join(base,name);
    fs.mkdirSync(directory);
    function git(...args) {
      return execFileSync(gitPath,args,{cwd:directory,windowsHide:true,env,encoding:'utf8',timeout:15000});
    }
    function write(p, text) {
      const file = path.join(directory,p);
      fs.mkdirSync(path.dirname(file),{recursive:true});
      fs.writeFileSync(file,text);
    }
    git('init','-q','--template=','-b',['feature/sky-map','main','design/layers','docs/guide','main'][i]);
    const files = [
      ['src/scene.ceru','src/geometry.ceru','docs/星図の読み方.md','tests/map.ceru'],
      ['src/lib.rs'], ['app.ts','theme.css'], ['README.md'], ['server.py']
    ][i];
    for (const file of files) write(file,'base\n');
    git('add','.');
    git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','Fixture');
    if (i===0) {
      git('branch','release/preview');
      git('branch','--set-upstream-to=release/preview');
      write(files[0],'scene.draw(stars);\n');
      write(files[1],'geometry\n');
      git('add','src');
      write(files[0],'scene.draw(stars, moon);\n');
      write(files[2],'updated\n');
      write('src/palette.ceru','new\n');
      write('tests/星図の表示.ceru','new\n');
    }
    if (i===1) {
      // A clean worktree can have commits on both sides. All refs are local.
      const commit=message=>git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
        'commit','--allow-empty','-qm',message);
      git('switch','-q','-c','team/ベータ');
      commit('first on team');
      commit('second on team');
      git('switch','-q','main');
      commit('local only');
      git('branch','--set-upstream-to=team/ベータ');
    }
    if (i===2) {
      write('theme.css','updated\n');
      git('add','theme.css');
      write('app.ts','updated\n');
    }
    if (i===3) {
      write('long-'+ 'a'.repeat(72) + '.md','long path');
      write('chapter [1].txt','base\n');
      write('chapter 1.txt','base\n');
      git('add','--','chapter 1.txt');
      git('--literal-pathspecs','add','--','chapter [1].txt');
      write('chapter [1].txt','literal 月🌙 月🌙\n'+'line\n'.repeat(42)+'last entry 月🌙\n');
      write('chapter 1.txt','unrelated\n');
    }
    if (i===4) {
      git('branch','previous');
      git('branch','--set-upstream-to=previous');
      git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
        'commit','--allow-empty','-qm','ahead of previous');
      // Three merge stages for the same path, without touching a real worktree.
      const stages=['base','ours','theirs'].map((value,j)=>{
        const hash=execFileSync(gitPath,['hash-object','-w','--stdin'],
          {input:value+'\n',cwd:directory,windowsHide:true,env,encoding:'utf8',timeout:15000}).trim();
        return '100644 '+hash+' '+(j+1)+'\tserver.py\n';
      });
      git('update-index','--force-remove','server.py');
      execFileSync(gitPath,['update-index','--index-info'],
        {input:stages.join(''),cwd:directory,windowsHide:true,env,timeout:15000});
    }
    return {name, executable:gitPath,directory,environment:Object.entries(env)};
  });
  const file = path.join(base,'settings.json');
  fs.writeFileSync(file,JSON.stringify(config));
  return file;
}

function imageRoutes(cerune, directory, targets) {
  // Build both images here and replay them with an isolated manifest and policy.
  fs.writeFileSync(path.join(directory,'Cerune.toml'), [
    'schema = 1', '[project]', 'name = "repolarium"', 'run-permissions = true',
    '[sources]', 'roots = ["src"]', '[targets.board]', 'kind = "application"',
    'entry = "src/board.ceru"', ''
  ].join('\n'));
  const policy = 'schema = 1\n[run.board]\nprocess-targets = '+JSON.stringify(targets)+'\n';
  fs.writeFileSync(path.join(directory,'Cerune.permissions.toml'),policy);
  const digest = createHash('sha256').update(policy).digest('hex');
  return ['ir','vm'].map(kind => {
    const image = 'board.'+kind+'.json';
    execFileSync(cerune,['project','build',kind,'board','--manifest','Cerune.toml',
      '--allow-read','.','--include-sources','-o',path.join(directory,image)],
      {cwd:root,windowsHide:true,timeout:60000});
    return ['saved '+kind,'run-image',kind,image,'--allow-stdin','--manifest','Cerune.toml',
      '--target','board','--permissions-sha256',digest];
  });
}

function sourceRoutes(source) {
  return [
    ['HIR','run',source],['MIR','run-mir',source],
    ['SSA','run-mir',source,'--ssa'],['VM','run-vm',source]
  ];
}

test('only the real (non-UTF-8 path) name can be searched and sent to git diff', {skip:saved}, async t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(),'board-paths-'));
  t.after(() => fs.rmSync(base,{recursive:true,force:true}));
  const name = 'OrbitKit';
  const config = setup(base,[name]);
  const settings = JSON.parse(fs.readFileSync(config));
  const {directory,executable,environment} = settings.targets[0];
  const git = (args,input) => execFileSync(executable,args,{
    cwd:directory,env:Object.fromEntries(environment),input,windowsHide:true,timeout:15000
  });
  const literal = '(non-UTF-8 path)';
  const untracked = windows ? 'new file' : 'new\nfile';
  fs.writeFileSync(path.join(directory,literal),'base\n');
  git(['add','--',literal]);
  fs.writeFileSync(path.join(directory,literal),'literal edit\n');
  fs.writeFileSync(path.join(directory,untracked),'new\n');
  // Insert a tracked byte FF directly into the index, even on Windows.
  const hash = git(['rev-parse',':src/lib.rs']).toString().trim();
  git(['update-index','-z','--index-info'],Buffer.concat([Buffer.from('100644 '+hash+'\t'),Buffer.from([255,0])]));

  const trace = path.join(base,'git-events.jsonl');
  environment.push(['GIT_TRACE2_EVENT',trace]);
  fs.writeFileSync(config,JSON.stringify(settings));
  const input = ['S\n9\n0\n2','A\n3','T\n9000\n'+literal,'A\n2001','A\n2002','A\n2000','Q',''].join('\n');
  const paths = frame => frame.flatMap((c,i) => c[8]==='path' ? [frame[i+1][8]] : []);
  for (const [route,...args] of sourceRoutes('src/board.ceru')) {
    fs.writeFileSync(trace,'');
    const output = execFileSync(process.env.CERUNE || 'cerune',[...args,'--process-config',config,'--',name],{
      cwd:root,input,windowsHide:true,timeout:30000
    });
    const [,,list,match,invalid,fresh,diff] = await Array.fromAsync(frames([output]));
    assert.deepEqual(paths(list),[literal,literal,untracked],route);
    assert.equal(list.filter(c=>c[8]==='UTF-8 以外').length,1,route);
    assert.deepEqual(list.filter(c=>c[0]===14 && c[1]>=2000 && c[1]<2128).map(c=>c[1]),[2000],route);
    assert.deepEqual(paths(match),[literal],route);
    assert.ok(!match.some(c=>c[8]==='UTF-8 以外'),route);
    assert.deepEqual(invalid,match,route);
    assert.deepEqual(fresh,match,route);
    assert.ok(diff.some(c=>c[8]==='+literal edit'),route);
    const commands = fs.readFileSync(trace,'utf8').trim().split(/\r?\n/).map(JSON.parse)
      .filter(e=>e.event==='start' && e.argv.includes('diff')).map(e=>e.argv.slice(-2));
    assert.deepEqual(commands,[['--',literal]],route);
  }
});

test('search limits for 128 changes and 512 diff lines', {skip:saved,timeout:180000}, async t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(),'board-limits-'));
  t.after(() => fs.rmSync(base,{recursive:true,force:true}));
  const name = 'OrbitKit';
  const config = setup(base,[name]);
  const {directory,executable,environment} = JSON.parse(fs.readFileSync(config)).targets[0];
  const file = path.join(directory,'src/lib.rs');
  // Git adds five header lines and one line of unchanged context.
  fs.writeFileSync(file,'base\n'+'line\n'.repeat(505)+'edge512\n');
  for (let i=1; i<=127; ++i) fs.writeFileSync(path.join(directory,'u'+String(i).padStart(3,'0')),'');

  // Refresh synchronously, review the last visible path, hide it, then reload.
  const input = [
    'S\n9\n0\n2','A\n3','T\n9000\nu127','A\n1127','A\n4','A\n3','T\n9000\nu128',
    'A\n31','T\n41\nedge512','T\n41\nedge513','Q',''
  ].join('\n');
  const has = (frame,label) => frame.some(c=>c[8]===label);
  const numbers = frame => frame.filter(c=>c[0]===13).map(c=>Number(c[1]));
  for (const extra of [0,1]) {
    if (extra) {
      fs.writeFileSync(path.join(directory,'u128'),'');
      fs.appendFileSync(file,'edge513\n');
    }
    const diff = execFileSync(executable,['diff','--no-color','--','src/lib.rs'],{
      cwd:directory,env:Object.fromEntries(environment),encoding:'utf8',windowsHide:true
    }).trimEnd().split(/\r?\n/);
    assert.equal(diff.length,512+extra);
    assert.equal(diff.at(-1),'+edge'+(512+extra));
    for (const [route,...args] of sourceRoutes('src/board.ceru')) {
      const output = execFileSync(process.env.CERUNE || 'cerune',[...args,'--process-config',config,'--',name],{
        cwd:root,input,windowsHide:true,timeout:30000,maxBuffer:4*1024*1024
      });
      const [,,list,match,marked,hidden,reloaded,missing,first,last,beyond] = await Array.fromAsync(frames([output]));
      assert.equal(list.filter(c=>c[8]==='file').length,128,route);
      // Total, staged, working, untracked, conflicted, shown and reviewed counts.
      assert.deepEqual(numbers(list).slice(-7),[128+extra,0,1,127+extra,0,128,0],route);
      assert.equal(has(list,'先頭128件が対象です'),Boolean(extra),route);
      assert.ok(has(match,'u127') && has(marked,'✓') && !has(hidden,'u127'),route);
      assert.ok(has(reloaded,'u127') && !has(reloaded,'✓'),route);
      assert.ok(has(missing,extra ? '先頭128件で条件に合う変更は0件です。' : '条件に合う変更はありません。'),route);
      assert.equal(has(first,'先頭512行を表示しています。'),Boolean(extra),route);
      assert.ok(last.some((c,i)=>c[8]==='hit' && last[i+1][8]==='+edge512'),route);
      assert.deepEqual(numbers(last).slice(-2),[481,512],route);
      assert.ok(!has(last,'次の40行') && !has(beyond,'+edge513'),route);
      assert.ok(has(beyond,extra ? '先頭512行の検索結果は0件です。' : '一致する行がありません。'),route);
    }
  }
});

const title = saved ? 'compare the board on four source routes and saved IR and VM'
  : 'review independent local worktrees in an offline application page';
test(title, {timeout:240000}, async t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(),'board-test-'));
  t.after(() => fs.rmSync(base,{recursive:true,force:true}));
  const targets = [names[0],names[4]];
  const config = setup(base,saved ? targets : names);
  const snapshot = () => fs.readdirSync(base,{recursive:true}).sort()
    .filter(f => fs.statSync(path.join(base,f)).isFile()).map(f=>[f,fs.readFileSync(path.join(base,f))]);
  const before = snapshot();
  const preferences = fs.mkdtempSync(path.join(os.tmpdir(),'board-prefs-'));
  t.after(()=>fs.rmSync(preferences,{recursive:true,force:true}));
  const settings = path.join(preferences,'display.json');
  const source = path.join(root,'src/board.ceru');
  const compiler = process.env.CERUNE || 'cerune';
  const cerune = /[\\/]/.test(compiler) ? path.resolve(compiler) : compiler;
  const routes = sourceRoutes(source);
  if (saved) routes.push(...imageRoutes(cerune,preferences,targets));
  let reference;
  for (const [route,...args] of routes) {
    const child = spawn(cerune,[...args,'--process-config',config,'--',...targets],
      {cwd:saved ? preferences : undefined,windowsHide:true,timeout:60000,stdio:['pipe','pipe','inherit']});
    const done = new Promise((resolve,reject)=>{
      child.once('error',reject);
      child.once('close',resolve);
    });
    const stream = frames(child.stdout);
    const stable = [];
    async function step(input) {
      if(input) child.stdin.write(input+'\n');
      const next = await stream.next();
      assert.ok(!next.done,route+' stopped before the next frame');
      return next.value;
    }
    const has = (frame,text)=>frame.some(c=>c[8]===text);
    try {
      stable.push(await step());
      // An old or hand-edited preference can be valid for the host but outside 0..3.
      stable.push(await step(saved ? 'S\n9\n5\n0' : 'S\n9\n0\n2'));
      // Select the second repository before collecting the first ticket.
      const selected = await step('A\n101');
      assert.ok(selected.some((c,i)=>c[8]==='title' && selected[i+1][8]===targets[1]));
      assert.ok(has(selected,'中断'));
      stable.push(selected);
      const stopped = await step('A\n11');
      stable.push(stopped);
      assert.ok(has(stopped,'すべて再読込み'));
      assert.ok(!has(stopped,'feature/sky-map'));
      const restarted = await step('A\n11');
      assert.ok(has(restarted,'中断'));
      stable.push(restarted);
      const deadline=Date.now()+30000;
      for (;;) {
        assert.ok(Date.now()<deadline,'scan timed out');
        const frame=await step('F\n12');
        if(has(frame,'すべて再読込み')) {
          assert.ok(has(frame,'feature/sky-map'));
          assert.ok(has(frame,'追跡先と一致') && has(frame,'手元のみ'),route);
          assert.ok(has(frame,'コミット比較 · previous'),route);
          assert.ok(has(frame,'server.py'), 'selection changed while waiting');
          stable.push(frame);
          break;
        }
        assert.ok(has(frame,'中断'));
        await new Promise(resolve=>setTimeout(resolve,15));
      }
      for (const action of ['A\n100','A\n2002','T\n41\nstars','A\n44','A\n43','A\n32','A\n33','A\n3000','A\n30','A\n21','T\n9000\nsrc/','A\n101','A\n24','A\n11','A\n11']) {
        stable.push(await step(action));
      }
      const options = await step('A\n5');
      stable.push(options);
      function selections(frame) {
        return [6,7].map(id => frame.find(c => c[0] === 14 && c[1] === id)[2]);
      }
      assert.deepEqual(selections(options),[0,0],route);
      assert.ok(has(options,saved ? '設定を読み取れなかったため、標準の表示を使っています。'
        : '保存先は起動時に --settings で指定できます。'),route);
      stable.push(await step('A\n6'),await step('A\n7'));
      const unconfirmed = '保存結果を確認できませんでした。';
      const success = '行間と配色を保存しました。';
      const replies = saved ? [
        ['8\n3\n0',unconfirmed], // a different request
        ['9\n0\n0',unconfirmed], // a different value
        ['9\n3\n3','保存先を確認し、もう一度保存してください。'],
        ['9\n3\n0',success],
      ] : [['9\n3\n2','次回も使うには起動時に --settings で保存先を指定してください。']];
      for (const [reply,message] of replies) {
        const request = await step('A\n10');
        assert.deepEqual(request.filter(c=>c[0]===19),[[19,9,3,1,0,0,0,0,'repolarium.display']],route);
        const result = await step('S\n'+reply);
        assert.ok(has(result,message),route);
        assert.equal(has(result,success),message===success,route);
        assert.deepEqual(selections(result),[1,1],route);
        stable.push(request,result);
      }
      child.stdin.end('Q\n');
      assert.ok((await stream.next()).done);
      assert.equal(await done,0);
    } finally {
      if (child.exitCode===null && child.signalCode===null) child.kill();
      await done;
    }
    const output=Buffer.from(JSON.stringify(stable));
    assert.ok(!output.includes(base));
    assert.ok(output.includes('server.py'));
    assert.ok(output.includes('+scene.draw(stars, moon);'));
    assert.ok(output.includes('+scene.draw(stars);'));
    assert.ok(output.includes('Fixture'));
    assert.ok(output.includes('次の一致'));
    assert.ok(output.includes('中断'));
    if (reference) assert.ok(output.equals(reference),route+' produced different frames');
    reference ??= output;
    if (saved) t.diagnostic(route+' rendered '+stable.length+' stable frames');
  }
  assert.deepEqual(snapshot(),before);
  if (saved) return;
  const { launch } = await import(pathToFileURL(host));
  const css = fs.readFileSync(path.join(root,'ui/board.css'),'utf8');
  const app = await launch({executable:process.env.CERUNE, settings, css, headless:true,
    viewport:{width:1360,height:900},
    args:['run',source,'--process-config',config,'--',...names,'Offline']});
  t.after(async () => { app.close(); await app.done; });
  const page = app.page;
  page.setDefaultTimeout(30000);
  const part = name=>page.locator('[data-part="'+name+'"]');
  const id = n=>page.locator('[data-id="'+n+'"]');
  const files = part('file');
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const shots = [];
  const out=path.join(root,'target/gallery');
  const view = async (label,caption)=>{
    await page.evaluate(()=> document.fonts.ready);
    const overflow = await page.evaluate(async ()=>{
      // Clip rectangles at the viewport and at each scrolling list.
      const nodes = [...document.querySelectorAll('.label,.number,input')];
      const boxes = await new Promise(resolve=>{
        const observer = new IntersectionObserver(entries=>{
          observer.disconnect();
          resolve(entries.map(e=>e.intersectionRect));
        });
        nodes.forEach(node=>observer.observe(node));
      });
      function overlapIn(rects) {
        return rects.some((a,i)=>rects.slice(i+1).some(b=>
          Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
          Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1));
      }
      const overlap = overlapIn(boxes);
      return {
        overlap, innerWidth,
        width:document.documentElement.scrollWidth-innerWidth,
        clipped:[...document.querySelectorAll('.label,.number,button')].filter(n=>n.scrollWidth>n.clientWidth+1).length
      };
    });
    assert.ok(!overflow.overlap && overflow.width<=1 && overflow.clipped===0,JSON.stringify(overflow));
    if(label && process.env.BOARD_PREVIEW==='1'){
      shots.push({label,caption,frame:app.snapshot().at(-1).frame});
      fs.mkdirSync(out,{recursive:true});
      await page.screenshot({path:path.join(out,label+'.png'),fullPage:true,animations:'disabled'});
    }
  };
  async function act(operation) {
    const prev=Number(await page.locator('main').getAttribute('data-frame'));
    await operation();
    await page.waitForFunction(old=>Number(document.querySelector('main').dataset.frame)>old,prev);
  }
  const click = n=>act(()=>id(n).click());
  await part('title').waitFor();
  await page.getByRole('button',{name:'すべて再読込み'}).waitFor();
  const initialTicks=app.snapshot().filter(e=>e.kind==='tick').length;
  assert.ok(initialTicks>=6);
  assert.equal(await part('title').textContent(),'Asteria');
  const summary = part('summary').locator('[data-part="tracking"]');
  assert.equal(await summary.textContent(),'コミット比較 · release/preview追跡先と一致');
  assert.match(await id(101).textContent(),/手元のみ1追跡先のみ2/);
  assert.equal(await files.count(),5);
  assert.deepEqual(await part('metrics').locator('.number').allTextContents(),['5','2','2','2','0']);
  await view('01-workspace','Asteria の変更5件。scene.ceru にはステージ済みの編集と、その後の編集があります。');
  await click(2002);
  assert.equal(await part('scope').textContent(),'src/scene.ceru');
  assert.match(await part('patch').textContent(),/\+scene.draw\(stars, moon\);/);
  assert.match(await part('patch').textContent(),/-scene.draw\(stars\);/);
  await view('06-working','ステージ後に moon を追加した行を確認します。');
  await click(32);
  assert.match(await part('patch').textContent(),/\+scene.draw\(stars\);/);
  assert.ok(!(await part('patch').textContent()).includes('moon'));
  await click(39);
  assert.match(await part('patch').textContent(),/geometry/);
  await click(34);
  assert.match(await part('patch').textContent(),/release\/preview/);
  await click(33);
  assert.match(await part('commit').textContent(),/Fixture/);
  await click(3000);
  assert.match(await part('patch').textContent(),/scene.ceru/);
  await click(38);
  assert.equal(await part('commit').count(),1);
  await click(30);
  await click(21);
  assert.equal(await files.count(),2);
  await click(20);
  await act(()=>files.first().click());
  await click(4);
  assert.equal(await files.count(),4);
  await view('02-review','先頭のファイルを確認済みにして「未確認のみ」を選ぶと、残りは4件です。');
  const search=page.getByRole('searchbox');
  await search.fill('src/');
  await act(()=>search.press('Enter'));
  assert.equal(await files.count(),3);
  await click(101);
  assert.equal(await files.count(),0);
  assert.equal(await part('branch').textContent(),'main');
  assert.equal(await summary.textContent(),'コミット比較 · team/ベータ手元のみ1追跡先のみ2');
  assert.equal(await part('empty').textContent(),'作業ファイルの変更は0件です。');
  await view('10-upstream','作業ファイルの変更は0件。手元にだけ1件、追跡先にだけ2件のコミットがあります。');
  await click(102);
  assert.equal(await summary.count(),0);
  await click(2);
  assert.match(await part('repo').first().textContent(),/^Lumina/);
  await click(5);
  await click(6);
  await click(7);
  await click(10);
  assert.equal(JSON.parse(fs.readFileSync(settings)).values['repolarium.display'],3);
  await view('03-settings','Lumina をピン留めし、行を詰めて夜の配色に切り替えました。');
  await click(7);
  await click(5);
  await click(104);
  await click(24);
  assert.equal(await part('path').textContent(),'server.py');
  assert.equal(await part('badges').textContent(),'競合');
  assert.deepEqual(await part('metrics').locator('.number').allTextContents(),['1','0','0','0','1']);
  await view('05-conflict','Celesta のマージ競合。競合したパスはステージ済みや作業ツリーの件数から除きます。');
  await click(103);
  const literal = part('entry').filter({hasText:'chapter [1].txt'}).getByRole('button',{name:'差分'});
  await act(()=>literal.click());
  assert.match(await part('patch').textContent(),/literal/);
  assert.ok(!(await part('patch').textContent()).includes('unrelated'));
  const diffInput=page.getByPlaceholder('差分を検索 · Enter');
  const find=async value=>{
    await diffInput.fill(value);
    await act(()=>diffInput.press('Enter'));
  };
  await find('月🌙');
  assert.deepEqual(await part('find').locator('.number').allTextContents(),['1','2']);
  assert.equal(await part('hit').textContent(),'+literal 月🌙 月🌙');
  await click(44);
  assert.equal(await part('hit').textContent(),'+last entry 月🌙');
  await view('11-search','差分の本文から「月🌙」を探し、2件目の行に移動しました。');
  await click(44);
  assert.match(await part('hit').textContent(),/literal/);
  await click(43);
  assert.match(await part('hit').textContent(),/last entry/);
  await act(()=>page.setViewportSize({width:375,height:760}));
  await view();
  await act(()=>page.setViewportSize({width:1360,height:900}));
  await find('absent-private-query');
  assert.match(await part('find').textContent(),/一致する行がありません/);
  assert.equal(await part('hit').count(),0);
  await find('');
  assert.equal(await id(44).count(),0);
  await find('literal');
  await click(32);
  assert.equal(await diffInput.inputValue(),'');
  assert.equal(await part('hit').count(),0);
  await click(31);
  const map=id(40);
  const box=await map.boundingBox();
  await act(()=>map.click({position:{x:box.width-4,y:box.height/2}}));
  assert.match(await part('patch').textContent(),/last entry/);
  await view('10-map','差分の図で末尾を選び、41行目からの変更を表示しました。');
  await act(()=>map.press('ArrowLeft'));
  assert.match(await part('patch').textContent(),/literal/);
  await act(()=>map.press('ArrowRight'));
  assert.match(await part('patch').textContent(),/last entry/);
  await click(36);
  await click(37);
  assert.match(await part('patch').textContent(),/last entry/);
  await click(36);
  assert.match(await part('patch').textContent(),/literal/);
  await click(30);
  await click(23);
  for (const width of [1024,821,820,320]) {
    await act(()=>page.setViewportSize({width,height:800}));
    await view();
  }
  await act(()=>page.setViewportSize({width:390,height:844}));
  await view('04-narrow','幅390pxの表示。長いファイル名を折り返し、変更の種類を次の行に置きます。');
  await click(105);
  assert.match(await part('summary').textContent(),/未登録/);
  assert.equal(await files.count(),0);
  assert.equal(await part('metrics').count(),0);
  await click(100);
  assert.equal(await files.count(),5);
  assert.equal(await part('files').locator('[aria-pressed=true]').count(),1);
  await click(3);
  assert.equal(await part('files').locator('[aria-pressed=true]').count(),0);
  assert.deepEqual(snapshot(),before);
  await click(11);
  await page.getByRole('button',{name:'すべて再読込み'}).waitFor();
  assert.ok(app.snapshot().filter(e=>e.kind==='tick').length>=initialTicks+6);
  await id(8).click();
  await app.done;
  assert.deepEqual(errors,[]);
  const again = await launch({executable:process.env.CERUNE, settings, css, headless:true,
    args:['run',source,'--process-config',config,'--','OrbitKit']});
  try {
    await again.page.locator('[data-part=compact]').waitFor({timeout:15000});
    await again.page.getByRole('button',{name:'すべて再読込み'}).waitFor({timeout:15000});
    assert.equal(await again.page.evaluate(()=>document.body.style.getPropertyValue('--paper')),'#112036');
    await again.page.locator('[data-id="8"]').click();
    await again.done;
  } finally { again.close(); await again.done; }
  assert.deepEqual(snapshot(),before);
  assert.equal(app.snapshot().at(-1).kind,'exit');
  const trace=JSON.stringify(app.snapshot(),null,2);
  for(const entry of app.snapshot()) assert.deepEqual(Object.keys(entry).sort(),['frame','kind','target']);
  assert.ok(!trace.includes('absent-private-query') && !trace.includes('月🌙'));
  assert.ok(!trace.includes('src/') && !trace.includes(base) && !trace.includes(names[0]));
  if (process.env.CERUNE_GUI) {
    const script = path.join(preferences,'review.txt');
    const nativeSettings = path.join(preferences,'native.json');
    const images = path.join(preferences,'native');
    fs.writeFileSync(script,[
      'click 11','click 3','expect Asteria','expect 追跡先と一致','save 08-list',
      'click 2002','expect src/scene.ceru','save 07-native',
      'click 32','click 34','click 33','click 3000','click 30',
      'click 9000','type src/','enter','expect src/scene.ceru',
      'click 5','click 6','click 7','click 10','expect 行間と配色を保存しました。','save 09-night','click 101','click 3','click 2001','expect chapter [1].txt',
      'click 40 628 25','expect +last entry 月🌙','key left','expect +literal 月🌙 月🌙',
      'click 41','type 月🌙','enter','expect 前の一致','click 44','expect +last entry 月🌙',
      'scroll 400','scroll -400','click 43','expect +literal 月🌙 月🌙','click 8'
    ].join('\n'));
    execFileSync(process.env.CERUNE_GUI,[
      '--replay',script,'--out',images,'--size','1280x930','--settings',nativeSettings,
      '--style',path.join(root,'ui/board.json'),'--program',process.env.CERUNE || 'cerune',
      '--','run',source,'--process-config',config,'--',names[0],names[3]
    ],{timeout:60000,windowsHide:true});
    assert.equal(JSON.parse(fs.readFileSync(nativeSettings)).values['repolarium.display'],3);
    assert.deepEqual(snapshot(),before);
    if (shots.length) {
      for (const [label,caption,frame] of [
        ['08-list','Windows 版で作業ツリーを確認します。',4],
        ['07-native','同じ描画処理でファイルの差分を表示します。',5],
        ['09-night','検索欄で src/ を絞り込み、夜の配色と行間を保存します。',16]
      ]) {
        fs.copyFileSync(path.join(images,label+'.png'),path.join(out,label+'.png'));
        shots.push({label,caption,frame});
      }
    }
  }
  if (shots.length) {
    // Captions only describe the synthetic fixture.
    fs.writeFileSync(path.join(out,'events.json'),trace+'\n');
    fs.writeFileSync(path.join(out,'index.html'),`<!doctype html>
<html lang="ja"><meta charset="UTF-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'unsafe-inline'">
<title>Repolarium ｜ 操作記録</title>
<style>
body{font:16px/1.65 system-ui;color:#17334f;background:#eff6ff;max-width:1100px;margin:2rem auto;padding:0 1rem}
figure{margin:2rem 0} img{display:block;max-width:100%;border-radius:1rem;box-shadow:0 8px 24px #2e57991a}
figcaption{margin-bottom:.7rem} a,b{color:#175bb0}
</style>
<h1>Repolarium</h1>
<p>テスト用の Git リポジトリで操作した記録です。画像を開くと原寸で確認できます。<a href="events.json">イベント記録</a></p>
${shots.map(({label,caption,frame})=>`<figure><figcaption><b>画面 ${frame}</b>　${caption}</figcaption>
<a href="${label}.png"><img src="${label}.png" alt="${caption}"></a></figure>`).join('\n')}
</html>\n`);
  }
});
