import Foundation
func moment(_ s: String) -> Moment {
    let f = DateFormatter()
    f.locale = Locale(identifier:"en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd HH:mm:ss"
    return Moment(f.date(from:s)!)
}
func at(_ s: String) -> Moment { moment("2026-12-24 " + s) }
let first = at("09:30:00"), last = at("10:45:59")
for (t, expected) in [("08:29:59",false),("08:30:00",true),("09:00:00",true),("09:30:59",true),("09:31:00",false),("22:05:00",false)] {
    var b = Book()
    precondition(b.unlock(at(t)) == expected)
    print(t,expected)
}
var b = Book()
precondition(b.arrive(at("09:02:00")) && !b.unlock(first))
precondition(b.days[first.key] == Shift(start:542,schedule:.standard))
precondition(b.finish(at("18:50:00")) && !b.unlock(last))
precondition(b.edit(first.key,580,1160,now:at("20:00:00")))
precondition(!b.edit(first.key,580,579,now:last))
precondition(!b.edit(first.key,580,650,now:last))
precondition(at("05:59:59").key == "2026-12-23" && at("06:00:00").key == first.key)
let s = Shift(start:570)
precondition(s.earliest == 1140 && s.worked(at:810) == 150 && s.worked(at:1140) == 480)
precondition(Shift(start:500).earliest == 1110 && Shift(start:645).earliest == 1215)
let sat = moment("2026-12-26 09:15:00")
b.weekdaysOnly = true
precondition(!b.unlock(sat))
b.weekdaysOnly = false
b.auto = false
precondition(!b.unlock(sat))
b.auto = true
b.skipped = sat.key
precondition(!b.unlock(sat))
b.skipped = nil
precondition(b.unlock(sat))
let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
defer { try? FileManager.default.removeItem(at:url) }
let store = try Ledger(url)
try store.update { $0.unlock(first) }
let reopened = try Ledger(url)
let changed = try reopened.update { $0.unlock(last) }
precondition(!changed && reopened.book.days[first.key] == Shift(start:570,automatic:true,schedule:.standard))
try Data("invalid".utf8).write(to:url)
precondition((try? Ledger(url)) == nil)
print("PASS • unlock / manual / dates / lunch / re-open / damaged file")

// Reproduce 31 minutes worked with an outstanding 90-minute lunch.
let morning = Shift(start: 633)
let now = at("11:04:00")
precondition(morning.menuProgress(at:at("10:32:59"))==0)
precondition(morning.menuProgress(at:at("10:33:00"))==0)
precondition(morning.menuProgress(at:at("12:00:00"))==morning.menuProgress(at:at("13:29:59")))
precondition(morning.menuProgress(at:at("16:03:00"))==0.5)
precondition(morning.menuProgress(at:at("20:02:59"))<1)
precondition(morning.menuProgress(at:at("20:03:00"))==1)
precondition(Shift(start:990).menuProgress(at:at("00:30:00"))==1)
precondition(morning.worked(at:now.minute)==31)
precondition(morning.countdown(at:now)=="距午休 00:56:00")
precondition(morning.countdown(at:at("11:04:01"))=="距午休 00:55:59")
precondition(morning.worked(at:720)==morning.worked(at:810))
precondition(morning.countdown(at:at("12:00:00"))=="午休剩余 01:30:00")
precondition(morning.countdown(at:at("13:30:00"))=="距下班 06:33:00")
precondition(morning.countdown(at:at("20:02:59"))=="距下班 00:00:01")
precondition(morning.countdown(at:at("20:03:00"))=="已超时 00:00:00")
precondition(morning.countdown(at:at("20:03:01"))=="已超时 00:00:01")
precondition(morning.countdown(at:at("20:04:00"))=="已超时 00:01:00")
precondition(morning.countdown(at:at("01:00:30"))=="已超时 04:57:30")
precondition(Shift(start:633,end:1230).countdown(at:at("20:31:42"))==nil)
precondition(Shift(start:990).countdown(at:at("01:30:20"))=="已超时 01:00:20")
precondition(Shift(start:480).countdown(at:at("17:30:00"))=="距下班 01:00:00")
precondition(Shift(start:633,end:1100).countdown(at:now)==nil)
precondition(Shift(start:990).countdown(at:at("00:08:45"))=="距下班 00:21:15")
print("PASS • countdown, lunch, 18:30 minimum, rollover and checkout")

var past = Book()
let day = "2026-12-16"
precondition(!past.edit(day,570,nil,now:now))
precondition(!past.edit(day,570,570,now:now))
precondition(!past.edit("2026-12-26",570,1140,now:now))
precondition(past.edit(day,570,1140,now:now))
precondition(past.days[day]?.worked(at:now.minute)==480)
precondition(past.edit(day,570,1170,now:now))
precondition(past.days[day]?.worked(at:now.minute)==510)
precondition(past.edit(now.key,570,nil,now:now))
print("PASS • manual backfill, correction and incomplete past day")

var plan=Schedule(unlockFrom:480,unlockTo:570,remind:535,lunchFrom:690,lunchTo:750,automatic:true,typical:540,minimum:1020)
precondition(plan.valid && plan.goal==420 && plan.departure(550)==1030)
precondition(plan.departure(480)==1020 && plan.departure(720)==1170 && plan.departure(750)==1170)
precondition(plan.net(540,1020)==420)
var company=Book()
company.schedule=plan
precondition(!company.unlock(at("07:59:59")) && company.unlock(at("08:00:00")))
precondition(company.days[first.key]?.countdown(at:at("11:30:00"))=="午休剩余 01:00:00")
precondition(company.days[first.key]?.countdown(at:at("12:30:00"))=="距下班 04:30:00")
precondition(company.edit(day,540,1020,now:now))
plan.lunch=false
precondition(plan.goal==480 && plan.departure(720)==1200)
company.apply(plan,today:first.key)
precondition(company.days[first.key]?.rules.lunch==false && company.days[day]?.worked(at:1020)==420)
precondition(company.edit(day,540,1020,now:now) && company.days[day]?.rules.lunch==true)
let prior=try JSONDecoder().decode(Book.self,from:JSONEncoder().encode(company))
precondition(prior.rules==plan && prior.days==company.days)
plan.automatic=false;plan.hours=450
precondition(plan.goal==450 && plan.departure(600)==1050)
plan.lunch=true;plan.lunchTo=plan.lunchFrom
precondition(!plan.valid)
print("PASS custom shifts, lunch overlap, no lunch, automatic hours and historical snapshots")

var overnight = Book()
overnight.schedule = Schedule(rollover:420)
precondition(overnight.edit(day, 1100, 1830, now:now))
precondition(!overnight.edit(day, 1100, 1860, now:now))
overnight.schedule = Schedule(rollover:240)
precondition(!overnight.edit("2026-12-17", 1100, 1680, now:now))
print("PASS custom day boundary for manual overnight entries")

var flex=Schedule.standard
precondition(flex.valid && flex.goal==480)
precondition(flex.departure(510)==1080 && flex.departure(633)==1203)
precondition(Shift(start:633,schedule:flex).countdown(at:at("18:30:00"))=="距下班 01:33:00")
flex.flexible=false
precondition(flex.departure(510)==1110 && flex.departure(633)==1110)
precondition(Shift(start:633,schedule:flex).countdown(at:at("18:30:00"))=="已超时 00:00:00")
precondition(Shift(start:633,schedule:flex).menuProgress(at:at("18:29:59"))<1)
precondition(Shift(start:633,schedule:flex).menuProgress(at:at("18:30:00"))==1)
precondition(flex.net(633,1110)==387)
let restored=try JSONDecoder().decode(Schedule.self,from:JSONEncoder().encode(flex))
precondition(restored.flexible==false)
let legacyData=try JSONEncoder().encode(Schedule())
let legacySchedule=try JSONDecoder().decode(Schedule.self,from:legacyData)
precondition(legacySchedule.flexible==nil && legacySchedule.departure(510)==1110)
print("PASS fixed, flexible, arrival before and after schedule, and legacy shifts")

// A checkout after New Year's Eve belongs to December even with a January row.
let dec31=moment("2026-12-31 10:00:00")
let jan1=moment("2027-01-01 01:00:00")
let janMorning=moment("2027-01-01 09:30:00")
var yearEnd=Book()
precondition(yearEnd.arrive(dec31))
precondition(jan1.key==dec31.key && jan1.minute==1500)
precondition(yearEnd.finish(jan1))
precondition(yearEnd.days.count==1 && yearEnd.days[dec31.key]?.worked(at:1500)==810)
precondition(yearEnd.unlock(janMorning))
let nextEntry=yearEnd.days[janMorning.key]
precondition(yearEnd.edit(dec31.key,600,1515,now:janMorning))
precondition(yearEnd.days[janMorning.key]==nextEntry && nextEntry?.start==570)
print("PASS 10:00 to 01:00, 13h30 net on Dec 31 only, Jan 1 independent")

let root=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
try FileManager.default.createDirectory(at:root,withIntermediateDirectories:true)
defer {try? FileManager.default.removeItem(at:root)}
let incoming=root.appendingPathComponent("copy.json")
let target=try Ledger(root.appendingPathComponent("records.json"))
try target.update { b in b.auto=false;return b.arrive(first) }
let originalData=try Data(contentsOf:target.location)
var source=Book()
source.days=["2026-12-21":Shift(start:600,end:1500,schedule:.standard),
             "2026-12-22":Shift(start:550),
             "2026-12-23":Shift(start:650,end:400),
             first.key:Shift(start:500,end:790),
             "2026-12-25":Shift(start:570),
             "2026-02-30":Shift(start:540,end:1230),
             "2026-11-10":Shift(start:Int.max,end:nil)]
try JSONEncoder().encode(source).write(to:incoming)
let imported=try RecordImport(files:[incoming],book:target.book,now:first)
precondition(imported.additions.count==2 && imported.duplicates==1 && imported.invalid==4)
let added=try target.importRecords(imported)
let repeated=try target.importRecords(imported)
precondition(added==2 && repeated==0 && !target.book.auto && target.book.days[first.key]?.start==570)
let backups=try FileManager.default.contentsOfDirectory(at:root.appendingPathComponent("导入备份"),includingPropertiesForKeys:nil)
let priorBytes=try Data(contentsOf:backups[0])
precondition(backups.count==1 && priorBytes==originalData)
let a=root.appendingPathComponent("arrivals.txt"),z=root.appendingPathComponent("departures.txt")
try Data("2026-11-30 10:00:00\r\n2026-12-01 09:00".utf8).write(to:a)
try Data("2026-12-01 01:00:00\n2026-12-01 18:30".utf8).write(to:z)
let textImport=try RecordImport(files:[z,a],book:target.book,now:first)
precondition(textImport.additions["2026-11-30"]?.end==1500 && textImport.additions["2026-12-01"]?.end==1110)
try Data("invalid".utf8).write(to:incoming)
precondition((try? RecordImport(files:[incoming],book:target.book,now:first))==nil)
precondition((try? RecordImport(files:[a],book:target.book,now:first))==nil)
print("PASS JSON and TXT import, invalid dates, duplicates, backup, settings and overnight split")

func missing(_ book:Book,_ value:String)->MissingPunch? {
    let f=DateFormatter()
    f.locale=Locale(identifier:"en_US_POSIX")
    f.dateFormat="yyyy-MM-dd HH:mm:ss"
    let date=f.date(from:value)!
    return book.missingPunch(at:Moment(date,rollover:book.rules.rollover),date:date)
}
var habits=Book()
habits.morning=true
let oldDefault=Schedule(unlockFrom:570,unlockTo:645,remind:600,automatic:true,typical:600,minimum:1170,flexible:true)
habits.schedule=oldDefault
precondition(habits.timing==PersonalTiming(follow:true,from:570,to:630,delay:1))
precondition(missing(habits,"2026-12-24 10:30:59")==nil)
precondition(missing(habits,"2026-12-24 10:31:00") == .arrival)
habits.morningShown="2026-12-24"
precondition(missing(habits,"2026-12-24 10:32:00")==nil)
habits.morningShown=nil
precondition(habits.unlock(at("10:30:59")))
precondition(missing(habits,"2026-12-24 10:31:00")==nil)
precondition(missing(habits,"2026-12-25 01:00:00")==nil)
precondition(missing(habits,"2026-12-25 09:29:59")==nil)
precondition(missing(habits,"2026-12-25 09:30:00") == .departure("2026-12-24"))
precondition(habits.unlock(moment("2026-12-25 10:10:00")))
precondition(missing(habits,"2026-12-25 10:31:00") == .departure("2026-12-24"))
habits.departureShown="2026-12-24"
precondition(missing(habits,"2026-12-25 10:32:00")==nil)
habits.weekdaysOnly=true
precondition(missing(habits,"2026-12-26 10:31:00")==nil)
precondition(missing(habits,"2026-12-28 09:30:00") == .departure("2026-12-25"))
habits.morning=false
precondition(missing(habits,"2026-12-28 09:30:00")==nil)
habits.morning=true
precondition(habits.finish(moment("2026-12-26 01:00:00")))
precondition(missing(habits,"2026-12-28 09:30:00")==nil)
habits.apply(.standard,today:"2026-12-28")
precondition(habits.timing.from==510 && habits.timing.to==570)
habits.personal=PersonalTiming(follow:false,from:540,to:645,delay:5)
habits.apply(oldDefault,today:"2026-12-28")
precondition(habits.timing.from==540 && habits.timing.to==645)
precondition(missing(habits,"2026-12-28 10:49:59")==nil)
precondition(missing(habits,"2026-12-28 10:50:00") == .arrival)
let reread=try JSONDecoder().decode(Book.self,from:JSONEncoder().encode(habits))
precondition(reread.timing==habits.timing && reread.departureShown==habits.departureShown)
print("PASS automatic and personal ranges, missed arrival, missed checkout, overnight, weekend and persistence")

var week=Book()
week.morning=true
precondition(week.workingDays.count==7)
week.weekdaysOnly=true
precondition(week.workingDays == [2,3,4,5,6])
precondition(!Book.validWeek([]) && !Book.validWeek([2,2]) && !Book.validWeek([8]))
week.workdays=[2,3,4,5,6,7]
precondition(week.unlock(sat))
precondition(missing(week,"2026-12-27 09:31:00")==nil)
precondition(missing(week,"2026-12-28 09:31:00") == .departure(sat.key))
week.workdays=[2,3,5,6,7,1]
precondition(week.unlock(moment("2026-12-27 09:00:00")))
precondition(!week.unlock(moment("2026-12-30 09:00:00")))
precondition(week.unlock(moment("2026-12-29 09:00:00")))
precondition(missing(week,"2026-12-30 09:31:00")==nil)
precondition(missing(week,"2026-12-31 09:31:00") == .departure("2026-12-29"))
precondition(week.arrive(moment("2026-12-30 11:00:00")))
precondition(week.finish(moment("2026-12-30 20:00:00")))
let customWeek=try JSONDecoder().decode(Book.self,from:JSONEncoder().encode(week))
precondition(customWeek.workingDays == week.workingDays)
week.workdays=[2,3,4,5,6,7,1]
precondition(missing(week,"2027-01-03 09:31:00") == .arrival)
week.workdays=[3]
precondition(missing(week,"2027-01-05 09:31:00") == .departure("2026-12-29"))
print("PASS legacy and custom workdays, Sunday, midweek break, manual overtime, next workday across year boundary")

var checkout=Book()
checkout.weekdaysOnly=true
checkout.morning=true
precondition(checkout.arrive(moment("2026-12-25 10:00:00")))
let monday="2026-12-28 "
precondition(missing(checkout,monday+"08:29:59")==nil)
precondition(missing(checkout,monday+"08:30:00") == .departure("2026-12-25"))
checkout.personal=PersonalTiming(follow:true,from:510,to:570,delay:1,checkoutReminder:465)
precondition(missing(checkout,"2026-12-26 07:45:00")==nil)
precondition(missing(checkout,monday+"07:44:59")==nil)
precondition(missing(checkout,monday+"07:45:00") == .departure("2026-12-25"))
checkout.apply(oldDefault,today:"2026-12-28")
precondition(checkout.timing.from==570 && checkout.timing.checkoutReminder==465)
checkout.personal?.checkoutReminder=1250
let savedCheckout=try JSONDecoder().decode(Book.self,from:JSONEncoder().encode(checkout))
precondition(missing(savedCheckout,monday+"10:31:00") == .arrival)
precondition(missing(savedCheckout,monday+"20:49:59")==nil)
precondition(missing(savedCheckout,monday+"20:50:00") == .departure("2026-12-25"))
checkout.departureShown="2026-12-25"
precondition(missing(checkout,monday+"20:51:00")==nil)
checkout.departureShown=nil
checkout.personal?.checkoutReminder=15
precondition(missing(checkout,monday+"00:14:59")==nil)
precondition(missing(checkout,monday+"00:15:00") == .departure("2026-12-25"))
precondition(checkout.finish(moment("2026-12-26 01:00:00")))
precondition(missing(checkout,monday+"00:15:00")==nil)
precondition(checkout.days["2026-12-25"]?.end==1500 && checkout.days["2026-12-26"]==nil)
print("PASS independent missed checkout time, legacy fallback, working days, clock boundaries and overnight checkout")

// Independent phone and desktop operations, including retries after a lost response.
let replicaDir=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
defer {try? FileManager.default.removeItem(at:replicaDir)}
let replica=try Ledger(replicaDir.appendingPathComponent("book.json"))
try replica.update {$0.sync=SyncHistory();return true}
let syncNow=at("23:57:00"), syncKey=syncNow.key
let base=replica.book.sync!.revision
try replica.update { $0.arrive(at("10:00:00")) }
try replica.update { $0.finish(at("18:50:00")) }
let offline=PhoneBatch(revision:base,changes:[
    PhoneChange(seq:1,base:base,action:.arrive,key:syncKey,start:585),
    PhoneChange(seq:2,base:base,action:.finish,key:syncKey,start:585,end:1170)])
let merged=try replica.exchange(offline,now:syncNow)!
precondition(merged.days[syncKey]?.start==585 && merged.days[syncKey]?.end==1170)
let recovered=try Ledger(replica.location)
let replay=try recovered.exchange(offline,now:syncNow)!
precondition(replay.revision==merged.revision && replay.acknowledged==2)
let noChange=try recovered.exchange(PhoneBatch(revision:replay.revision,changes:[]),now:syncNow)
precondition(noChange==nil)
try recovered.update {$0.edit(syncKey,605,1140,now:syncNow)}
let late=PhoneBatch(revision:replay.revision,changes:[PhoneChange(seq:3,base:replay.revision,action:.finish,key:syncKey,start:525,end:1220)])
let manual=try recovered.exchange(late,now:syncNow)!
precondition(manual.days[syncKey]?.start==605 && manual.days[syncKey]?.end==1140)
try recovered.update { $0.days.removeValue(forKey:syncKey) != nil }
let stale=try recovered.exchange(PhoneBatch(revision:manual.revision,changes:[
    PhoneChange(seq:4,base:manual.revision,action:.edit,key:syncKey,start:500,end:1230)]),now:syncNow)!
precondition(stale.days[syncKey]==nil)
let fill=try recovered.exchange(PhoneBatch(revision:stale.revision,changes:[
    PhoneChange(seq:5,base:stale.revision,action:.edit,key:syncKey,start:598,end:1130)]),now:syncNow)!
precondition(fill.days[syncKey]?.start==598)
let remove=try recovered.exchange(PhoneBatch(revision:fill.revision,changes:[
    PhoneChange(seq:6,base:fill.revision,action:.remove,key:syncKey)]),now:syncNow)!
precondition(remove.days.isEmpty && recovered.book.skipped==syncKey)
let invalid=PhoneBatch(revision:remove.revision,changes:[
    PhoneChange(seq:7,base:remove.revision,action:.arrive,key:syncKey,start:560),
    PhoneChange(seq:8,base:remove.revision,action:.edit,key:"2027-02-30",start:550)])
precondition((try? recovered.exchange(invalid,now:syncNow))==nil)
precondition(recovered.book.days.isEmpty && recovered.book.sync?.acknowledged==6)
let settings=try recovered.exchange(PhoneBatch(revision:remove.revision,changes:[
    PhoneChange(seq:7,base:remove.revision,action:.workdays,workdays:[2,3,4,5,6]),
    PhoneChange(seq:8,base:remove.revision,action:.schedule,plan:oldDefault)]),now:syncNow)!
precondition(settings.workdays.count==5 && settings.plan.typical==600)
print("PASS LAN offline merge, idempotent retry, manual precedence, tombstones, rollback, workdays and schedule")

do {
    let now=at("20:00:00"),key=now.key
    var day=Book()
    precondition(day.edit(key,nil,nil,now:now,leave:.full))
    let full=day.days[key]!
    precondition(full.fulfilled && full.start==nil && full.worked(at:1200)==0 && full.countdown(at:now)==nil)
    precondition(!day.unlock(at("09:00:00")) && !day.arrive(now))
    precondition(day.edit(key,nil,nil,now:now) && day.days[key]==nil)
    precondition(day.edit(key,nil,nil,now:now,leave:.afternoon))
    precondition(day.unlock(at("09:00:00")) && day.finish(at("11:59:00")))
    precondition(!day.days[key]!.fulfilled && day.days[key]?.status(at:719)=="早退")
    precondition(day.edit(key,540,720,now:now,leave:.afternoon) && day.days[key]!.fulfilled)
    precondition(day.edit(key,810,1110,now:now,leave:.morning) && day.days[key]!.fulfilled)
    precondition(day.edit(key,811,1170,now:now,leave:.morning) && !day.days[key]!.fulfilled)
    let continuous=Schedule(lunch:false,automatic:true,typical:540,minimum:1020,flexible:true)
    precondition(continuous.requiredPeriod(.morning)==780..<1020 && continuous.requiredPeriod(.afternoon)==540..<780)
    let src=replicaDir.appendingPathComponent("leave.json")
    let ledger=try Ledger(src)
    try ledger.update{$0.sync=SyncHistory();return true}
    let rev=ledger.book.sync!.revision
    let snapshot=try ledger.exchange(PhoneBatch(revision:rev,changes:[
        PhoneChange(seq:1,base:rev,action:.edit,key:"2026-12-22",leave:.full),
        PhoneChange(seq:2,base:rev,action:.edit,key:key,leave:.morning),
        PhoneChange(seq:3,base:rev,action:.arrive,key:key,start:810),
        PhoneChange(seq:4,base:rev,action:.finish,key:key,start:810,end:1110)]),now:now)!
    precondition(snapshot.days[key]?.fulfilled==true && snapshot.days[key]?.leave == .morning)
    precondition(snapshot.days["2026-12-22"]?.fulfilled==true)
    let imp=try RecordImport(files:[src],book:Book(),now:now)
    precondition(imp.additions.count==2)
    print("PASS leave coverage, early checkout, automatic punch, offline pairing and import")
}
