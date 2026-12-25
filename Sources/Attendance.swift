import Foundation

struct Schedule: Codable, Equatable {
    var rollover=360
    // Read legacy timing fields only for migration.
    var unlockFrom:Int?, unlockTo:Int?, remind:Int?
    var lunch=true, lunchFrom=720, lunchTo=810
    var automatic=false, typical=540, minimum=1110, hours=480
    // nil keeps the pre-1.3.1 minimum departure rule on historical shifts.
    var flexible: Bool?
    static let standard = Schedule(automatic:true,flexible:true)
    var arrival:Int {
        if automatic {return typical}
        let base=minimum-hours
        return max(rollover,base-(lunch && base<lunchTo ? lunchTo-lunchFrom:0))
    }
    var goal: Int { automatic ? net(typical, minimum) : hours }
    func net(_ start:Int, _ stop:Int) -> Int {
        let pause = lunch ? max(0,min(stop,lunchTo)-max(start,lunchFrom)) : 0
        return max(0,stop-start-pause)
    }
    func departure(_ start:Int) -> Int {
        if flexible == false { return minimum }
        var target = start+goal
        if lunch && start < lunchTo && target > lunchFrom {
            target += lunchTo-max(start,lunchFrom)
        }
        return flexible == true ? target : max(minimum,target)
    }
    var valid: Bool {
        guard (0..<720).contains(rollover),
              [typical,minimum,lunchFrom,lunchTo].allSatisfy({(0..<1440).contains($0)}),
              rollover<=typical,typical<minimum, (1..<1440).contains(hours),
              !lunch || (rollover<=lunchFrom && lunchFrom<lunchTo && lunchTo<minimum)
        else {return false}
        return goal>0 && departure(arrival)<1440+rollover
    }
}

enum Leave:String,Codable {
    case morning, afternoon, full
}

extension Schedule {
    // A half-day covers the other scheduled period, not half the net hours.
    func requiredPeriod(_ leave:Leave) -> Range<Int> {
        let split=arrival+(minimum-arrival)/2
        if leave == .full {return arrival..<arrival}
        let pause=lunch && lunchFrom>arrival && lunchTo<minimum
        return leave == .morning ? (pause ? lunchTo:split)..<minimum : arrival..<(pause ? lunchFrom:split)
    }
}

struct Shift: Codable, Equatable {
    var start: Int?
    var end: Int?
    var automatic = false
    var schedule: Schedule?
    var leave:Leave?
    var rules: Schedule { schedule ?? Schedule() }
    var active:Bool { start != nil && end == nil && leave != .full }
    var required:Range<Int>? {leave.map {rules.requiredPeriod($0)}}
    var fulfilled:Bool {
        if leave == .full {return true}
        guard let start,let end else {return false}
        if let required {return start<=required.lowerBound && end>=required.upperBound}
        return end>=earliest && rules.net(start,end)>=rules.goal
    }
    var earliest: Int { required?.upperBound ?? rules.departure(start ?? rules.arrival) }
    func countdown(at now: Moment) -> String? {
        guard active else {return nil}
        let r=rules
        var label="距下班",target=earliest
        if leave == nil && r.lunch && earliest > r.lunchTo && now.minute < r.lunchTo {
            if now.minute < r.lunchFrom { label="距午休";target=r.lunchFrom }
            else { label="午休剩余";target=r.lunchTo }
        }
        let left = (target-now.minute)*60-now.second
        let seconds=abs(left)
        return (left>0 ? label : "已超时")+String(format:" %02d:%02d:%02d",seconds/3600,seconds/60%60,seconds%60)
    }
    // The menu fills over the whole shift, even when the countdown switches stages.
    func menuProgress(at now:Moment) -> Double {
        guard active,let start else {return 0}
        let target=earliest
        if let required {
            let seconds=max(0,min(now.minute,target)*60-max(start,required.lowerBound)*60+(now.minute<target ? now.second:0))
            return min(1,Double(seconds)/Double(max(1,required.count*60)))
        }
        if now.minute>=target {return 1}
        guard now.minute>=start else {return 0}
        let r=rules,total=r.net(start,target)
        guard total>0 else {return 0}
        let paused=r.lunch && (r.lunchFrom..<r.lunchTo).contains(now.minute)
        let elapsed=r.net(start,now.minute)*60+(paused ? 0 : now.second)
        return Double(elapsed)/Double(total*60)
    }
    func worked(at now:Int) -> Int {
        guard let start,let stop=end ?? (active ? now:nil) else {return 0}
        return rules.net(start,stop)
    }
    func status(at now:Int) -> String {
        if leave == .full {return "全天请假"}
        if start == nil {return leave == .morning ? "上午请假":"下午请假"}
        if let end {
            if end < earliest {return "早退"}
            return leave != nil && !fulfilled ? "未达标":"已下班"
        }
        if now>=earliest {return "可以下班"}
        if rules.lunch && now>=rules.lunchFrom && now<rules.lunchTo {return "午休中"}
        return "工作中"
    }
}

struct City: Codable, Equatable {
    let name:String, latitude:Double, longitude:Double, timezone:String
    var admin1:String?
    var country:String?
    static let shenzhen=City(name:"深圳",latitude:22.54,longitude:114.06,timezone:"Asia/Shanghai")
    var valid:Bool {
        !name.isEmpty && name.count<=100 && (-90...90).contains(latitude) && (-180...180).contains(longitude) && TimeZone(identifier:timezone) != nil
    }
}

struct Moment {
    let key: String
    let minute: Int
    let weekday: Int
    let second: Int
    init(_ date: Date, rollover:Int=360) {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = .current
        second = cal.component(.second, from:date)
        let clock = cal.component(.hour, from: date)*60 + cal.component(.minute, from: date)
        let day = clock < rollover ? cal.date(byAdding: .day,value: -1,to: date)! : date
        minute = clock < rollover ? clock + 1440 : clock
        weekday = cal.component(.weekday,from: day)
        let d = cal.dateComponents([.year,.month,.day],from: day)
        key = String(format:"%04d-%02d-%02d", d.year!, d.month!, d.day!)
    }
    static func format(_ t: Int) -> String {
        String(format:"%02d:%02d", t / 60 % 24, t % 60)
    }
}
struct PersonalTiming: Codable, Equatable {
    var follow: Bool
    var from, to, delay: Int
    // Unconfigured versions used the beginning of the unlock window.
    var checkoutReminder: Int?
    var reminder: Int { to + delay }

    static func standard(_ r: Schedule) -> Self {
        let start=r.arrival
        return Self(follow:true,from:max(r.rollover,start-30),to:min(r.minimum-1,start+30),delay:1)
    }

    // The release before personal settings stored these values in the schedule.
    static func previous(_ r: Schedule) -> Self {
        var result=standard(r)
        if let a=r.unlockFrom,let b=r.unlockTo,(a != 570 || b != 645) {
            result.follow=false
            result.from=a
            result.to=b
        }
        if let time=r.remind,time != 600,time>result.to { result.delay=time-result.to }
        return result
    }

    func resolved(_ r: Schedule) -> Self {
        var t=self
        if follow || from<r.rollover || from>to || to>=r.minimum {t=Self.standard(r)}
        t.delay=min(max(delay,1),r.minimum-t.to)
        if let checkoutReminder, (0..<1440).contains(checkoutReminder) {
            t.checkoutReminder=checkoutReminder
        } else {
            t.checkoutReminder=nil
        }
        return t
    }
}

enum MissingPunch: Equatable {
    case arrival
    case departure(String)
}

struct Book: Codable {
    var sync: SyncHistory?
    var days: [String: Shift] = [:]
    var auto = true
    // Keep the legacy switch for existing records. Calendar weekday 1 is Sunday.
    var weekdaysOnly = false
    var workdays: [Int]?
    static func validWeek(_ days:[Int]) -> Bool {
        (1...7).contains(days.count) && Set(days).count==days.count && days.allSatisfy { (1...7).contains($0) }
    }
    var workingDays:[Int] {
        if let workdays, Self.validWeek(workdays) {return workdays}
        return weekdaysOnly ? [2,3,4,5,6] : [2,3,4,5,6,7,1]
    }
    var schedule: Schedule?
    var city: City?
    var stages: Bool?
    var rules: Schedule {schedule ?? .standard}
    mutating func apply(_ plan:Schedule, today:String) {
        // A nil snapshot on legacy records always means the original rules.
        personal=timing.resolved(plan)
        schedule=plan
        if let current=days[today],current.end==nil { days[today]?.schedule=plan }
        snooze=nil
    }
    var personal: PersonalTiming?
    var departureShown: String?
    var timing: PersonalTiming { (personal ?? .previous(rules)).resolved(rules) }

    func missingPunch(at m: Moment, date: Date) -> MissingPunch? {
        guard morning else {return nil}
        let t=timing
        // An explicit reminder uses local clock time, even before the shift rollover.
        // The original shift and any after-midnight checkout keep their workday key.
        let today=m.minute>=1440 ? Moment(date,rollover:0) : m
        if days[today.key]?.leave != .full, skipped != today.key, workingDays.contains(today.weekday),
           today.minute >= (t.checkoutReminder ?? t.from),
           t.checkoutReminder != nil || today.minute<=rules.minimum,
           let day=missingCheckout(before:date) {
            return .departure(day)
        }
        if skipped != m.key, workingDays.contains(m.weekday), days[m.key]?.start==nil,
           days[m.key]?.leave != .full, days[m.key]?.leave != .morning, m.minute>=t.reminder, m.minute<=rules.minimum, morningShown != m.key,
           (snooze ?? .distantPast)<=date {return .arrival}
        return nil
    }

    private func missingCheckout(before date:Date) -> String? {
        // Include shifts on intervening days off, stopping at the previous working day.
        for n in 1...7 {
            guard let prior=Calendar.current.date(byAdding:.day,value:-n,to:date) else {continue}
            let previous=Moment(prior,rollover:0), key=previous.key
            if let shift=days[key],shift.active {
                return departureShown == key ? nil : key
            }
            if workingDays.contains(previous.weekday) {break}
        }
        return nil
    }

    var weather: Bool?
    var morning = false
    var evening = true
    var skipped: String?
    var morningShown: String?
    var eveningShown: String?
    var snooze: Date?
    mutating func unlock(_ m: Moment) -> Bool {
        let window=timing
        guard days[m.key]?.leave != .morning, auto, (window.from...window.to).contains(m.minute), skipped != m.key,
              workingDays.contains(m.weekday) else { return false }
        return arrive(m, automatic: true)
    }
    mutating func arrive(_ m: Moment, automatic: Bool = false) -> Bool {
        let prior=days[m.key]
        guard prior?.start == nil,prior?.leave != .full else {return false}
        days[m.key] = Shift(start:m.minute,automatic:automatic,schedule:prior?.rules ?? rules,leave:prior?.leave)
        return true
    }
    mutating func finish(_ m: Moment) -> Bool {
        guard let s = days[m.key], s.active,let start=s.start,m.minute >= start else { return false }
        days[m.key]?.end = m.minute
        return true
    }
    mutating func edit(_ key: String, _ start: Int?, _ end: Int?, now: Moment, leave:Leave?=nil) -> Bool {
        let snapshot = days[key] == nil ? rules : days[key]?.schedule
        let base=(snapshot ?? Schedule()).rollover
        let fmt = DateFormatter()
        fmt.locale = Locale(identifier:"en_US_POSIX")
        fmt.dateFormat = "yyyy-MM-dd"
        guard let parsed = fmt.date(from:key), fmt.string(from:parsed) == key, key <= now.key else {return false}
        if start == nil {
            guard end == nil, days[key]?.start == nil else {return false}
            if let leave {
                guard leave == .full || key == now.key else {return false}
                days[key]=Shift(start:nil,schedule:snapshot,leave:leave)
                sync?.markEdit(key)
            }else{
                guard days[key]?.leave != nil else {return false}
                days[key]=nil
            }
            return true
        }
        guard let start,(base..<(base+1440)).contains(start), (start..<(base+1440)).contains(end ?? start),
              key != now.key || (end ?? start) <= now.minute else { return false }
        guard key == now.key || end != nil || leave == .full, end.map({$0 > start}) ?? true else { return false }
        sync?.markEdit(key)
        let keep = days[key]?.start == start && days[key]?.automatic == true
        days[key] = Shift(start:start,end:end,automatic:keep,schedule:snapshot,leave:leave)
        return true
    }
}

// One writer, atomic replacement. A failed read never silently resets an existing file.
final class Ledger {
    let location: URL
    private(set) var book: Book
    init(_ url: URL) throws {
        location = url
        if FileManager.default.fileExists(atPath:url.path) {
            book = try JSONDecoder().decode(Book.self,from: Data(contentsOf:url))
        } else { book = Book() }
    }
    @discardableResult func update(_ change: (inout Book) -> Bool) throws -> Bool {
        var copy = book
        guard change(&copy) else { return false }
        if var history=copy.sync {
            history.revision += 1
            for key in book.days.keys where copy.days[key]==nil {
                history.deleted[key]=history.revision
            }
            copy.sync=history
        }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted,.sortedKeys]
        let data = try encoder.encode(copy)
        try FileManager.default.createDirectory(at:location.deletingLastPathComponent(),withIntermediateDirectories:true)
        try data.write(to:location,options:.atomic)
        book = copy
        return true
    }
}
