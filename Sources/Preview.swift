import AppKit
import WebKit
extension RanchDiary {
    func runPreview() {
        guard let dir=previewFolder else { return }
        let example=Schedule(automatic:true,typical:600,minimum:1170,flexible:true)
        change { $0.schedule=example;$0.weekdaysOnly=true;$0.morning=true;return true }
        let center=DistributedNotificationCenter.default()
        center.postNotificationName(unlockName,object:nil,userInfo:nil,deliverImmediately:true)
        Task { @MainActor in
            do {
                try await Task.sleep(for:.seconds(1))
                guard ledger.book.days[current.key]?.automatic==true else {print("No unlock received");exit(3)}
                sampleDate=sampleDate!.addingTimeInterval(60*30)
                center.postNotificationName(unlockName,object:nil,userInfo:nil,deliverImmediately:true)
                try await Task.sleep(for:.milliseconds(250))
                guard ledger.book.days[current.key]?.start==577 else {exit(4)}
                print("PASS distributed test unlock, duplicate ignored")
                let strip=NSImage(size:NSSize(width:450,height:58))
                strip.lockFocus()
                for (row,mode) in [NSAppearance.Name.darkAqua,.aqua].enumerated() {
                    NSAppearance(named:mode)!.performAsCurrentDrawingAppearance {
                        (row==0 ? NSColor(white:0.2,alpha:1) : NSColor(white:0.93,alpha:1)).setFill()
                        let y=CGFloat(row*29)
                        NSRect(x:0,y:y,width:450,height:29).fill()
                        for (i,text) in ["距下班 05:24:28","距下班 02:00:00","已超时 00:12:35"].enumerated() {
                            let img=Self.menuText(text,progress:[1-19468.0/28800,0.75,1][i])
                            img.draw(at:NSPoint(x:CGFloat(i*150)+round((150-img.size.width)/2),y:y+round((29-img.size.height)/2)),from:.zero,operation:.sourceOver,fraction:1)
                        }
                    }
                }
                strip.unlockFocus()
                try NSBitmapImageRep(data:strip.tiffRepresentation!)!.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent("menu.png"))
                let beforeCountdown=sampleDate!
                sampleDate=beforeCountdown.addingTimeInterval(60)
                tick()
                let startText=try await web.evaluateJavaScript("document.getElementById('remaining').textContent")
                guard startText as? String == "距午休 01:52:00" else {exit(10)}
                sampleDate=sampleDate!.addingTimeInterval(1)
                tick()
                let synced=try await web.evaluateJavaScript("state.countdown==='距午休 01:51:59' && $('remaining').textContent===state.countdown && $('hint').hidden && !$('hint').textContent && $('worked').textContent==='已工作 0 小时 31 分'")
                guard synced as? Bool == true else {exit(11)}
                print("PASS 31 minutes worked, countdown and hidden footer")
                sampleDate=beforeCountdown.addingTimeInterval(60*324)
                refresh()
                for (page,script) in [("today","select('today')"),("month","select('month')"),("settings","select('settings')"),("edit","select('today');edit(state.key)"),("plan","resetPanel();select('settings');$('openPlan').click()")] {
                    _ = try await web.evaluateJavaScript(script+";true")
                    try await Task.sleep(for:.milliseconds(390))
                    let result=try await web.evaluateJavaScript("[ready,document.body.scrollHeight,innerHeight,document.body.scrollWidth].join(',')")
                    print(page,result ?? "?")
                    if page=="settings" || page=="plan" {
                        guard try await web.evaluateJavaScript("innerHeight>0 && document.body.scrollWidth<=innerWidth && !$('night') && !document.querySelector('[data-dog]')") as? Bool == true else {exit(15)}
                    }
                    let image=try await web.takeSnapshot(configuration:nil)
                    let bytes=NSBitmapImageRep(data:image.tiffRepresentation!)!.representation(using:.png,properties:[:])!
                    try bytes.write(to:dir.appendingPathComponent(page+".png"))
                }
                // Exercise real calendar clicks and WebKit-to-ledger saves on the isolated book.
                func check(_ script:String) async throws {
                    let passed=try await web.evaluateJavaScript(script)
                    guard passed as? Bool == true else {
                        let dimensions=try await web.evaluateJavaScript("[innerHeight,document.body.scrollHeight,window.scrollY].join(',')")
                        print("FAIL",script,dimensions ?? "?");exit(12)
                    }
                }
                func capture(_ name:String) async throws {
                    try await Task.sleep(for:.milliseconds(160))
                    let snap=try await web.takeSnapshot(configuration:nil)
                    try NSBitmapImageRep(data:snap.tiffRepresentation!)!.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent(name+".png"))
                }
                try await check("""
                resetPanel();select('today');
                (()=>{
                 const c=$('meadow'),r=c.getBoundingClientRect();
                 if(c.getAttribute('aria-label').includes('牲口棚'))return false;
                 // Hidden preview windows may throttle animation frames. Step the actual loop deterministically.
                 render({...state,visible:false});
                 const random=Math.random,raf=window.requestAnimationFrame;
                 let step;
                 try{
                  window.requestAnimationFrame=f=>{step=f;return 0};
                  render({...state,reduce:false,visible:true});
                  Math.random=()=>.1;
                  c.dispatchEvent(new MouseEvent('click',{clientX:r.left+139*r.width/194,clientY:r.top+76*r.height/96}));
                  for(const t of [100,200,300])step(t);
                  window.dashPreview=()=>{
                   try{
                    window.requestAnimationFrame=f=>{step=f;return 0};
                    for(const t of [400,500,600])step(t);
                   }finally{window.requestAnimationFrame=raf}
                  }
                 }finally{Math.random=random;window.requestAnimationFrame=raf}
                 return true
                })()
                """)
                try await Task.sleep(for:.milliseconds(55))
                try await capture("peek")
                try await check("dashPreview();delete window.dashPreview;true")
                try await capture("dash")
                try await check("render({...state,visible:false});true")
                let dayPreview=sampleDate!
                try await check("resetPanel();select('today');true")
                sampleDate=Calendar.current.date(bySettingHour:19,minute:6,second:59,of:dayPreview)!
                for expected in ["距下班 00:00:01","已超时 00:00:00","已超时 00:00:01"] {
                    tick()
                    try await check("state.countdown==='\(expected)' && $('remaining').textContent===state.countdown")
                    sampleDate=sampleDate!.addingTimeInterval(1)
                }
                sampleDate=sampleDate!.addingTimeInterval(753)
                tick()
                try await check("$('remaining').textContent==='已超时 00:12:35'")
                try await capture("overtime")
                sampleDate=dayPreview
                tick()
                print("PASS overtime at departure, per-second updates and catch-up after sleep")
                try await check("""
                  resetPanel();select('month');
                  window.dayButton=n=>document.querySelector('[data-date="2026-12-'+n+'"]');
                  dayButton(16).querySelector('i.missing')!=null && dayButton(24).querySelector('i.pending')!=null &&
                  dayButton(25).disabled && !dayButton(25).querySelector('i') &&
                  !dayButton(19).querySelector('i') && dayButton(20).classList.contains('rest') &&
                  dayMark('2026-12-19',{start:600,end:1170},state.key)[0]==='met' &&
                  lateMinutes('2026-12-19',633,{...state.plan,flexible:false})===0
                """)
                try await check("dayButton(16).click();$('editor').open && !$('a').value && !$('z').value")
                try await capture("backfill")
                try await check("$('a').value='0930';$('edit').requestSubmit();$('editor').open && !!$('validation').textContent")
                try await check("$('a').blur();$('z').value='19:00';editFeedback();$('a').value==='09:30' && $('detail').textContent.includes('已达标')")
                try await capture("filled")
                try await check("$('edit').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(200))
                try await check("!$('editor').open && !!dayButton(16).querySelector('i.met') && $('summary').textContent.includes('8h 00m')")
                try await check("dayButton(16).click();$('a').value==='09:30' && $('z').value==='19:00'")
                try await check("$('z').value='1815';$('edit').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(200))
                try await check("!!dayButton(16).querySelector('i.pending') && $('summary').textContent.includes('7h 15m')")
                try await check("dayButton(16).click();$('z').value='1930';$('edit').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("$('notice').hidden=true;!!dayButton(16).querySelector('i.met') && $('summary').textContent.includes('8h 30m')")
                let reopened=try Ledger(dir.appendingPathComponent("records.json"))
                guard reopened.book.days["2026-12-16"] == Shift(start:570,end:1170,automatic:false,schedule:example) else {exit(13)}
                try await capture("calendar")
                try await check("month='2026-08';calendar();document.body.scrollHeight<=innerHeight && document.querySelector('.legend').getBoundingClientRect().bottom<=innerHeight && !$('copy') && !document.querySelector('.editTip')")
                try await check("!$('summaryAverage').textContent.includes('NaN') && $('summaryAverage').textContent==='—' && !$('chartEmpty').hidden")
                try await check("month=state.key.slice(0,7);calendar();dayButton(15).click();$('a').value='1000';$('z').value='0100';editFeedback();$('detail').textContent.includes('跨夜') && $('detail').textContent.includes('13 小时 30 分')")
                try await check("$('edit').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(260))
                try await check("state.book.days['2026-12-15'].end===1500 && state.book.days['2026-12-16'].start===570 && state.book.days['2026-12-16'].end===1170 && $('summaryAverage').textContent==='11h 00m' && $('summaryTotal').textContent==='22h 00m'")
                try await check("$('summary').click();$('statsDialog').open && !$('statsNight') && !$('statsUnlock') && $('lateStats').hidden && $('statsEnd').textContent==='22:15' && $('statsExtra').textContent==='6 小时' && $('statsRate').textContent.startsWith('100%')")
                try await check("$('closeStats').click();dayButton(15).click();$('z').value==='01:00'")
                try await check("$('remove').click();$('yes').click();true")
                try await Task.sleep(for:.milliseconds(240))
                try await check("!state.book.days['2026-12-15'] && $('summaryAverage').textContent==='8h 30m'")
                try await check("""
                   window.realBook=state.book;state.book={...state.book,days:{...state.book.days}};
                   for (const i of [1,2,3,4,7,8,9,10,11,14,15,17,18,21,22,23]) {
                     let start=548+i*37%84, extra=i===10?325:i===21?315:i*43%144-32;
                     state.book.days['2026-12-'+pad(i)]={start,end:start+570+extra,automatic:i%4!==0}
                   }
                   state.book.days['2026-11-30']={start:600,end:1500};
                   calendar();$('notice').hidden=true;
                   monthlyStats(month).count===17 && monthlyStats('2026-11').total===810 && monthlyStats(month).entries.filter(e=>e.end>=1440).length===2 && $('lateLegend').querySelector('i.late').offsetWidth>0
                """)
                try await check("""
                   const fixed={...state.plan,flexible:false};
                   window.fixtureDays=state.book.days;
                   state.book.days={...fixtureDays,
                    '2026-12-01':{start:600,end:1170,schedule:fixed},
                    '2026-12-02':{start:633,end:1203,schedule:fixed},
                    '2026-12-04':{start:612,end:1170,schedule:fixed},
                    '2026-12-09':{start:633,end:1203,schedule:state.plan},
                    '2026-12-14':{start:601,schedule:fixed},
                    '2026-12-24':{start:605,schedule:fixed}};
                   calendar();
                   !$('lateLegend').hidden && !$('lateStats').hidden && !dayButton('01').querySelector('.late') &&
                   !dayButton('09').querySelector('.late') && dayButton('02').title.includes('迟到 33 分钟') &&
                   !!dayButton('02').querySelector('.met + .late') && !!dayButton('04').querySelector('.pending + .late') &&
                   !!dayButton(14).querySelector('.missing + .late') && !!dayButton(24).querySelector('.pending + .late') &&
                   $('lateDays').textContent==='4 天' && $('lateTotal').textContent==='51 分钟' &&
                   $('dailyChart').querySelectorAll('[data-late]').length===4
                """)
                try await capture("fixedMonth")
                try await check("$('summary').click();$('statsDialog').scrollHeight<=$('statsDialog').clientHeight")
                try await capture("fixedStats")
                try await check("$('closeStats').click();dayButton('02').click();$('detail').textContent.includes('迟到 33 分钟')")
                try await check("$('a').value='1000';editFeedback();!$('detail').textContent.includes('迟到')")
                try await check("$('cancel').click();state.book.days=fixtureDays;calendar();$('lateStats').hidden && $('lateLegend').querySelector('i.late').offsetWidth>0 && !$('calendar').querySelector('.late')")
                print("PASS fixed and flexible lateness, on time, incomplete days, late totals, editor and marker reset")
                try await capture("monthly")
                try await check("$('summary').click();$('statsDialog').scrollHeight<=$('statsDialog').clientHeight && $('dailyChart').children.length===31")
                try await capture("stats")
                try await check("$('closeStats').click();state.book=window.realBook;calendar();true")
                print("PASS monthly summary, missing days, overnight edit, following day, average, removal and month boundary")
                try await check("month=state.key.slice(0,7);calendar();true")
                print("PASS calendar colors, manual backfill, edits, six weeks and persistence")
                try await check("select('settings');true")
                try await Task.sleep(for:.milliseconds(200))
                previewHeightLimit=460
                fitPanel()
                try await Task.sleep(for:.milliseconds(170))
                try await check("window.scrollTo(0,document.body.scrollHeight);innerHeight===460 && document.body.scrollHeight>innerHeight")
                try await Task.sleep(for:.milliseconds(180))
                try await check("""
                  window.scrollY>0 && !$('designCredit').offsetHeight && !$('version').offsetHeight &&
                  !$('checkUpdate') && $('quit').getBoundingClientRect().bottom<=innerHeight &&
                  document.querySelector('header').getBoundingClientRect().top>=0
                """)
                try await capture("small")
                let menu=statusMenu()
                guard menu.items.first?.title=="牛马日记 v"+Releases.current,
                      menu.item(withTitle:"Designed by CB") != nil else {exit(16)}
                func choose(_ title:String) {
                    let index=menu.indexOfItem(withTitle:title)
                    guard index >= 0 else {print("FAIL missing menu item",title);exit(16)}
                    menu.performActionForItem(at:index)
                }
                choose("检查更新…")
                try await check("$('updates').open && $('updateInfo').textContent.includes('正在检查')")
                try await check("updateResult('已是最新版本');$('dismissUpdate').click();!$('updates').open && $('updateInfo').textContent.includes(state.version)")
                for (name,title) in [("Reward","打赏作者"),("Contact","联系作者")] {
                    choose(title+"…")
                    try await check("$('authorDialog').open && $('authorTitle').textContent==='\(title)' && $('authorDialog').dataset.kind==='\(name.lowercased())'")
                    try await Task.sleep(for:.milliseconds(160))
                    try await check("!$('authorCode').hidden && $('authorCode').naturalWidth>0 && $('authorDialog').scrollWidth===$('authorDialog').clientWidth")
                    try await capture("author"+name)
                    try await check("$('closeAuthor').click();!$('authorDialog').open")
                }
                print("PASS status menu version, updates and author QR dialogs")
                previewHeightLimit=nil
                try await check("window.scrollTo(0,0);true")
                fitPanel()
                try await Task.sleep(for:.milliseconds(180))
                print("PASS compact display scroll, sticky tabs and adaptive height")
                try await check("select('settings');!$('planForm').contains($('unlockFrom')) && !$('planForm').contains($('remind')) && $('autoHint').textContent.includes('09:30–10:30') && $('remindHint').textContent.includes('10:31')")
                try await check("$('login').closest('section')===$('weather').closest('section') && $('login').closest('section').previousElementSibling.textContent==='系统设置'")
                try await check("$('openLAN').click();$('lanDialog').open && !$('lanIntro').hidden && $('lanSetup').hidden")
                try await capture("lan")
                let demoQR=Self.pairQR("https://niuma-diary.local:38437")
                try await check("""
                window.demoLAN={enabled:'1',status:'已开启',origin:'https://niuma-diary.local:38437',code:'',qr:'\(demoQR)'};
                displayLAN(window.demoLAN);
                window.pinBounds=()=>['lanPin','lanCode','closeLAN'].map(id=>JSON.stringify($(id).getBoundingClientRect())).join();
                window.beforePin=pinBounds();
                document.querySelectorAll('.lanGuide li').length===4 && !$('lanPrint') && !document.querySelector('#lanSteps select') &&
                $('lanPin').childElementCount===4 && !$('lanPin').textContent &&
                $('lanDialog').scrollWidth<=$('lanDialog').clientWidth &&
                $('closeLAN').getBoundingClientRect().top-$('lanCode').getBoundingClientRect().bottom>=28
                """)
                try await check("$('cancelLAN').hidden && !$('closeLAN').hidden && $('lanSummary').textContent.includes('待配对')")
                try await capture("lanSetup")
                try await check("$('closeLAN').click();!$('lanDialog').open && $('lanSummary').textContent.includes('待配对')")
                try await check("$('lanDialog').showModal();displayLAN({...demoLAN,status:'等待局域网连接'});$('lanCode').disabled && $('lanSummary').textContent.includes('等待网络')")
                try await check("displayLAN({enabled:'1',origin:'',status:'正在重连…'});$('lanSummary').textContent.includes('重连') && $('lanStart').textContent==='重试'")
                try await check("displayLAN(demoLAN);!$('lanCode').disabled && $('lanSummary').textContent.includes('待配对')")
                try await check("displayLAN({...demoLAN,code:'0528'});$('lanPin').textContent==='0528' && pinBounds()===beforePin")
                try await capture("lanCode")
                try await check("displayLAN(demoLAN);!$('lanPin').textContent && pinBounds()===beforePin")
                try await check("displayLAN({...demoLAN,paired:'1',last:'最近同步 12 月 25 日 18:05'});$('lanSteps').hidden && !$('lanPaired').hidden && $('cancelLAN').hidden && !$('lanForget').hidden && $('lanForget').parentNode===$('lanTitle').parentNode && $('lanStart').hidden && !$('closeLAN').hidden && $('closeLAN').textContent==='完成'")
                try await capture("lanPaired")
                try await check("displayLAN({...demoLAN,paired:'1',status:'正在重连…'});$('lanSummary').textContent.includes('重连') && $('lanSteps').hidden && !$('lanForget').hidden")
                try await check("displayLAN({...demoLAN,paired:'1'});$('lanSummary').textContent.includes('已配对')")
                try await check("$('lanForget').click();$('confirm').open")
                try await check("$('no').click();$('lanDialog').open && !$('confirm').open")
                try await check("$('closeLAN').click();!$('lanDialog').open && $('lanSummary').textContent.includes('已配对')")
                try await check("displayLAN({status:'未开启',origin:'',code:''});$('lanSetup').hidden && $('closeLAN').hidden && $('lanForget').hidden && !$('lanStart').hidden")
                print("PASS four-digit PIN, close while awaiting pairing, reconnect, completion and unpair confirmation")
                try await check("$('editWeek').click();$('weekDialog').open && draftDays.length===5 && $('weekSummary').textContent.includes('双休')")
                try await capture("week")
                try await check("$('weekPresets').children[1].click();draftDays.length===6 && draftDays.includes(7) && !draftDays.includes(1)")
                try await check("$('weekDays').children[6].click();$('weekDays').children[2].click();$('weekForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("!$('weekDialog').open && $('weekSummary').textContent.includes('周三休') && !isWorkday('2026-12-23') && isWorkday('2026-12-20')")
                try await check("$('editWeek').click();$('weekPresets').lastElementChild.click();draftDays.length===7")
                try await check("for(const button of $('weekDays').children)button.click();$('saveWeek').disabled")
                try await check("$('closeWeek').click();$('editWeek').click();draftDays.length===6 && !draftDays.includes(4)")
                try await check("$('weekPresets').firstElementChild.click();$('weekForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("$('notice').hidden=true;state.workdays.length===5 && !isWorkday('2026-12-20')")
                print("PASS workday presets, custom day off, cancellation, weekend calendar and system settings")
                try await check("$('editWindow').click();$('personalDialog').open && !$('personalDialog').contains($('remind')) && !$('personalDialog').textContent.includes('提醒') && $('followTime').checked && $('unlockTo').disabled && $('personalHint').offsetHeight===0")
                try await capture("personal")
                try await check("$('followTime').click();$('unlockFrom').value='09:10';$('unlockTo').value='09:00';readTiming();$('saveTiming').disabled")
                try await check("$('unlockTo').value='10:45';$('personalForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("!$('personalDialog').open && state.timing.delay===1 && $('autoHint').textContent.includes('09:10–10:45') && state.plan.typical===600")
                try await check("$('notice').hidden=true;$('editReminder').click();$('reminderDialog').open && !$('reminderDialog').contains($('unlockFrom')) && $('remind').value==='10:46' && $('reminderError').offsetHeight===0 && $('nextCheckout').textContent==='下个工作日' && $('checkoutReminder').value==='09:10' && !$('checkoutReminder').disabled && $('reminderDialog').scrollWidth<=$('reminderDialog').clientWidth")
                try await check("$('checkoutReminder').value='24:00';readReminder();$('saveReminder').disabled")
                try await check("$('checkoutReminder').value='';readReminder();$('saveReminder').disabled")
                try await check("$('checkoutReminder').value='0845';$('checkoutReminder').focus();$('checkoutReminder').blur();$('checkoutReminder').value==='08:45' && !$('saveReminder').disabled")
                try await check("$('closeReminder').click();$('editReminder').click();$('checkoutReminder').value==='09:10'")
                try await check("$('remind').value='10:45';readReminder();$('saveReminder').disabled")
                try await check("$('remind').value='10:50';$('checkoutReminder').value='08:45';$('reminderForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("!$('reminderDialog').open && state.timing.checkoutReminder===525 && state.timing.delay===5 && state.timing.from===550 && state.timing.to===645")
                try await check("$('editWindow').click();$('resetTiming').click();$('personalForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("state.timing.follow && state.timing.to===630 && state.timing.delay===5")
                try await check("$('editReminder').click();$('resetReminder').click();$('reminderForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("state.timing.follow && state.timing.to===630 && state.timing.delay===1")
                try await check("$('notice').hidden=true;$('editReminder').click();$('checkoutReminder').value==='08:45' && $('remind').value==='10:31' && $('remindHint').textContent.includes('08:45')")
                try await capture("reminder")
                try await check("$('closeReminder').click();true")
                print("PASS independent checkout reminder time, validation, cancel and unlock window changes")
                try await check("openMissingCheckout('2026-12-24');$('editor').open && $('a').value==='09:37' && !$('z').value && document.activeElement===$('z')")
                try await check("$('cancel').click();select('settings');true")
                print("PASS personal timing, overlap guard, reset and direct checkout repair")
                try await check("select('settings');$('openCity').click();$('cityDialog').open")
                try await capture("cities")
                try await check("$('cityList').children[1].click();true")
                try await Task.sleep(for:.milliseconds(180))
                try await check("state.city.name==='广州' && !$('cityDialog').open")
                try await check("$('openPlan').click();$('typical').value='09:00';$('minimum').value='17:00';$('lunchFrom').value='11:30';$('lunchTo').value='12:30';readPlan().hours===420")
                try await check("!$('directMode') && !$('calcMode') && !$('rollover') && !$('late') && $('flexible').checked && $('planDialog').scrollWidth <= $('planDialog').clientWidth && !$('estimate') && !$('flexHelp') && $('planError').offsetHeight===0 && earliestEnd(577,readPlan())===1057")
                try await check("$('minimum').value='08:00';readPlan();$('commitPlan').disabled && $('planError').offsetHeight>0")
                try await check("$('minimum').value='17:00';readPlan();!$('commitPlan').disabled && $('planError').offsetHeight===0")
                try await capture("automatic")
                try await check("$('planForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("state.plan.automatic && state.timing.from===510 && state.timing.to===570 && state.earliest===1057 && !$('planDialog').open && !!dayButton(16).querySelector('i.met')")
                guard ledger.book.rules.goal==420 else {exit(14)}
                try await check("$('openPlan').click();$('flexible').click();readPlan().flexible===false && $('planError').offsetHeight===0 && earliestEnd(577,readPlan())===1020")
                try await capture("fixed")
                try await check("$('planForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("state.plan.flexible===false && state.earliest===1020 && $('end').textContent==='17:00' && dayMark(state.key,{start:577,end:1020},state.key)[0]==='pending' && dayMark(state.key,{start:540,end:1020},state.key)[0]==='met'")
                try await check("select('month');!!dayButton(24).querySelector('.late') && $('lateDays').textContent==='1 天' && $('lateTotal').textContent==='37 分钟'")
                try await check("select('settings');true")
                print("PASS compact schedule, invalid input, fixed departure and monthly net hours")
                try await check("$('openPlan').click();!$('resetPlan') && $('planForm').querySelectorAll('button').length===2")
                try await check("$('minimum').value='19:30';$('closePlan').click();$('openPlan').click();$('minimum').value==='17:00' && !$('flexible').checked")
                try await check("$('minimum').value='18:30';$('lunchFrom').value='12:00';$('lunchTo').value='13:30';$('flexible').click();$('planForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("state.earliest===1147 && !$('planDialog').open")
                try await check("select('month');$('lateStats').hidden && !dayButton(24).querySelector('.late')")
                print("PASS custom company, automatic target, weather city and schedule cancellation")
                _ = try await web.evaluateJavaScript("select('today');$('punch').click(); $('yes').click();true")
                try await Task.sleep(for:.milliseconds(300))
                guard ledger.book.days[current.key]?.end == current.minute else {exit(5)}
                _ = try await web.evaluateJavaScript("edit(state.key);$('a').value='09:35';$('edit').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(300))
                guard ledger.book.days[current.key]?.start==575 && ledger.book.days[current.key]?.automatic==false else {exit(6)}
                print("PASS early checkout confirmation + edited time via WebKit")
                let original=sampleDate!
                for (name,offset) in [("rest",0),("meal",-208),("lunch",-180),("morning",-280)] {
                    sampleDate=original.addingTimeInterval(Double(offset*60))
                    if name=="rest" {
                        sampleDate=original.addingTimeInterval(226*60)
                        change { book in book.days[self.current.key]?.end=self.current.minute;return true }
                    }
                    if name=="meal" {
                        change { book in book.days[self.current.key]?.end=nil;return true }
                    }
                    refresh()
                    _ = try await web.evaluateJavaScript("resetPanel();true")
                    try await Task.sleep(for:.milliseconds(420))
                    if name=="meal" {try await check("$('meadow').getAttribute('aria-label').includes('吃饭') && state.countdown.includes('午休剩余')")}
                    if name=="lunch" {try await check("$('meadow').getAttribute('aria-label').includes('午睡')")}
                    try await capture(name)
                    if name=="rest" {
                        try await check("""
                        $('hint').textContent==='今天辛苦了，明天见' &&
                        farewell(6,[2,3,4,5,6,7])==='明天见' &&
                        farewell(7,[2,3,4,5,6,7])==='下周见' &&
                        farewell(1,weekOrder)==='明天见' &&
                        farewell(3,[2,3,5,6])==='周四见' &&
                        farewell(5,[5])==='下周见'
                        """)
                        try await check("""
                        (()=>{const key='2026-12-25';
                         render({...state,key,weekday:6,workdays:[2,3,4,5,6],book:{...state.book,days:{[key]:state.book.days[state.key]}}});
                         return !$('hint').hidden && $('hint').textContent==='今天辛苦了，下周见'
                        })()
                        """)
                        try await capture("friday")
                        print("PASS next-workday farewell on Friday, single rest day, no rest and custom schedules")
                    }
                }
                // Deterministic weather fixtures go through the same native-to-WebKit
                // path as the live forecast. Preview mode never contacts the service.
                let cases:[(String,Int,Double,Double,Double,Double,String)] = [
                    ("mild",0,22,6,0,4,"晴 22°"), ("hot",0,36,6,0,4,"晴 36°"),
                    ("cool",3,14.4,88,0,20,"阴 14°"), ("fog",45,9,76,0,2,"雾 9°"),
                    ("rain",65,19,98,1.6,25,"大雨 19°"), ("snow",75,-6,98,1,10,"大雪 -6°"),
                    ("frost",0,-4,6,0,4,"晴 -4°"), ("storm",95,26,100,2,35,"雷雨 26°")
                ]
                for (name,code,temp,cover,mm,wind,label) in cases {
                    let seconds=sampleDate!.timeIntervalSince1970
                    sampleWeather=CityWeather(current:.init(time:seconds,weather_code:code,cloud_cover:cover,precipitation:mm,wind_speed_10m:wind,temperature_2m:temp),daily:.init(sunrise:[seconds-3*3600],sunset:[seconds+8*3600]))
                    refresh()
                    try await check("$('weatherLabel').textContent.endsWith('\(label)') && $('meadow').getAttribute('aria-label').includes('\(label)')")
                    try await capture(name)
                }
                sampleWeather=nil
                refresh()
                try await check("!$('weatherLabel').textContent.includes('°')")
                print("PASS hot, cool, rain, fog, snow, frost, storm, offline weather")
                sampleDate=original
                sampleDate=sampleDate!.addingTimeInterval(86400)
                refresh()
                _ = try await web.evaluateJavaScript("resetPanel();true")
                try await Task.sleep(for:.milliseconds(380))
                try await check("$('meadow').getAttribute('aria-label').includes('棚里散步')")
                let empty=try await web.takeSnapshot(configuration:nil)
                try NSBitmapImageRep(data:empty.tiffRepresentation!)!.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent("empty.png"))
                _ = try await web.evaluateJavaScript("$('punch').click();true")
                try await Task.sleep(for:.milliseconds(320))
                guard ledger.book.days[current.key]?.automatic==false else {exit(7)}
                try await check("!$('meadow').getAttribute('aria-label').includes('牲口棚')")
                print("PASS barn before check-in, grass after automatic and manual check-in")
                var sample=Book()
                sample.days=["2026-12-01":Shift(start:600,end:1500,automatic:true,schedule:.standard),
                             "2026-12-02":Shift(start:540,end:1110),
                             "2026-12-16":Shift(start:480,end:1120),
                             "2026-12-40":Shift(start:600,end:900)]
                try JSONEncoder().encode(sample).write(to:dir.appendingPathComponent("sample.json"))
                try await check("select('settings');$('files').textContent==='打卡数据' && $('importData').textContent==='数据导入' && $('files').offsetTop===$('importData').offsetTop && $('quit').getBoundingClientRect().right<=innerWidth")
                try await check("$('importData').click();true")
                try await Task.sleep(for:.milliseconds(200))
                try await check("$('importDialog').open && $('addCount').textContent==='2 天' && $('skipCount').textContent==='1 天' && $('badCount').textContent==='1 天'")
                try await capture("import")
                try await check("$('cancelImport').click();true")
                try await Task.sleep(for:.milliseconds(190))
                guard ledger.book.days["2026-12-01"]==nil && pendingImport==nil else {exit(16)}
                try await check("$('importData').click();true")
                try await Task.sleep(for:.milliseconds(200))
                try await check("$('confirmImport').click();true")
                try await Task.sleep(for:.milliseconds(250))
                let savedBook=try Ledger(dir.appendingPathComponent("records.json")).book
                guard savedBook.days["2026-12-01"]?.end==1500 && savedBook.days["2026-12-16"]?.start==570 && savedBook.city?.name=="广州" else {exit(17)}
                try await check("select('month');dayButton('01').querySelector('i.met')!==null && monthlyStats(month).entries.filter(e=>e.end>=1440).length===1")
                try await check("select('settings');$('importData').click();true")
                try await Task.sleep(for:.milliseconds(200))
                try await check("$('importDialog').open && $('confirmImport').hidden && $('skipCount').textContent==='3 天'")
                print("PASS settings, import preview, cancel, merge, persistence, overnight stats and duplicate import")
                change { $0.edit(current.key,540,nil,now:current) }
                try await Task.sleep(for:.milliseconds(200))
                try await check("resetPanel();$('notice').hidden=true;$('leaveToday').click();$('editor').open && $('leaveChoices').children.length===4")
                try await check("$('leaveChoices').children[2].click();$('leaveHelp').textContent.includes('12:00') && $('editor').scrollWidth<=$('editor').clientWidth")
                try await capture("leave")
                try await check("$('edit').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(240))
                try await check("!$('editor').open && state.book.days[state.key].leave==='afternoon' && state.earliest===720")
                try await check("$('leaveToday').click();$('leaveChoices').children[3].click();$('edit').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(240))
                try await check("$('notice').hidden=true;!$('editor').open && $('remaining').textContent==='正常出勤' && !$('stagesRow').offsetHeight && !state.countdown")
                try await capture("full")
                try await check("select('month');dayButton('07').click();$('leaveChoices').children[3].click();$('punchTimes').hidden && !$('a').value")
                try await check("$('edit').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(240))
                try await check("!!dayButton('07').querySelector('i.met') && state.book.days['2026-12-07'].start==null && monthlyStats(month).fullDays>=2")
                try await check("dayButton('08').click();$('leaveChoices').children[2].click();$('a').value='0900';$('z').value='1159';editFeedback();$('detail').textContent.includes('未达标')")
                try await check("$('z').value='1200';editFeedback();$('notice').hidden=true;$('detail').textContent.includes('已达标')")
                try await capture("half")
                try await check("$('edit').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(250))
                try await check("$('notice').hidden=true;!!dayButton('08').querySelector('i.met') && dayButton('08').dataset.leave==='假'")
                try await capture("leaveMonth")
                try await check("dayButton('07').click();$('leaveChoices').children[0].click();$('edit').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(240))
                try await check("!state.book.days['2026-12-07'] && !!dayButton('07').querySelector('i.missing')")
                print("PASS leave today, half day boundaries, full day without punches, calendar, undo")
                print(dir.path)
                exit(0)
            } catch {print(error);exit(1)}
        }
    }
}
