import Foundation

// The Mac assigns revisions, so the two devices need no shared wall clock.
// Persist the acknowledged sequence with the records in the same atomic write.
struct SyncHistory: Codable {
    var revision=0, acknowledged=0
    var edits=[String:Int](), deleted=[String:Int]()
    mutating func markEdit(_ key:String) { edits[key]=revision+1 }
}

struct PhoneChange: Codable {
    enum Kind:String,Codable {case arrive,finish,edit,remove,schedule,workdays}
    let seq:Int, base:Int, action:Kind
    var key:String?
    var start:Int?, end:Int?
    var clearEnd:Bool?
    var leave:Leave?
    var clearLeave:Bool?
    var plan:Schedule?
    var workdays:[Int]?
}

struct PhoneBatch: Codable {
    let revision:Int
    let changes:[PhoneChange]
}

struct PhoneSnapshot: Encodable {
    let revision:Int, acknowledged:Int
    let days:[String:Shift], plan:Schedule, workdays:[Int]
    let legacy=Schedule()
    let city:City
    let weather:Bool
    init(_ book:Book) {
        revision=book.sync?.revision ?? 0
        acknowledged=book.sync?.acknowledged ?? 0
        days=book.days; plan=book.rules; workdays=book.workingDays
        city=book.city ?? .shenzhen; weather=book.weather != false
    }
}

extension Ledger {
    enum SyncError:Error {case invalid, mismatch}
    func exchange(_ batch:PhoneBatch, now:Moment) throws -> PhoneSnapshot? {
        guard let history=book.sync, batch.revision<=history.revision,
              batch.changes.count<=2048 else { throw SyncError.mismatch }
        let pending=batch.changes.filter{$0.seq>history.acknowledged}
        if !pending.isEmpty {
            try update { copy in
                for op in pending {
                    guard op.seq==(copy.sync?.acknowledged ?? 0)+1, op.base>=0,
                          op.base<=history.revision, copy.accept(op,at:now,history:history) else {return false}
                    copy.sync?.acknowledged=op.seq
                }
                return true
            }
            guard book.sync?.acknowledged==pending.last?.seq else {throw SyncError.invalid}
        }
        if batch.changes.isEmpty && batch.revision==history.revision {return nil}
        return PhoneSnapshot(book)
    }
}

extension Book {
    fileprivate mutating func accept(_ op:PhoneChange,at now:Moment,history:SyncHistory) -> Bool {
        if op.action == .workdays {
            guard let values=op.workdays, Self.validWeek(values) else{return false}
            workdays=values; weekdaysOnly=Set(values)==Set(2...6)
            return true
        }
        if op.action == .schedule {
            guard let r=op.plan,r.valid,r.automatic,r.flexible != nil,
                  r.hours==r.goal, r.rollover==min(360,max(0,r.typical-30)),
                  !r.lunch || (r.lunchFrom>=r.typical && r.lunchTo<r.minimum) else{return false}
            if let s=days[now.key],let start=s.start,s.end==nil && !(r.rollover..<1440+r.rollover).contains(start) {return false}
            apply(r,today:now.key)
            return true
        }
        guard let key=op.key,key.utf8.count==10,key<=now.key else{return false}
        let fmt=DateFormatter()
        fmt.locale=Locale(identifier:"en_US_POSIX"); fmt.dateFormat="yyyy-MM-dd"
        guard let date=fmt.date(from:key),fmt.string(from:date)==key else{return false}
        // A phone that has not observed a deletion cannot resurrect that day.
        if (history.deleted[key] ?? 0)>op.base {return true}
        if op.action == .remove {
            days[key]=nil
            sync?.deleted[key]=history.revision+1
            if key==now.key {skipped=key}
            return true
        }
        let old=days[key], r=old?.rules ?? rules
        let edited=(history.edits[key] ?? 0)>op.base
        if op.action == .edit && op.start==nil {
            guard op.end==nil,op.leave != nil || op.clearLeave==true else {return false}
            if edited {return true}
            var row=old ?? Shift(start:nil,schedule:r)
            row.leave=op.leave
            if row.start==nil && row.leave==nil {
                days[key]=nil
                sync?.deleted[key]=history.revision+1
            } else {days[key]=row}
            return true
        }
        guard let start=op.start,(r.rollover..<1440+r.rollover).contains(start),
              op.end.map({$0>=start && $0<1440+r.rollover}) ?? true,
              key<now.key || (op.end ?? start)<=now.minute else {return false}
        if op.action == .edit {
            // Explicit edits supersede punches. Keep a newer desktop correction
            // when both devices independently edited the same record.
            if edited {return true}
            // A start-only edit made while offline can reach the Mac the next day.
            guard op.end.map({$0>start}) ?? true else{return false}
            let keep=old?.start==start && old?.automatic==true
            let finish=op.clearEnd==true ? nil : op.end ?? (old?.end).flatMap { $0>=start ? $0:nil }
            days[key]=Shift(start:start,end:finish,automatic:keep,schedule:old==nil ? rules:old?.schedule,leave:op.clearLeave==true ? nil:op.leave ?? old?.leave)
            return true
        }
        guard (op.action == .finish)==(op.end != nil) else{return false}
        var row=old ?? Shift(start:start,schedule:rules)
        if row.start==nil || (!edited && start<(row.start ?? start)) {row.start=start; row.automatic=false}
        if let end=op.end,let arrival=row.start,end>=arrival,(!edited || row.end==nil) {
            row.end=max(row.end ?? end,end)
        }
        days[key]=row
        return true
    }
}
