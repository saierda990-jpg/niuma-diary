import AppKit
import UniformTypeIdentifiers

@MainActor
extension RanchDiary {
    func chooseRecords() {
        guard !choosingRecords else {return}
        choosingRecords=true
        pendingImport=nil
        defer { choosingRecords=false }
        let urls:[URL]
        if preview,let folder=previewFolder {
            urls=[folder.appendingPathComponent("sample.json")]
        } else {
            let picker=NSOpenPanel()
            picker.title="数据导入"
            picker.message="选择牛马日记的 records.json 或备份文件。旧版「打卡」请同时选择 arrivals.txt 和 departures.txt。"
            picker.prompt="预览导入"
            picker.canChooseDirectories=false
            picker.canChooseFiles=true
            picker.allowsMultipleSelection=true
            picker.allowedContentTypes=[.json,.plainText]
            panel.performClose(nil)
            NSApp.activate(ignoringOtherApps:true)
            let result=picker.runModal()
            show()
            js("select('settings')")
            guard result == .OK else {return}
            urls=picker.urls
        }
        do {
            let plan=try RecordImport(files:urls,book:ledger.book,now:current)
            let keys=plan.additions.keys.sorted()
            let range=keys.isEmpty ? "" : keys.count==1 ? keys[0] : keys[0]+" 至 "+keys[keys.count-1]
            if !keys.isEmpty { pendingImport=plan }
            presentImport(count:keys.count,duplicates:plan.duplicates,invalid:plan.invalid,detail:range)
        } catch let error as RecordImport.Issue {
            presentImport(detail:error.message)
        } catch {
            presentImport(detail:"读取失败，请检查文件后重试。")
        }
    }

    private func presentImport(count:Int=0,duplicates:Int=0,invalid:Int=0,detail:String) {
        guard let text=try? JSONEncoder().encode(detail) else {return}
        js("previewImport(\(count),\(duplicates),\(invalid),\(String(decoding:text,as:UTF8.self)))")
    }

    func confirmImport() {
        guard let plan=pendingImport else {return}
        pendingImport=nil
        do {
            let count=try ledger.importRecords(plan)
            refresh()
            message(count>0 ? "已导入 \(count) 天打卡记录" : "已有记录，无需导入")
        } catch {
            presentImport(detail:"备份或保存失败，原记录已保留。请检查磁盘空间和文件权限。")
        }
    }
}
