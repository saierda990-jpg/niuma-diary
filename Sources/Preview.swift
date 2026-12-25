import AppKit
import WebKit
extension RanchDiary {
    func runPreview() {
        guard let dir=previewFolder else { return }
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
                        guard try await web.evaluateJavaScript("document.body.scrollHeight<=innerHeight && !$('night') && !document.querySelector('[data-dog]')") as? Bool == true else {exit(15)}
                    }
                    let image=try await web.takeSnapshot(configuration:nil)
                    let bytes=NSBitmapImageRep(data:image.tiffRepresentation!)!.representation(using:.png,properties:[:])!
                    try bytes.write(to:dir.appendingPathComponent(page+".png"))
                }
                // Exercise real calendar clicks and WebKit-to-ledger saves on the isolated book.
                func check(_ script:String) async throws {
                    let passed=try await web.evaluateJavaScript(script)
                    guard passed as? Bool == true else { print("FAIL",script);exit(12) }
                }
                func capture(_ name:String) async throws {
                    try await Task.sleep(for:.milliseconds(160))
                    let snap=try await web.takeSnapshot(configuration:nil)
                    try NSBitmapImageRep(data:snap.tiffRepresentation!)!.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent(name+".png"))
                }
                try await check("""
                  resetPanel();select('month');
                  window.dayButton=n=>document.querySelector('[data-date="2026-12-'+n+'"]');
                  dayButton(16).querySelector('i.missing')!=null && dayButton(24).querySelector('i.pending')!=null &&
                  dayButton(25).disabled && !dayButton(25).querySelector('i')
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
                guard reopened.book.days["2026-12-16"] == Shift(start:570,end:1170,automatic:false) else {exit(13)}
                try await capture("calendar")
                try await check("month='2026-08';calendar();document.body.scrollHeight<=innerHeight && document.querySelector('.legend').getBoundingClientRect().bottom<=innerHeight && !$('copy') && !document.querySelector('.editTip')")
                try await check("month=state.key.slice(0,7);calendar();true")
                print("PASS calendar colors, manual backfill, edits, six weeks and persistence")
                try await check("select('settings');$('openCity').click();$('cityDialog').open")
                try await capture("cities")
                try await check("$('cityList').children[1].click();true")
                try await Task.sleep(for:.milliseconds(180))
                try await check("state.city.name==='广州' && !$('cityDialog').open")
                try await check("$('openPlan').click();$('calcMode').click();$('typical').value='09:00';$('minimum').value='17:00';$('lunchFrom').value='11:30';$('lunchTo').value='12:30';estimate().hours===420")
                try await capture("automatic")
                try await check("$('planForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("state.plan.automatic && state.earliest===1057 && !$('planDialog').open && !!dayButton(16).querySelector('i.met')")
                guard ledger.book.rules.goal==420 else {exit(14)}
                try await check("$('openPlan').click();$('resetPlan').click();$('planForm').requestSubmit();true")
                try await Task.sleep(for:.milliseconds(220))
                try await check("state.earliest===1147 && !$('planDialog').open")
                print("PASS custom company, automatic target, weather city and reset")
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
                }
                sampleDate=original
                sampleDate=sampleDate!.addingTimeInterval(86400)
                refresh()
                _ = try await web.evaluateJavaScript("resetPanel();true")
                try await Task.sleep(for:.milliseconds(380))
                let empty=try await web.takeSnapshot(configuration:nil)
                try NSBitmapImageRep(data:empty.tiffRepresentation!)!.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent("empty.png"))
                _ = try await web.evaluateJavaScript("$('punch').click();true")
                try await Task.sleep(for:.milliseconds(320))
                guard ledger.book.days[current.key]?.automatic==false else {exit(7)}
                print("PASS manual check-in on new day")
                print(dir.path)
                exit(0)
            } catch {print(error);exit(1)}
        }
    }
}
