import Foundation

// Import only shifts, never another Mac's settings, reminders or location.
struct RecordImport {
    private struct Archive: Decodable { let days:[String:Shift] }
    private(set) var additions=[String:Shift]()
    private(set) var duplicates=0
    private(set) var invalid=0
    enum Issue: Error {
        case selection, unreadable, format
        var message: String {
            switch self {
            case .selection: return "请选择一个记录 JSON，或同时选择 arrivals.txt 和 departures.txt。"
            case .unreadable: return "无法读取文件，请选择本地的打卡记录。"
            case .format: return "未识别到打卡记录，请检查文件格式。"
            }
        }
    }
    private static func read(_ url:URL) throws -> Data {
        guard url.isFileURL, let info=try? url.resourceValues(forKeys:[.isRegularFileKey,.fileSizeKey]),
              info.isRegularFile==true, let size=info.fileSize,size<=16*1024*1024,
              let data=try? Data(contentsOf:url) else { throw Issue.unreadable }
        return data
    }
    init(files:[URL],book:Book,now:Moment) throws {
        let days:[String:Shift]
        let fmt=DateFormatter()
        fmt.locale=Locale(identifier:"en_US_POSIX")
        fmt.dateFormat="yyyy-MM-dd"
        fmt.isLenient=false
        if files.count==1,let file=files.first,file.pathExtension.lowercased()=="json" {
            let data=try Self.read(file)
            guard let archive=try? JSONDecoder().decode(Archive.self,from:data) else {throw Issue.format}
            days=archive.days
        } else if files.count==2,
                  let a=files.first(where:{$0.lastPathComponent=="arrivals.txt"}),
                  let z=files.first(where:{$0.lastPathComponent=="departures.txt"}),
                  a.deletingLastPathComponent()==z.deletingLastPathComponent() {
            let starts=try Self.timestamps(a,rollover:book.rules.rollover)
            let ends=try Self.timestamps(z,rollover:book.rules.rollover)
            var rows=[String:Shift]()
            for (key,start) in starts {
                rows[key]=Shift(start:start,end:ends[key],schedule:book.rules)
            }
            invalid=ends.keys.filter{starts[$0]==nil}.count
            days=rows
        } else { throw Issue.selection }
        for (key,row) in days {
            if book.days[key] != nil { duplicates+=1;continue }
            let r=row.rules
            guard key.count==10,let date=fmt.date(from:key),fmt.string(from:date)==key,key<=now.key,
                  r.valid else {invalid+=1;continue}
            if let start=row.start {
                guard (r.rollover..<(1440+r.rollover)).contains(start),
                      row.end.map({$0>start && $0<1440+r.rollover}) ?? true,
                      key<now.key || (row.end ?? start)<=now.minute
                else {invalid+=1;continue}
            } else if row.leave==nil || row.end != nil {invalid+=1;continue}
            additions[key]=row
        }
    }
    // The old app stores a local timestamp per line, in separate arrival
    // and departure files. Group early-morning departures by workday.
    private static func timestamps(_ file:URL,rollover:Int) throws -> [String:Int] {
        guard let text=String(data:try read(file),encoding:.utf8) else {throw Issue.format}
        let local=["yyyy-MM-dd HH:mm:ss","yyyy-MM-dd HH:mm"].map { format in
            let f=DateFormatter()
            f.locale=Locale(identifier:"en_US_POSIX")
            f.dateFormat=format
            f.isLenient=false
            return f
        }
        let iso=ISO8601DateFormatter()
        let precise=ISO8601DateFormatter()
        precise.formatOptions=[.withInternetDateTime,.withFractionalSeconds]
        var rows=[String:Int]()
        for line in text.split(whereSeparator:{$0.isNewline}) {
            let raw=line.trimmingCharacters(in:.whitespaces.union(CharacterSet(charactersIn:"\u{feff}")))
            if raw.isEmpty {continue}
            let f=local[raw.count==16 ? 1:0]
            let value=f.date(from:raw).flatMap{f.string(from:$0)==raw ? $0:nil}
            guard let date=value ?? iso.date(from:raw) ?? precise.date(from:raw) else {throw Issue.format}
            let m=Moment(date,rollover:rollover)
            rows[m.key]=m.minute
        }
        return rows
    }
}

extension Ledger {
    // Recheck against the current in-memory book in case an unlock occurred
    // while the confirmation was open. Copy the previous file before writing.
    func importRecords(_ plan:RecordImport) throws -> Int {
        let added=plan.additions.filter{ book.days[$0.key]==nil }
        guard !added.isEmpty else {return 0}
        let fm=FileManager.default
        if fm.fileExists(atPath:location.path) {
            let backups=location.deletingLastPathComponent().appendingPathComponent("导入备份",isDirectory:true)
            try fm.createDirectory(at:backups,withIntermediateDirectories:true)
            let name="records-"+String(Int(Date().timeIntervalSince1970))+"-"+UUID().uuidString.prefix(8)+".json"
            try fm.copyItem(at:location,to:backups.appendingPathComponent(String(name)))
        }
        try update { book in
            book.days.merge(added){existing,_ in existing}
            return true
        }
        return added.count
    }
}
