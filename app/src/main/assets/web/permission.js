/* V30 setup geometry; Android supplies real grants and confirmation state. */
(()=>{
 const panel=document.getElementById('detailDialog'),content=document.getElementById('detailContent');let state=null,closing=false,expectedClose=0;
 const esc=value=>escapeText(String(value??'')),icon=name=>`<i class="fa-solid fa-${name}" aria-hidden="true"></i>`;
 const action=value=>{if(window.LedgerNative)window.LedgerNative.setupAction(value);else if(value==='close')close(false)};
 const button=(id,text,value='open',secondary=false)=>`<button id="${id}" class="${secondary?'system-secondary':'primary permission-cta'}" data-setup-action="${value}">${text}</button>`;
 const link=(text,value)=>`<button class="flow-back" data-setup-action="${value}">${text}</button>`;
 const note=text=>`<div class="system-note">${icon('circle-info')}<span>${text}</span></div>`;
 const hero=(ic,title,desc)=>`<div class="system-hero"><div class="system-hero-icon">${icon(ic)}</div><h2 id="setup-title">${title}</h2><p>${desc}</p></div>`;
 const progress=step=>`<div class="flow-progress" aria-label="设置进度">${['识别授权','开始使用'].map((label,index)=>{const i=index+1;return `<span class="${i<step?'done':i===step?'active':''}"><b>${i<step?'✓':i}</b>${label}</span>`}).join('<i></i>')}</div>`;
 const hint=key=>state.guide?.[key]?`<div class="system-note" data-permission-hint="${key}">${icon('circle-info')}<span>${esc(state.guide[key])}</span></div>`:'';
 const closeButton='<button class="sms-sheet-close" aria-label="关闭设置引导" data-setup-action="close">×</button>';
 function close(tell=true){if(tell)action('close');closing=true;if(panel.open){expectedClose++;panel.close();}document.body.classList.remove('permission-open');document.querySelector('.workspace').removeAttribute('aria-hidden');closing=false;state=null}
 function accessibility(){
  const connecting=state.next==='connection';
  return `${hero('mobile-screen-button','开启页面识别',connecting?'授权已完成，连接后自动开启识别':'只需这项授权，返回后自动开启'+esc(state.target))}
   <div class="flow-system-steps"><b>在系统里开启「花有谱」</b>${['找到花有谱','打开页面识别服务','按系统提示允许并返回'].map((t,i)=>`<p><em>${i+1}</em>${t}</p>`).join('')}<small>电池、自启动等后台选项可以以后再设置</small></div>
   <p class="flow-tiny center">只识别已开启的应用，截图与账本保存在本机。</p>
   ${button('setup-primary',connecting?'查看页面识别设置':'去开启页面识别')}
   ${button('setup-check','稍后设置，先记账','close',true)}
   <details class="setup-help"><summary>找不到开关，或提示受限？</summary>${hint('accessibility')}<button class="system-help" data-setup-action="restricted">${icon('shield-halved')}<span><b>解除系统限制</b><small>仅在开关灰色或提示受限时需要</small></span>›</button>${link('重新检查授权','check')}</details>`
 }

 function restricted(){return `${hero('shield-halved','先解除系统限制','按当前系统提示解除开启限制')}<div class="restriction-steps">${[['进入花有谱的应用信息','点击下方按钮前往'],[state.guide?.sdk>=33?'检查“允许受限设置”':'检查系统提示的权限限制','入口与选项以当前系统为准'],['按系统提示验证后返回','锁屏密码仅在系统页面输入']].map(([t,d],i)=>`<div><em>${i+1}</em><span><b>${t}</b><small>${d}</small></span></div>`).join('')}</div>${hint('restricted')}${note('没有此选项且未受限，可返回继续。')}${button('setup-primary','打开应用信息')}${button('setup-check','已处理，返回识别授权','check',true)}<p class="flow-tiny center">此项由你确认，应用无法自动检测解除结果</p>`}
 const labels={battery:['电池优化','battery-full'],autostart:['应用自启动','rocket'],task_lock:['最近任务加锁','lock']};
 function backgroundDetail(key){if(key==='task_lock')return `<div class="recent-task-art"><div class="recent-phone"><small>最近任务</small><div class="recent-app">${icon('book')}<b>花有谱</b><span>保留后台运行</span></div><span class="recent-lock">${icon('lock')}</span></div></div>${hint('task_lock')}${note('此项无法自动检测。若已取消加锁，请标为待检查，再打开最近任务核对。')}${state.rows.find(r=>r.key===key)?.done?link('已取消设置，标为待检查','reset:'+key):''}`;return `<div class="background-detail"><div class="background-symbol">${icon(labels[key][1])}</div><div>${key==='battery'?`<p>Android 电池优化：${state.batteryExempt?'已允许后台运行':'尚未允许后台运行'}</p>${hint('battery')}<button class="flow-back" data-setup-action="open:battery_oem">打开应用信息 ›</button><small>返回应用后自动更新；厂商省电策略仍需在系统中核对</small>`:`${hint('autostart')}<p>此项无法自动检测，当前开关以系统设置为准。</p><ol><li>打开系统设置，找到花有谱</li><li>检查自启动开关；无此项可跳过</li><li>返回后确认本次检查</li></ol>${state.rows.find(r=>r.key===key)?.done?link('已取消设置，标为待检查','reset:'+key):''}`}</div></div>`}
 function background(){const key=state.focusStep||state.next;return `<div class="system-chips"><span>✓ 页面识别已开启</span><small>后台选项按需设置</small></div><div class="background-heading"><h2 id="setup-title">检查后台运行设置</h2><p>${key==='battery'?'电池状态由系统读取，返回应用后自动更新':key==='autostart'?'检查自启动，帮助更新或重启后恢复识别':'检查最近任务加锁，减少清理后台时被关闭'}</p></div><div class="background-accordion">${state.rows.map((r,i)=>`<section class="background-item ${r.key===key?'expanded':''}"><button class="background-toggle" data-setup-action="view:${r.key}" data-setup-step="${r.key}" aria-expanded="${r.key===key}"><em>${i+1}</em><b>${labels[r.key][0]}</b><span class="background-badge ${r.done?'confirmed':r.skipped?'skipped':''}">${r.key==='battery'?(r.done?'已允许':'待允许'):r.done?'上次已确认':r.skipped?'未确认':'待检查'}</span><span>${r.key===key?'⌃':'›'}</span></button>${r.key===key?backgroundDetail(r.key):''}</section>`).join('')}</div>${note(key==='battery'?'电池优化与厂商后台策略分别检查；暂时无法设置也可继续使用记账':key==='autostart'?'系统没有自启动开关时可以跳过；上次确认不代表当前仍已开启':'点击下方打开最近任务，按本机指引检查加锁选项')}${button('setup-primary',key==='battery'?(state.batteryExempt?'查看电池优化设置':'去允许后台运行'):key==='task_lock'?'打开最近任务':state.guide?.family==='xiaomi'?'打开自启动设置':'打开应用信息')}${button('setup-check',key==='battery'?(state.batteryExempt?'已允许，继续检查':'重新检查权限'):key==='task_lock'?'我已核对，完成检查':'我已核对，下一项','check',true)}${link('暂时跳过，继续','skip')}${state.next?'':link('返回设置汇总','back')}<p class="flow-tiny center">自启动和任务加锁由你确认，应用无法可靠读取其开关</p>`}
 function summary(){
  const done=state.stage==='done',retry=!done&&state.enableAfter;
  const title=done?(state.enableAfter?esc(state.target)+'已开启':'运行设置已检查'):retry?'页面识别已授权':'设置已就绪';
  const description=done?'识别成功直接记账，可随时编辑和删除':retry?'点击下方按钮重试开启识别':'后台选项已检查，可以返回继续记账';
  const sample=state.automatic?['支付成功后，自动记账','在已开启的应用支付成功页停留片刻，然后回到账本核对。']:['打开单笔账单，摇一摇补录','摇动手机即可识别。摇一摇可在「我的」页面单独开启。'];
  return `${hero(done?'check':'list-check',title,description)}
   ${done?`<div class="flow-sample">${icon('mobile-screen-button')}<div><b>${sample[0]}</b><small>${sample[1]}</small></div></div>`:`<div class="recognition-summary"><div>${icon('file-lines')}<span>页面识别服务</span><b>${state.permitted?'已开启':'待开启'}</b></div></div>`}
   ${button('setup-check',done?(state.enableAfter?'开始使用':'完成检查'):retry?'重试开启'+esc(state.target):'完成检查','check')}
   <div class="recognition-summary setup-optional"><button class="background-summary" data-setup-action="view:battery" aria-label="检查后台运行设置">${icon('gear')}<span><strong>后台运行优化 <em>可选</em></strong><small>遇到漏记或后台停止时再设置</small></span>${icon('chevron-right')}</button></div>
   ${done?'':`<p class="flow-tiny center">${state.batteryExempt?'电池已允许后台运行':'电池尚未允许后台运行'}；自启动和任务加锁需手动核对</p>`}`
 }

 function render(data){if(!['closed','core','shake','done'].includes(data.kind)){close();return}if(data.kind==='closed'){close(false);return}if(panel.open&&JSON.stringify(state)===JSON.stringify(data))return;const same=state?.stage===data.stage,scroll=panel.scrollTop,helpOpen=same&&content.querySelector('.setup-help')?.open;state=data;panel.className='sms-sheet system-flow';content.innerHTML=closeButton+(state.guide?`<p id="setup-device" class="setup-device" data-device-family="${esc(state.guide.family)}">${esc(state.guide.device)}</p>`:'')+progress(['background','review','done'].includes(state.stage)?2:1)+(state.stage==='restricted'?restricted():state.stage==='accessibility'?accessibility():state.stage==='background'?background():summary())+`<p id="setupMessage" class="setup-message" role="status">${esc(state.message)}</p>`;if(helpOpen&&content.querySelector('.setup-help'))content.querySelector('.setup-help').open=true;content.querySelectorAll('[data-setup-action]').forEach(b=>b.onclick=()=>action(b.dataset.setupAction));document.body.classList.add('permission-open');document.querySelector('.workspace').setAttribute('aria-hidden','true');if(!panel.open)panel.showModal();panel.scrollTop=same?scroll:0}
 panel.addEventListener('cancel',e=>{e.preventDefault();close()});panel.addEventListener('close',()=>{if(expectedClose){expectedClose--;return}if(!closing&&state)close()});panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right)close()}});
 window.LedgerSetup={render,close,isOpen:()=>panel.open};
})();
