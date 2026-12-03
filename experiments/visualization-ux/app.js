(() => {
    'use strict';
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const C4_HZ = 261.6255653005986;
    const state = { mode: 'history', submode: 'line', scenario: 'steady', historyWindow: 5, historyDepth: 30, waveWindowMs: 16, waveScale: 1, holdTolerance: 10, vibratoWindow: 5, harmonicCount: 8, palette: 'standard', reducedMotion: true };
    const scenarios = {
      steady: { hz: 440, label: 'Стабільний синус 440 Гц', note: 'Ідеальна стабільна нота: частота стала, амплітуда рівна, гармонік немає.', cents: t => 0, amp: t => 1, harmonics: [1,0,0,0,0,0,0,0] },
      plus5: { hz: 440, label: 'Стабільно +5 cents', note: 'Частота стабільна, але на 5 cents вище за ціль. Це зміщує кут сліду, не створюючи хвилястості.', cents: t => 5, amp: t => 1, harmonics: [1,0,0,0,0,0,0,0] },
      drift: { hz: 440, label: 'Повільний дрейф', note: 'Висота повільно зростає приблизно на 35 cents за п’ять секунд. Це тренд, а не вібрато.', cents: t => -15 + 35 * t / 5, amp: t => 1, harmonics: [1,0,0,0,0,0,0,0] },
      vibratoSlow: { hz: 440, label: 'Вібрато 4,5 Гц / ±12 cents', note: 'Періодичне відхилення близько 4,5 циклу за секунду з глибиною ±12 cents.', cents: t => 12 * Math.sin(2 * Math.PI * 4.5 * t), amp: t => 1, harmonics: [1,0,0,0,0,0,0,0] },
      vibratoFast: { hz: 440, label: 'Вібрато 8 Гц / ±4 cents', note: 'Швидше, але мілкіше вібрато: 8 Гц та ±4 cents. Інтерфейс має показувати обидва параметри, а не зливати їх.', cents: t => 4 * Math.sin(2 * Math.PI * 8 * t), amp: t => 1, harmonics: [1,0,0,0,0,0,0,0] },
      glide: { hz: 440, label: 'Глісандо', note: 'Плавне ковзання приблизно на два півтони. У режимі висоти це обертання сліду; форма хвилі змінюється разом із миттєвою частотою.', cents: t => -100 + 200 * t / 5, amp: t => 1, harmonics: [1,0,0,0,0,0,0,0] },
      octave: { hz: 440, label: 'Стрибок на октаву', note: 'На середині вікна F₀ переходить із 440 на 880 Гц. Кут на октавному колі той самий, але траєкторія історії мусить мати розрив/маркер зміни октави.', cents: t => t < 2.5 ? 0 : 1200, amp: t => 1, harmonics: [1,0,0,0,0,0,0,0] },
      attack: { hz: 440, label: 'Коротка атака', note: 'Короткий звук з різким початком і швидким спадом амплітуди. Порожнє місце після атаки не повинно продовжуватися вигаданою лінією.', cents: t => 0, amp: t => t >= 4.82 ? Math.max(0, 1 - (t - 4.82) / .18) : 0, harmonics: [1,0,0,0,0,0,0,0] },
      pause: { hz: 440, label: 'Пауза / втрата сигналу', note: 'Є звучання до й після паузи. Жодна візуалізація не повинна з’єднувати два віддалені фрагменти.', cents: t => 0, amp: t => ((t > 1.8 && t < 3.3) || t > 4.5) ? 0 : 1, harmonics: [1,0,0,0,0,0,0,0] },
      harmonic: { hz: 440, label: 'Багатий гармонічний тембр', note: 'F₀ залишається 440 Гц, але хвиля має сильніші 2-гу, 3-тю та 4-ту гармоніки. Це змінює тембр/форму, не висоту.', cents: t => 0, amp: t => 1, harmonics: [1,.48,.31,.19,.11,.06,.035,.02] },
      noise: { hz: 440, label: 'Шумне / нестабільне F₀', note: 'Детермінований шумоподібний jitter та короткі провали оцінки. Нестабільний трекер потрібно показувати як невизначеність/розрив, не як точну мелодію.', cents: t => 13 * Math.sin(2*Math.PI*2.2*t) + 7 * Math.sin(2*Math.PI*7.1*t + .4), amp: t => (Math.sin(2*Math.PI*1.1*t) > .92 ? 0 : 1), harmonics: [1,.12,.08,.05,.03,.02,.01,.01] }
    };

    const $ = id => document.getElementById(id);
    const modeMeta = {
      history: { title: 'Радіальна історія висоти', subtitle: 'Нові вимірювання зовні, старі поступово наближаються до центра.', description: 'Чи тримається виконавець на одній висоті, чи пливе, вібрує або переходить до іншої ноти.', question: 'Запитання музиканта: «Чи стабільна нота протягом останніх секунд?»', foot: 'Кут = абсолютна висота за геометрією циферблата; радіус = вік вимірювання. Це не осцилограма.', recommendation: 'Починати з лінії; точки та градієнтна стрічка — альтернативи для тієї самої історії, а не інші дані.' },
      wave: { title: 'Кругова осцилограма', subtitle: 'Безпосередня форма аудіосемплів; це не ряд оцінок YIN.', description: 'Як змінюється форма звукового тиску протягом одного чи кількох періодів. Гармоніки змінюють контур навіть за незмінної основної частоти.', question: 'Запитання музиканта: «Яку форму має хвиля і як впливає тембр?»', foot: 'Координати залежать від обраного способу розгортання семплів. F₀ показується окремо й не виводиться з форми цього малюнка.', recommendation: 'Завжди підписувати спосіб розгортання: часовий кут, фазовий кут або затримка семпла. Інакше коло легко прочитати неправильно.' },
      hold: { title: 'Кільце утримання ноти', subtitle: 'Частка часу, коли надійні оцінки F₀ залишаються в межах допуску.', description: 'Скільки часу нота перебуває в допуску. Кільце дає швидку оцінку утримання, але не показує напрямок дрейфу або форму коливань.', question: 'Запитання музиканта: «Скільки часу я втримував ціль?»', foot: 'Дуга = частка валідного часу в допуску; паузи/невалідні кадри показуються окремо.', recommendation: 'Показувати разом із числом секунд і допуском у cents. Самого відсотка недостатньо.' },
      vibrato: { title: 'Компас вібрато', subtitle: 'Окремо показує глибину в cents і швидкість у Hz.', description: 'Періодичні відхилення висоти у часі. Глибина та швидкість — різні параметри; повільний тренд не можна автоматично називати вібрато.', question: 'Запитання музиканта: «Наскільки глибоке та швидке моє вібрато?»', foot: 'Радіальне відхилення кодує cents; кут — часову фазу в обраному вікні. Підписуйте оцінку та невизначеність.', recommendation: 'Не зводити глибину й швидкість до одного індикатора. Для повільного дрейфу показувати «тренд», а не частоту вібрато.' },
      spectrum: { title: 'Гармонічне кільце', subtitle: 'Відносна енергія гармонік — окремо від оцінки основної частоти.', description: 'Порівнює відносну силу часткових тонів. Корисно, щоб пояснити тембр/збудження тростини, але не є показником точності строю.', question: 'Запитання музиканта: «Які гармоніки формують тембр?»', foot: 'Кут = номер гармоніки; радіус = нормалізована амплітуда. F₀ та спектральні піки не слід плутати.', recommendation: 'Показувати номер часткового тону й нормалізацію. Не називати найсильніший пік основною частотою без перевірки.' }
    };

    const submodes = {
      history: [{id:'line',label:'Лінія'},{id:'points',label:'Точки'},{id:'ribbon',label:'Стрічка'}],
      wave: [{id:'polar',label:'Polar'},{id:'locked',label:'Phase-locked'},{id:'portrait',label:'Portrait'}]
    };

    function addSvg(parent, tag, attrs = {}, text = null) {
      const element = document.createElementNS(SVG_NS, tag);
      for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
      if (text !== null) element.textContent = text;
      parent.appendChild(element);
      return element;
    }
    function clearSvg() { const svg = $('plot'); while (svg.firstChild) svg.removeChild(svg.firstChild); }
    function setupSvg(title, desc) {
      clearSvg(); const svg = $('plot');
      addSvg(svg,'title',{id:'plot-title'},title); addSvg(svg,'desc',{id:'plot-desc'},desc);
      addSvg(svg,'defs',{});
      const defs = svg.querySelector('defs');
      const gradient = addSvg(defs,'linearGradient',{id:'trail-gradient',x1:'0%',y1:'100%',x2:'0%',y2:'0%'});
      addSvg(gradient,'stop',{offset:'0%','stop-color':'var(--trace)','stop-opacity':'.12'});
      addSvg(gradient,'stop',{offset:'100%','stop-color':'var(--trace)','stop-opacity':'1'});
      addSvg(svg,'circle',{cx:180,cy:180,r:144,fill:'none',stroke:'rgba(179,198,210,.12)','stroke-width':1});
      addSvg(svg,'circle',{cx:180,cy:180,r:116,fill:'none',stroke:'rgba(179,198,210,.14)','stroke-width':1,'stroke-dasharray':'2 6'});
      addSvg(svg,'line',{x1:180,y1:20,x2:180,y2:340,stroke:'rgba(179,198,210,.1)','stroke-dasharray':'2 6'});
      addSvg(svg,'line',{x1:20,y1:180,x2:340,y2:180,stroke:'rgba(179,198,210,.1)','stroke-dasharray':'2 6'});
    }
    function polarPoint(angleDeg, radius, cx=180, cy=180) {
      const rad=(angleDeg-90)*Math.PI/180; return [cx+Math.cos(rad)*radius,cy+Math.sin(rad)*radius];
    }
    function pathFrom(points, close=false) { if (!points.length) return ''; return points.map((p,i)=>(i?'L':'M')+p[0].toFixed(2)+','+p[1].toFixed(2)).join(' ')+(close?' Z':''); }
    function frequencyFor(t) { const s=scenarios[state.scenario]; const cents=s.cents(t); return s.hz*Math.pow(2,cents/1200); }
    function availableAt(t) { const a=scenarios[state.scenario].amp(t); return a > .025; }
    function currentCents(t) { return scenarios[state.scenario].cents(t); }
    function sampleTimes(duration=5,n=160) { return Array.from({length:n},(_,i)=>duration*i/(n-1)); }
    function makeHistorySamples() {
      const duration=state.historyWindow; const times=sampleTimes(duration,Math.min(240,Math.round(duration*32)));
      return times.map(t=>({t,f:frequencyFor(t),c:currentCents(t),valid:availableAt(t)}));
    }
    function dialAngle(freq) { const cents=1200*Math.log2(freq/C4_HZ); const wrapped=((cents%1200)+1200)%1200; return wrapped*360/1200; }
    function drawDialBase() {
      const svg=$('plot');
      for(let i=0;i<12;i++) { const a=i*30; const p1=polarPoint(a,133),p2=polarPoint(a,141); addSvg(svg,'line',{x1:p1[0],y1:p1[1],x2:p2[0],y2:p2[1],stroke:'rgba(179,198,210,.35)','stroke-width':i%3===0?2:1}); }
      const origin=polarPoint(0,156);addSvg(svg,'text',{x:origin[0],y:origin[1]+3,'text-anchor':'middle',class:'plot-label'},'C4');
      addSvg(svg,'circle',{cx:180,cy:180,r:2.5,fill:'var(--muted)'});
      addSvg(svg,'text',{x:180,y:195,'text-anchor':'middle',fill:'var(--muted)','font-size':9},'C4 = 12:00');
    }
    function drawHistory() {
      const samples=makeHistorySamples(), duration=state.historyWindow;
      setupSvg('Радіальна історія висоти','Частота розташована за кутом на октавному колі; вік вимірювання визначає радіус.'); drawDialBase();
      const valid=[]; samples.forEach(s=>valid.push({...s,valid:s.valid}));
      const groups=[]; let group=[]; let last=null;
      for(const s of valid){if(!s.valid){if(group.length)groups.push(group);group=[];last=null;continue;}if(last&&((s.t-last.t)>0.19||Math.floor(Math.log2(s.f/C4_HZ))!==Math.floor(Math.log2(last.f/C4_HZ)))){if(group.length)groups.push(group);group=[];}const age=1-(s.t/duration);const r=132-age*state.historyDepth;const angle=dialAngle(s.f);const [x,y]=polarPoint(angle,r);group.push({x,y,t:s.t,c:s.c});last=s;}
      if(group.length)groups.push(group);
      const colorFor=c=>Math.abs(c)<=12?'var(--trace)':Math.abs(c)<=35?'#a9b8c2':'var(--trace-2)';
      groups.forEach(g=>{
        if(state.submode==='line'&&g.length>1){addSvg($('plot'),'path',{d:pathFrom(g.map(p=>[p.x,p.y])),class:'trace-main','stroke-width':2.7,stroke:colorFor(g[g.length-1].c)});}
        else if(state.submode==='ribbon'&&g.length>1){addSvg($('plot'),'path',{d:pathFrom(g.map(p=>[p.x,p.y])),class:'trace-main','stroke-width':10,stroke:'url(#trail-gradient)','stroke-opacity':.9});addSvg($('plot'),'path',{d:pathFrom(g.map(p=>[p.x,p.y])),class:'trace-secondary','stroke-width':1.2,'stroke-dasharray':'2 5'});}
        else g.forEach((p,i)=>{const opacity=.2+.8*i/Math.max(1,g.length-1);addSvg($('plot'),'circle',{cx:p.x,cy:p.y,r:state.submode==='points'?2.9:2.1,fill:colorFor(p.c),'fill-opacity':opacity,stroke:'rgba(10,20,27,.85)','stroke-width':.5});});
      });
      const latest=[...groups].reverse().find(g=>g.length)?.at(-1);
      if(latest){addSvg($('plot'),'circle',{cx:latest.x,cy:latest.y,r:6,fill:'none',stroke:'var(--text)','stroke-width':1.5});}
      $('primary-value').textContent=(frequencyFor(duration).toFixed(2)).replace('.',',')+' Гц'; $('primary-label').textContent='остання частота';
      setMetrics([['Вікно',duration+' с'],['Стиль',({line:'лінія',points:'точки',ribbon:'стрічка'})[state.submode]],['Розриви',Math.max(0,groups.length-1)]]);
      $('view-footnote').textContent=modeMeta.history.foot;
    }
    function waveform(t, freq) {
      const sc=scenarios[state.scenario], env=sc.amp(t); let value=0; const amps=sc.harmonics;
      for(let h=0;h<amps.length;h++){if(amps[h])value+=amps[h]*Math.sin(2*Math.PI*freq*(h+1)*t + (h? h*.23:0));}
      if(state.scenario==='noise') value+=.08*Math.sin(2*Math.PI*1743*t)+.05*Math.sin(2*Math.PI*2311*t+.3);
      return value*Math.min(1,env);
    }
    function drawWave() {
      const variant=state.submode; const duration=variant==='locked'||variant==='portrait'?1/frequencyFor(2.5):state.waveWindowMs/1000;
      const n=720, phaseStart=state.scenario==='attack'?4.835:2.5, f=frequencyFor(phaseStart), points=[];
      for(let i=0;i<n;i++){const t=duration*i/(n-1);const v=waveform(phaseStart+t,f);points.push({t,v,valid:availableAt(phaseStart+t)});}
      setupSvg('Кругова осцилограма','Аудіосемпли представлені в полярних або параметричних координатах.');
      if(state.scenario==='pause' && !points.some(p=>p.valid)){
        addSvg($('plot'),'circle',{cx:180,cy:180,r:108,fill:'none',stroke:'rgba(179,198,210,.18)','stroke-dasharray':'4 7'});
        addSvg($('plot'),'text',{x:180,y:174,'text-anchor':'middle',fill:'var(--text)','font-size':23,'font-weight':750},'Пауза');
        addSvg($('plot'),'text',{x:180,y:197,'text-anchor':'middle',class:'plot-label'},'немає аудіосемплів');
      } else if(variant==='portrait'){
        const lag=Math.floor(n/4);const pts=[];for(let i=0;i<n-lag;i++){const x=180+points[i].v*104*state.waveScale;const y=180-points[i+lag].v*104*state.waveScale;pts.push([x,y]);}
        addSvg($('plot'),'circle',{cx:180,cy:180,r:108,fill:'none',stroke:'rgba(179,198,210,.18)','stroke-dasharray':'3 6'});
        addSvg($('plot'),'line',{x1:65,y1:180,x2:295,y2:180,class:'plot-axis'});addSvg($('plot'),'line',{x1:180,y1:65,x2:180,y2:295,class:'plot-axis'});
        addSvg($('plot'),'path',{d:pathFrom(pts,true),class:'trace-main','stroke-width':2.5});
        addSvg($('plot'),'text',{x:180,y:48,'text-anchor':'middle',class:'plot-label'},'x = s[n]');
        addSvg($('plot'),'text',{x:180,y:316,'text-anchor':'middle',class:'plot-label'},'y = s[n + lag] · lag ≈ T/4');
      }else{
        const pts=points.map((p,i)=>{const angle=360*i/(n-1);const radius=variant==='polar'?106+p.v*27*state.waveScale:111+p.v*31*state.waveScale;return polarPoint(angle,radius);});
        addSvg($('plot'),'circle',{cx:180,cy:180,r:111,fill:'none',stroke:'rgba(179,198,210,.2)','stroke-dasharray':'3 6'});
        addSvg($('plot'),'circle',{cx:180,cy:180,r:80,fill:'none',stroke:'rgba(179,198,210,.12)'});
        addSvg($('plot'),'path',{d:pathFrom(pts),class:'trace-main','stroke-width':2.5});
        if(variant==='locked')addSvg($('plot'),'text',{x:180,y:48,'text-anchor':'middle',class:'plot-label'},'1 період → 360°');
        else {addSvg($('plot'),'text',{x:180,y:48,'text-anchor':'middle',class:'plot-label'},'кут = час у вікні');addSvg($('plot'),'text',{x:180,y:318,'text-anchor':'middle',class:'plot-label'},'радіус = амплітуда');}
      }
      const label=variant==='polar'?'Polar waveform':variant==='locked'?'Phase-locked · один цикл':'Phase portrait · затримка T/4';
      $('primary-value').textContent=f.toFixed(2).replace('.',',')+' Гц';$('primary-label').textContent='F₀ (окремий вимір)';
      setMetrics([['Представлення',label],['Вікно',variant==='locked'||variant==='portrait'?'1 період':state.waveWindowMs+' мс'],['Семплів',n]]);
      $('view-footnote').textContent=variant==='portrait'?'X та Y — два семпли одного сигналу зі зсувом приблизно на чверть періоду; форма залежить від гармонік.':variant==='locked'?'Фаза синхронізована з F₀, тому один період завжди займає 360°; форма відображає відносні гармоніки.':'Час рівномірно розгорнуто на 360°; кількість петель залежить від числа періодів у вікні.';
    }
    function arcPath(cx,cy,r,fraction) {
      const end=fraction*359.999;const p0=polarPoint(0,r,cx,cy),p1=polarPoint(end,r,cx,cy);const large=end>180?1:0;return `M${p0[0]},${p0[1]} A${r},${r} 0 ${large} 1 ${p1[0]},${p1[1]}`;
    }
    function drawHold() {
      setupSvg('Кільце утримання','Дуга показує частку часу, коли F₀ лишався в заданому допуску.');
      const sc=scenarios[state.scenario], vals=sampleTimes(5,250).filter(availableAt).map(t=>sc.cents(t));
      const good=vals.filter(c=>Math.abs(c)<=state.holdTolerance).length;const fraction=vals.length?good/vals.length:0;
      addSvg($('plot'),'circle',{cx:180,cy:180,r:110,fill:'none',stroke:'rgba(179,198,210,.18)','stroke-width':20});
      addSvg($('plot'),'path',{d:arcPath(180,180,110,fraction),fill:'none',stroke:'var(--trace)','stroke-width':20,'stroke-linecap':'round'});
      addSvg($('plot'),'circle',{cx:180,cy:180,r:78,fill:'rgba(12,22,29,.35)',stroke:'rgba(179,198,210,.12)'});
      addSvg($('plot'),'text',{x:180,y:173,'text-anchor':'middle',fill:'var(--text)','font-size':37,'font-weight':800},Math.round(fraction*100)+'%');
      addSvg($('plot'),'text',{x:180,y:197,'text-anchor':'middle',class:'plot-label'},'часу в допуску');
      addSvg($('plot'),'text',{x:180,y:320,'text-anchor':'middle',class:'plot-label'},vals.length+' валідних відліків · ±'+state.holdTolerance+' cents');
      $('primary-value').textContent=Math.round(fraction*100)+'%';$('primary-label').textContent='утримання цілі';
      setMetrics([['Допуск','±'+state.holdTolerance+'¢'],['Валідні відліки',vals.length],['Невалідний час',Math.round((1-vals.length/250)*100)+'%']]);
      $('view-footnote').textContent=modeMeta.hold.foot;
    }
    function estimateVibrato() {
      const sc=scenarios[state.scenario], n=300, duration=state.vibratoWindow, raw=sampleTimes(duration,n).map(t=>availableAt(t)?{t,c:sc.cents(t)}:null), vals=raw.filter(Boolean);
      if(!vals.length)return {depth:0,rate:0,trend:true};
      const cs=vals.map(v=>v.c), mean=cs.reduce((a,b)=>a+b,0)/cs.length;const depth=(Math.max(...cs)-Math.min(...cs))/2;
      let crossings=0,validDuration=0,previous=null;for(const point of raw){if(!point){previous=null;continue;}if(previous){const dt=point.t-previous.t;if(dt>.1){previous=null;}else{validDuration+=dt;if((previous.c-mean)*(point.c-mean)<0)crossings++;}}previous=point;}
      const rate=validDuration>0?crossings/(2*validDuration):0;const slope=(vals.at(-1).c-vals[0].c)/Math.max(.001,vals.at(-1).t-vals[0].t);
      return {depth,rate,trend:Math.abs(slope)>4&&rate<1.2};
    }
    function drawVibrato() {
      const e=estimateVibrato(), sc=scenarios[state.scenario];setupSvg('Компас вібрато','Кут = фаза часу; радіальне відхилення = cents від центра.');
      addSvg($('plot'),'circle',{cx:180,cy:180,r:110,fill:'none',stroke:'rgba(179,198,210,.2)','stroke-dasharray':'3 5'});
      addSvg($('plot'),'circle',{cx:180,cy:180,r:87,fill:'none',stroke:'rgba(179,198,210,.15)'});
      addSvg($('plot'),'line',{x1:180,y1:58,x2:180,y2:302,class:'plot-axis'});
      const groups=[];let group=[];sampleTimes(state.vibratoWindow,240).forEach(t=>{if(!availableAt(t)){if(group.length)groups.push(group);group=[];return;}const c=sc.cents(t),r=100+Math.max(-24,Math.min(24,c))*1.25;group.push(polarPoint(360*t/state.vibratoWindow,r));});if(group.length)groups.push(group);
      groups.forEach(pts=>{if(pts.length>1)addSvg($('plot'),'path',{d:pathFrom(pts),class:'trace-main','stroke-width':2.6});});
      addSvg($('plot'),'text',{x:180,y:165,'text-anchor':'middle',fill:'var(--text)','font-size':27,'font-weight':800},e.trend?'ТРЕНД':e.rate.toFixed(1)+' Hz');
      addSvg($('plot'),'text',{x:180,y:188,'text-anchor':'middle',class:'plot-label'},e.trend?'не вібрато':`глибина ±${e.depth.toFixed(1)}¢`);
      addSvg($('plot'),'text',{x:180,y:318,'text-anchor':'middle',class:'plot-label'},`часове вікно ${state.vibratoWindow} с · cents від середнього`);
      $('primary-value').textContent=e.trend?'Тренд':e.rate.toFixed(2).replace('.',',')+' Hz';$('primary-label').textContent=e.trend?'повільний дрейф':'швидкість вібрато';
      setMetrics([['Глибина','±'+e.depth.toFixed(1)+'¢'],['Швидкість',e.trend?'не визначено':e.rate.toFixed(2)+' Hz'],['Вікно',state.vibratoWindow+' с']]);
      $('view-footnote').textContent=modeMeta.vibrato.foot;
    }
    function drawSpectrum() {
      const harmonics=scenarios[state.scenario].harmonics.slice(0,state.harmonicCount);const max=Math.max(...harmonics,0.01);setupSvg('Гармонічне кільце','Кожен сектор відповідає номеру гармоніки; радіус відповідає нормалізованій амплітуді.');
      if(!availableAt(4.98)){addSvg($('plot'),'circle',{cx:180,cy:180,r:108,fill:'none',stroke:'rgba(179,198,210,.18)','stroke-dasharray':'4 7'});addSvg($('plot'),'text',{x:180,y:174,'text-anchor':'middle',fill:'var(--text)','font-size':23,'font-weight':750},'Немає сигналу');addSvg($('plot'),'text',{x:180,y:197,'text-anchor':'middle',class:'plot-label'},'спектр не розраховується');$('primary-value').textContent='—';$('primary-label').textContent='немає валідних семплів';setMetrics([['Гармонік','—'],['F₀','—'],['Стан','пауза']]);$('view-footnote').textContent='Під час паузи спектр не оновлюється; попередню картинку не видаємо за поточну.';return;}
      addSvg($('plot'),'circle',{cx:180,cy:180,r:54,fill:'none',stroke:'rgba(179,198,210,.16)'});
      addSvg($('plot'),'circle',{cx:180,cy:180,r:118,fill:'none',stroke:'rgba(179,198,210,.18)','stroke-dasharray':'2 5'});
      harmonics.forEach((a,i)=>{const angle=i*360/state.harmonicCount, inner=54, outer=inner+(a/max)*76;const [x1,y1]=polarPoint(angle,inner),[x2,y2]=polarPoint(angle,outer);addSvg($('plot'),'line',{x1,y1,x2,y2,stroke:i===0?'var(--trace)':'var(--trace-2)','stroke-width':9,'stroke-linecap':'round'});const label=polarPoint(angle,132);addSvg($('plot'),'text',{x:label[0],y:label[1]+3,'text-anchor':'middle',class:'plot-label'},String(i+1));});
      const measuredF0=frequencyFor(4.98);
      addSvg($('plot'),'text',{x:180,y:174,'text-anchor':'middle',fill:'var(--text)','font-size':25,'font-weight':800},'F₀');
      addSvg($('plot'),'text',{x:180,y:195,'text-anchor':'middle',class:'plot-label'},measuredF0.toFixed(1)+' Hz');
      $('primary-value').textContent=measuredF0.toFixed(2).replace('.',',')+' Гц';$('primary-label').textContent='основна частота (незалежно)';
      setMetrics([['Гармонік',state.harmonicCount],['Найсильніша',scenarios[state.scenario].harmonics.indexOf(max)+1],['Нормалізація','до максимуму']]);
      $('view-footnote').textContent=modeMeta.spectrum.foot;
    }
    function setMetrics(items) { $('metrics').replaceChildren(...items.map(([k,v])=>{const span=document.createElement('span');span.className='metric';span.append(k+' ');const b=document.createElement('strong');b.textContent=v;span.appendChild(b);return span;})); }
    function renderSubmodes() {
      const options=submodes[state.mode];$('submode-block').hidden=!options;
      if(!options)return;
      $('submode-label').textContent=state.mode==='history'?'Стиль сліду':'Спосіб розгортання хвилі';
      $('submode-switch').replaceChildren(...options.map(o=>{const b=document.createElement('button');b.type='button';b.className='submode-btn';b.dataset.submode=o.id;b.textContent=o.label;b.setAttribute('aria-pressed',String(o.id===state.submode));b.addEventListener('click',()=>{state.submode=o.id;render();});return b;}));
    }
    function renderSettings() {
      const root=$('mode-settings');root.replaceChildren();
      const addRange=(label,key,min,max,step,suffix)=>{const wrap=document.createElement('label');wrap.className='field';const top=document.createElement('span');top.className='field-title';const t=document.createElement('span');t.textContent=label;const out=document.createElement('output');out.textContent=state[key]+suffix;top.append(t,out);const input=document.createElement('input');input.type='range';input.min=min;input.max=max;input.step=step;input.value=state[key];input.addEventListener('input',()=>{state[key]=Number(input.value);out.textContent=state[key]+suffix;renderPlotOnly();});wrap.append(top,input);root.appendChild(wrap);};
      if(state.mode==='history'){addRange('Тривалість історії','historyWindow',3,8,1,' с');addRange('Радіальна глибина часу','historyDepth',18,40,2,' px');}
      if(state.mode==='wave'){addRange('Часове вікно','waveWindowMs',8,32,4,' мс');addRange('Амплітудний масштаб','waveScale',0.5,2,0.1,'×');}
      if(state.mode==='hold') addRange('Допуск утримання','holdTolerance',5,25,5,' cents');
      if(state.mode==='vibrato') addRange('Вікно оцінки','vibratoWindow',2,8,1,' с');
      if(state.mode==='spectrum') addRange('Кількість гармонік','harmonicCount',4,8,1,'');
      const palette=document.createElement('label');palette.className='field';const palText=document.createElement('span');palText.textContent='Контраст / палітра';const sel=document.createElement('select');sel.className='control-select';[['standard','Базова'],['high','Високий контраст'],['mono','Монохромна']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;sel.appendChild(o);});sel.value=state.palette;sel.addEventListener('change',()=>{state.palette=sel.value;document.body.dataset.palette=sel.value;});palette.append(palText,sel);root.appendChild(palette);
      const motion=document.createElement('label');motion.className='toggle-row';const check=document.createElement('input');check.type='checkbox';check.checked=state.reducedMotion;check.addEventListener('change',()=>{state.reducedMotion=check.checked;document.body.dataset.motion=check.checked?'reduced':'normal';});motion.append(check,'Зменшений рух');root.appendChild(motion);
    }
    function renderModeText() {
      const m=modeMeta[state.mode];$('view-title').textContent=m.title;$('view-subtitle').textContent=m.subtitle;$('mode-description').textContent=m.description;$('mode-question').textContent=m.question;$('ux-recommendation').textContent=m.recommendation;
      const tabs=[...document.querySelectorAll('.mode-tab')];tabs.forEach(b=>{const active=b.dataset.mode===state.mode;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;});$('visualization').setAttribute('aria-labelledby','tab-'+state.mode);
      const scenario=scenarios[state.scenario];$('scenario-explanation').textContent=scenario.note;
      $('interpretation-warning').textContent=state.scenario==='harmonic'?'Гармоніки змінюють форму хвилі/спектр; F₀ залишається 440 Гц. Не трактуйте нову петлю осцилограми як зміну висоти.':state.scenario==='noise'?'Синтетичний jitter і пропуски лише ілюструють ризик трекера; це не реальна оцінка його точності.':'Показано синтетичні дані. Справжній мікрофонний сигнал і реальний оцінювач F₀ тут не підключені.';
      const legends={history:[['line','Безперервна лінія: сусідні валідні виміри.'],['warn','Теплий тон: більше відхилення від цілі.'],['gap','Проміжок: пауза або зміна октави.']],wave:[['line','Контур: амплітуда аудіосемплів.'],['warn','Зміна контуру: можлива зміна тембру.'],['gap','Окремий F₀: не виводиться з кольору.']],hold:[['line','Дуга: валідний час у межах допуску.'],['warn','Поза дугою: відхилення або невалідність.'],['gap','Пауза виключається із валідного часу.']],vibrato:[['line','Радіальна амплітуда: cents.'],['warn','Число в центрі: швидкість, Hz.'],['gap','Тренд не маркується як вібрато.']],spectrum:[['line','Перший промінь: основна гармоніка.'],['warn','Інші промені: відносні partials.'],['gap','Спектр описує тембр, не точність.']]};
      $('legend').replaceChildren(...legends[state.mode].map(([type,label])=>{const li=document.createElement('li'),mark=document.createElement('span'),txt=document.createElement('span');mark.className='legend-mark '+(type==='warn'?'warn':type==='gap'?'gap':'');txt.textContent=label;li.append(mark,txt);return li;}));
    }
    function renderPlotOnly() { if(state.mode==='history')drawHistory();else if(state.mode==='wave')drawWave();else if(state.mode==='hold')drawHold();else if(state.mode==='vibrato')drawVibrato();else drawSpectrum(); }
    function render() { renderModeText();renderSubmodes();renderSettings();renderPlotOnly(); }
    document.querySelectorAll('.mode-tab').forEach(btn=>btn.addEventListener('click',()=>{state.mode=btn.dataset.mode;if(state.mode==='history'&&!submodes.history.some(x=>x.id===state.submode))state.submode='line';if(state.mode==='wave'&&!submodes.wave.some(x=>x.id===state.submode))state.submode='polar';render();}));
    $('mode-tabs').addEventListener('keydown',e=>{if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;e.preventDefault();const tabs=[...document.querySelectorAll('.mode-tab')],current=tabs.findIndex(t=>t.dataset.mode===state.mode);const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(current+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].click();tabs[next].focus();});
    $('scenario-select').addEventListener('change',e=>{state.scenario=e.target.value;render();});
    const settingsDetails=document.querySelector('.settings');if(window.matchMedia('(max-width: 700px)').matches)settingsDetails.open=false;
    render();
  })();
