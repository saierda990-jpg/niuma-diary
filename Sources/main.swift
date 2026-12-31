import AppKit
import WebKit
import ServiceManagement

struct PanelState: Encodable {
    let workdays:[Int]
    let version:String
    let timing:PersonalTiming
    let plan:Schedule, legacy:Schedule, city:City, offset:Int
    let timestamp: Double, sky: CityWeather?
    let key: String, minute: Int, weekday: Int, countdown: String?
    let book: Book, worked: Int, earliest: Int?, status: String
    let login: Bool, approval: Bool, visible: Bool, reduce: Bool
}
@MainActor
final class RanchDiary: NSObject, NSApplicationDelegate, NSPopoverDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    var server:LANServer?
    var cachedQR:(String,String)?
    var startingLAN=false,lanState="未开启"
    var item: NSStatusItem!
    let panel = NSPopover()
    var web: WKWebView!
    var ledger: Ledger!
    var pendingImport:RecordImport?
    var choosingRecords=false
    var cityQuery=0
    var lastStage=""
    private var firstInstall = CommandLine.arguments.contains("--first-install")
    var ready = false
    let forecast=WeatherFeed()
    var sampleWeather:CityWeather?
    var weather:CityWeather? { preview ? sampleWeather : forecast.report }
    var pendingCelebration: String?
    var problem = ""
    var lastMinute = ""
    var clockTimer: Timer?
    let preview = CommandLine.arguments.contains("--preview")
    var sampleDate: Date?
    var previewWindow: NSWindow?
    var previewHeightLimit: CGFloat?
    var previewFolder: URL?
    var current: Moment { Moment(sampleDate ?? Date(),rollover:ledger?.book.rules.rollover ?? 360) }
    var isVisible: Bool { preview || panel.isShown }
    var unlockName = Notification.Name("com.apple.screenIsUnlocked")
    func applicationDidFinishLaunching(_ notification: Notification) {
        let fm = FileManager.default
        var folder = fm.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("牛马日记")
        if preview {
            folder = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            previewFolder = folder
            unlockName = Notification.Name("local.ranchdiary.test."+UUID().uuidString)
            let f = DateFormatter()
            f.dateFormat="yyyy-MM-dd HH:mm"
            sampleDate=f.date(from:"2026-12-24 09:37")
        }
        do { ledger = try Ledger(folder.appendingPathComponent("records.json")) }
        catch {
            let a = NSAlert()
            a.messageText="无法读取牛马日记记录"
            a.informativeText="已保留原文件，请检查记录文件和访问权限。"+error.localizedDescription
            a.runModal()
            NSApp.terminate(nil); return
        }
        if !preview {
            startLAN()
            item = NSStatusBar.system.statusItem(withLength:NSStatusItem.variableLength)
            if let button=item.button {
                button.imagePosition = .imageOnly
                button.imageScaling = .scaleNone
                button.target=self; button.action = #selector(clicked)
                button.sendAction(on:[.leftMouseUp,.rightMouseUp])
            }
        }
        DistributedNotificationCenter.default().addObserver(self,selector:#selector(unlocked(_:)),name:unlockName,object:nil,suspensionBehavior:.deliverImmediately)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self,name:"clock")
        let size = NSSize(width:460,height:582)
        web = WKWebView(frame:NSRect(origin:.zero,size:size),configuration:config)
        web.navigationDelegate=self
        web.underPageBackgroundColor=NSColor(red:0.027,green:0.114,blue:0.173,alpha:1)
        let controller=NSViewController()
        controller.view=web
        if preview {
            let w=NSWindow(contentRect:web.frame,styleMask:[.borderless],backing:.buffered,defer:false)
            w.contentViewController=controller; w.center(); w.orderFrontRegardless()
            previewWindow=w
        } else {
            panel.behavior = .transient
            panel.delegate=self
            panel.contentViewController=controller
            panel.contentSize=size
            panel.appearance=NSAppearance(named:.darkAqua)
        }
        loadPanel()
        refresh()
        if preview {
            DispatchQueue.main.asyncAfter(deadline:.now()+30){exit(2)}
        } else {
            let nextSecond = Date(timeIntervalSince1970:floor(Date().timeIntervalSince1970)+1)
            let timer = Timer(fireAt:nextSecond,interval:1,target:self,selector:#selector(tick),userInfo:nil,repeats:true)
            clockTimer=timer
            RunLoop.main.add(timer,forMode:.common)
            NSWorkspace.shared.notificationCenter.addObserver(self,selector:#selector(resumeAfterWake(_:)),name:NSWorkspace.didWakeNotification,object:nil)
        }
    }
    private var measuredHeight: CGFloat=582
    func fitPanel() {
        let screen=item?.button?.window?.screen ?? web.window?.screen ?? NSScreen.main
        let limit=previewHeightLimit ?? max(260,(screen?.visibleFrame.height ?? 900)-36)
        let size=NSSize(width:460,height:min(measuredHeight,limit))
        if preview {
            if web.frame.size != size {previewWindow?.setContentSize(size)}
        } else if panel.contentSize != size {
            panel.contentSize=size
        }
    }
    func loadPanel() {
        ready=false
        let url=Bundle.main.url(forResource:"index",withExtension:"html")!
        web.loadFileURL(url,allowingReadAccessTo:url.deletingLastPathComponent())
    }
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) { loadPanel() }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {
        if !preview && !panel.isShown { show() }
        return true
    }
    enum MenuDialog:String { case updates, contact, reward }
    private var pendingMenuDialog:MenuDialog?

    func statusMenu() -> NSMenu {
        let menu=NSMenu()
        menu.addItem(.sectionHeader(title:"牛马日记 v"+Releases.current))
        menu.addItem(withTitle:"打开牛马日记",action:#selector(show),keyEquivalent:"").target=self
        func addDialog(_ title:String, _ dialog:MenuDialog) {
            let entry=menu.addItem(withTitle:title,action:#selector(openMenuDialog(_:)),keyEquivalent:"")
            entry.target=self
            entry.representedObject=dialog.rawValue
        }
        addDialog("检查更新…",.updates)
        menu.addItem(.separator())
        menu.addItem(.sectionHeader(title:"Designed by CB"))
        addDialog("联系作者…",.contact)
        addDialog("打赏作者…",.reward)
        menu.addItem(.separator())
        menu.addItem(withTitle:"退出牛马日记",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        return menu
    }
    @objc func clicked() {
        if NSApp.currentEvent?.type == .rightMouseUp || NSApp.currentEvent?.modifierFlags.contains(.control) == true {
            item.menu=statusMenu();item.button?.performClick(nil);item.menu=nil
        } else if panel.isShown { panel.performClose(nil) } else { show() }
    }
    @objc private func openMenuDialog(_ sender:NSMenuItem) {
        guard let value=sender.representedObject as? String, let dialog=MenuDialog(rawValue:value) else {return}
        pendingMenuDialog=dialog
        if !preview { show() }
        presentMenuDialog()
    }
    private func presentMenuDialog() {
        guard ready, isVisible, let dialog=pendingMenuDialog else {return}
        pendingMenuDialog=nil
        switch dialog {
        case .updates: js("showUpdates()")
        case .contact,.reward: js("void showAuthorCode('\(dialog.rawValue)')")
        }
    }
    @objc func show() {
        guard let button=item?.button else {return}
        NSApp.activate(ignoringOtherApps:true)
        if ready { js("resetPanel()") }
        fitPanel()
        panel.show(relativeTo:button.bounds,of:button,preferredEdge:.minY)
        panel.contentViewController?.view.window?.makeKey()
        refresh()
    }
    func popoverDidShow(_ notification:Notification) { fitPanel();refresh();presentMenuDialog() }
    func popoverDidClose(_ notification:Notification) { if !panel.isShown { pendingImport=nil;pendingMenuDialog=nil };refresh() }
    func js(_ script:String) {
        web.evaluateJavaScript(script){ _,error in
            if let error { NSLog("牛马日记面板 %@",error.localizedDescription) }
        }
    }
    func message(_ text:String) {
        if let data=try? JSONEncoder().encode(text) { js("note("+String(decoding:data,as:UTF8.self)+")") }
    }
    // Draw the same glyphs through complementary clips so the fill can cross a digit.
    static func menuText(_ text:String, progress:Double) -> NSImage {
        let font=NSFont.monospacedDigitSystemFont(ofSize:NSFont.systemFontSize,weight:.medium)
        let label=text as NSString
        let size=label.size(withAttributes:[.font:font])
        let inset:CGFloat=10
        let image=NSImage(size:NSSize(width:ceil(size.width)+2*inset,height:20),flipped:false) { rect in
            // Match the selected tab and secondary text in panel.css in either menu appearance.
            let background=NSColor(srgbRed:25/255,green:68/255,blue:84/255,alpha:1)
            let mint=NSColor(srgbRed:97/255,green:229/255,blue:205/255,alpha:1)
            let pending=NSColor(srgbRed:162/255,green:199/255,blue:213/255,alpha:1)
            background.setFill()
            NSBezierPath(roundedRect:rect,xRadius:rect.height/2,yRadius:rect.height/2).fill()
            let origin=NSPoint(x:inset,y:round((rect.height-size.height)/2))
            let (filled,rest)=rect.divided(atDistance:inset+size.width*progress,from:.minXEdge)
            for (part,color) in [(rest,pending),(filled,mint)] where !part.isEmpty {
                NSGraphicsContext.saveGraphicsState()
                NSBezierPath(rect:part).addClip()
                label.draw(at:origin,withAttributes:[.font:font,.foregroundColor:color])
                NSGraphicsContext.restoreGraphicsState()
            }
            return true
        }
        image.accessibilityDescription=text
        return image
    }
    func updateMenu(_ text:String, shift:Shift?, at now:Moment) {
        guard let button=item?.button else {return}
        let progress=problem.isEmpty && shift?.end==nil ? shift?.menuProgress(at:now) ?? 0 : 0
        let title=problem.isEmpty ? text : "保存失败"
        let image=Self.menuText(title,progress:progress)
        // Reserve the capsule's width explicitly. Automatic sizing can leave
        // the previous slot in place when a short status becomes a countdown.
        // AppKit adds its own side margins. Monospaced ticks keep the same width.
        if item.length != image.size.width { item.length=image.size.width }
        button.image=image
        button.setAccessibilityLabel("牛马日记 · "+title)
    }
    func searchCity(_ query:String) {
        cityQuery+=1
        let request=cityQuery
        Task {
            let cities=try? await City.search(query)
            guard request==cityQuery,let data=try? JSONEncoder().encode(cities) else {return}
            js("showCities("+String(decoding:data,as:UTF8.self)+")")
        }
    }
    func syncSky() {
        guard !preview else {return}
        let city=ledger.book.city ?? .shenzhen
        forecast.update(ledger.book.weather == false ? nil : city) { [weak self] in self?.refresh() }
    }
    func refresh() {
        let m=current, b=ledger.book, s=b.days[m.key]
        let status=s?.status(at:m.minute) ?? (b.skipped==m.key || !b.workingDays.contains(m.weekday) ? "今日休息":"未打卡")
        let countdown=s?.countdown(at:m)
        updateMenu(countdown ?? status,shift:s,at:m)
        item?.button?.toolTip=problem.isEmpty ? "牛马日记 · "+status : problem
        syncSky()
        guard ready else {return}
        let login = SMAppService.mainApp.status
        let city=b.city ?? .shenzhen, date=sampleDate ?? Date()
        let offset=TimeZone(identifier:city.timezone)?.secondsFromGMT(for:date) ?? 28800
        let state=PanelState(workdays:b.workingDays,version:Releases.current,timing:b.timing,plan:b.rules,legacy:Schedule(),city:city,offset:offset,timestamp:(sampleDate ?? Date()).timeIntervalSince1970,sky:b.weather == false ? nil : weather,key:m.key,minute:m.minute,weekday:m.weekday,countdown:countdown,book:b,worked:s?.worked(at:m.minute) ?? 0,earliest:s?.leave == .full ? nil:s?.earliest,status:status,login:login == .enabled,approval:login == .requiresApproval,visible:isVisible,reduce:NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
        if let data=try? JSONEncoder().encode(state) {
            js("render("+String(decoding:data,as:UTF8.self)+")")
        }
        if isVisible && pendingCelebration==m.key {pendingCelebration=nil;js("success('已自动记录上班时间',true)")}
        if isVisible && !problem.isEmpty {message(problem)}
    }
    @discardableResult func change(_ mut:(inout Book)->Bool)->Bool {
        do {
            let saved=try ledger.update(mut)
            if saved {problem=""}
            refresh()
            return saved
        } catch {
            problem="未能保存，请检查磁盘和文件权限"
            refresh();return false
        }
    }
    @objc func unlocked(_ note:Notification) {
        let now=current
        guard note.name==unlockName else {return}
        if change({$0.unlock(now)}) {
            pendingCelebration=now.key; refresh()
        }
    }
    @objc func resumeAfterWake(_ note:Notification) {
        startLAN()
        syncSky()
        tick()
    }
    @objc func tick() {
        let m=current, stamp=m.key+"-"+String(m.minute)
        if stamp==lastMinute {
            // Only the digits change between minute boundaries. Avoid rendering
            // the entire WebView, reading settings or fetching weather each second.
            guard let shift=ledger.book.days[m.key],
                  let text=shift.countdown(at:m) else {return}
            if problem.isEmpty { updateMenu(text,shift:shift,at:m) }
            if ready && isVisible, let data=try? JSONEncoder().encode(text) {
                js("updateCountdown("+String(decoding:data,as:UTF8.self)+")")
            }
            return
        }
        lastMinute=stamp
        if server==nil {startLAN()}
        refresh()
        let b=ledger.book
        if let s=b.days[m.key],s.active {
            if !preview && b.stages==true && s.leave==nil && s.rules.lunch && s.earliest>s.rules.lunchTo &&
               (m.minute==s.rules.lunchFrom || m.minute==s.rules.lunchTo) && lastStage != stamp {
                lastStage=stamp
                let pause=m.minute==s.rules.lunchFrom
                let alert=NSAlert()
                alert.messageText=pause ? "上午完成，午休啦！":"午休结束，下午加油！"
                alert.informativeText=pause ? "小黑耳也开饭了。"+Moment.format(s.rules.lunchTo)+" 继续工作。" : "预计 "+Moment.format(s.earliest)+" 可以下班。"
                alert.addButton(withTitle:"知道了")
                NSApp.activate(ignoringOtherApps:true)
                alert.runModal()
            }
            if !preview && b.evening && s.end==nil && m.minute>=s.earliest && b.eveningShown != m.key {
                if change({$0.eveningShown=m.key;return true}) { remind(morning:false) }
            }
        }
        guard !preview, !choosingRecords, NSApp.modalWindow==nil,
              let missing=b.missingPunch(at:m,date:Date()) else {return}
        switch missing {
        case .arrival:
            if change({$0.morningShown=m.key;return true}) {remind(morning:true)}
        case .departure(let day):
            guard change({$0.departureShown=day;return true}) else {return}
            let alert=NSAlert()
            alert.messageText="还有一张下班卡没打"
            alert.informativeText=day+" 只有上班记录。现在补填下班时间吗？"
            alert.addButton(withTitle:"补下班卡")
            alert.addButton(withTitle:"知道了")
            NSApp.activate(ignoringOtherApps:true)
            if alert.runModal() == .alertFirstButtonReturn,let shift=ledger.book.days[day],shift.active {
                show()
                if let encoded=try? JSONEncoder().encode(day) {
                    js("openMissingCheckout("+String(decoding:encoded,as:UTF8.self)+")")
                }
            }
        }
    }
    func remind(morning:Bool) {
        let a=NSAlert()
        a.messageText=morning ? "今天还没有上班记录":"已到下班时间"
        a.informativeText=morning ? "打开牛马日记记录上班时间，或稍后再提醒。":"可以打下班卡了。"
        a.addButton(withTitle:"打开牛马日记")
        a.addButton(withTitle:morning ? "10 分钟后提醒":"知道了")
        if morning {a.addButton(withTitle:"今天休息")}
        let key=current.key
        NSApp.activate(ignoringOtherApps:true)
        let answer=a.runModal()
        if answer == .alertFirstButtonReturn {show()}
        else if morning && current.key==key {
            change { b in
                if answer == .alertSecondButtonReturn {
                    b.snooze=Date().addingTimeInterval(600); b.morningShown=nil
                } else {b.skipped=key}
                return true
            }
        }
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let body=message.body as? [String:Any],let action=body["action"] as? String else{return}
        let key=body["key"] as? String ?? "", m=current
        var saved=false
        switch action {
        case "lan":handleLAN(key);return
        case "fitPanel":
            guard let height=body["height"] as? Int,(150...4000).contains(height) else {return}
            measuredHeight=CGFloat(height)
            fitPanel()
            return
        case "workdays":
            guard let days=body["value"] as? [Int], Book.validWeek(days) else {return}
            if change({ $0.workdays=days; $0.weekdaysOnly=Set(days)==Set(2...6); return true }) {
                js("weekSaved()")
            } else {js("weekError()")}
            return
        case "personal":
            guard let raw=body["value"],let data=try? JSONSerialization.data(withJSONObject:raw),
                  let timing=try? JSONDecoder().decode(PersonalTiming.self,from:data),
                  timing.resolved(ledger.book.rules)==timing else {
                js("personalError('请检查填写的时间。')");return
            }
            if change({$0.personal=timing;$0.snooze=nil;return true}) {
                js("personalSaved()")
            } else {js("personalError('保存失败，请检查记录文件权限。')")}
            return
        case "ready":
            ready=true;refresh();displayLAN();presentMenuDialog()
            if !preview && CommandLine.arguments.contains("--show") && !panel.isShown {show()}
            // Only the installer requests this, once on a clean user profile.
            if !preview && firstInstall {
                firstInstall=false
                if SMAppService.mainApp.status == .notRegistered {
                    do { try SMAppService.mainApp.register() }
                    catch { self.message("请在牛马日记的设置中开启开机自启动") }
                    refresh()
                }
                if SMAppService.mainApp.status == .requiresApproval {
                    self.message("请在系统设置的登录项中允许牛马日记启动")
                }
            }
            if preview { runPreview() }
            return
        case "arrive" where key==m.key: saved=change{$0.arrive(m)}
        case "finish" where key==m.key: saved=change{$0.finish(m)}
        case "edit":
            let leave=(body["leave"] as? String).flatMap(Leave.init(rawValue:))
            saved=change{$0.edit(key,body["start"] as? Int,body["end"] as? Int,now:m,leave:leave)}
        case "remove":
            saved=change{
                guard $0.days.removeValue(forKey:key) != nil else{return false}
                if key==m.key {$0.skipped=key}
                return true
            }
        case "checkUpdate":
            if !preview {checkRelease()}
            return
        case "releases":
            if !preview { NSWorkspace.shared.open(Releases.page) }
            return
        case "schedule":
            guard let raw=body["value"],let data=try? JSONSerialization.data(withJSONObject:raw),
                  let plan=try? JSONDecoder().decode(Schedule.self,from:data),plan.valid else {
                js("scheduleError('请检查时间范围和每日工时')");return
            }
            let today=Moment(sampleDate ?? Date(),rollover:plan.rollover).key
            if let active=ledger.book.days[m.key], active.end==nil,let start=active.start,
               (today != m.key || start<plan.rollover || start>=1440+plan.rollover) {
                js("scheduleError('新换日时间会改变今天的打卡日期，请下班后再修改')");return
            }
            if change({$0.apply(plan,today:today);return true}) {
                js("scheduleSaved()")
            } else {js("scheduleError('保存失败，请检查记录文件权限')")}
            return
        case "searchCity":
            guard let query=body["query"] as? String, !query.isEmpty,query.count<=60 else{return}
            searchCity(query)
            return
        case "city":
            guard let raw=body["value"],let data=try? JSONSerialization.data(withJSONObject:raw),
                  let city=try? JSONDecoder().decode(City.self,from:data),city.valid else{return}
            cityQuery+=1
            if change({$0.city=city;return true}) {js("citySaved()")}
            return
        case "toggle":
            guard let v=body["value"] as? Bool else{return}
            if key=="login" {
                guard !preview else{return}
                do {
                    if v {try SMAppService.mainApp.register()} else {try SMAppService.mainApp.unregister()}
                    refresh()
                    if SMAppService.mainApp.status == .requiresApproval {SMAppService.openSystemSettingsLoginItems()}
                } catch {refresh();self.message("请在系统设置的登录项中调整启动选项")}
            } else {
                change {b in
                    switch key {
                    case "auto":b.auto=v
                    case "stages":b.stages=v
                    case "weather":b.weather=v
                    case "morning":b.morning=v
                    case "evening":b.evening=v
                    default:return false
                    }
                    return true
                }
            }
            return
        case "importData":
            guard isVisible else {return}
            Task { @MainActor in self.chooseRecords() }
            return
        case "confirmImport":
            if isVisible { confirmImport() }
            return
        case "cancelImport":
            pendingImport=nil
            return
        case "files":
            guard !preview else{return}
            let dir=ledger.location.deletingLastPathComponent()
            do {try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true);NSWorkspace.shared.open(dir)}
            catch {self.message("无法打开记录文件夹")}
            return
        case "quit": NSApp.terminate(nil);return
        default:refresh();return
        }
        if saved {
            pendingCelebration=nil
            js("success('已保存',"+((action=="arrive" || action=="finish") ? "true":"false")+")")
        } else if problem.isEmpty { self.message("请检查日期和打卡时间") }
    }
}
MainActor.assumeIsolated {
let application = NSApplication.shared
let delegate = RanchDiary()
application.setActivationPolicy(.accessory)
application.delegate = delegate
withExtendedLifetime(delegate) { application.run() }
}
