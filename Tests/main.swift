import Foundation
func moment(_ s: String) -> Moment {
    let f = DateFormatter()
    f.locale = Locale(identifier:"en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd HH:mm:ss"
    return Moment(f.date(from:s)!)
}
func at(_ s: String) -> Moment { moment("2026-12-24 " + s) }
let first = at("09:30:00"), last = at("10:45:59")
for (t, expected) in [("09:29:59",false),("09:30:00",true),("10:00:00",true),("10:45:59",true),("10:46:00",false),("22:05:00",false)] {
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
let sat = moment("2026-12-26 09:45:00")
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
precondition(morning.worked(at:now.minute)==31)
precondition(morning.countdown(at:now)=="距午休 00:56:00")
precondition(morning.countdown(at:at("11:04:01"))=="距午休 00:55:59")
precondition(morning.worked(at:720)==morning.worked(at:810))
precondition(morning.countdown(at:at("12:00:00"))=="午休剩余 01:30:00")
precondition(morning.countdown(at:at("13:30:00"))=="距下班 06:33:00")
precondition(morning.countdown(at:at("20:02:59"))=="距下班 00:00:01")
precondition(morning.countdown(at:at("20:03:00"))=="可下班")
precondition(morning.countdown(at:at("20:03:01"))=="可下班")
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
precondition(Shift(start:633,schedule:flex).countdown(at:at("18:30:00"))=="可下班")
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
