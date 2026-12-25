import AppKit
import CoreImage

@MainActor
extension RanchDiary {
    var syncFolder:URL {
        ledger.location.deletingLastPathComponent().appendingPathComponent("局域网同步",isDirectory:true)
    }
    var selectedIP:String? {
        guard let ip=UserDefaults.standard.string(forKey:"lanDirectIP"),LANIdentity.isLANAddress(ip) else{return nil}
        return ip
    }
    func startLAN() {
        guard server==nil,!preview,!startingLAN else{return}
        guard let host=selectedIP ?? LANIdentity.localName() else {lanState="请先在系统设置中设置本地主机名";displayLAN();return}
        let dir=syncFolder
        startingLAN=true; lanState="正在准备本机证书…";displayLAN()
        Task {
            defer {startingLAN=false;displayLAN()}
            do {
                let tls=try await Task.detached {try LANIdentity(folder:dir,host:host)}.value
                let svc=LANServer(tls,folder:dir,ledger:ledger,resources:Bundle.main.resourceURL!)
                svc.status={ [weak self] value in
                    self?.lanState=value;self?.displayLAN()
                }
                svc.changed={ [weak self] in self?.refresh();self?.displayLAN() }
                svc.weather={ [weak self] in self?.ledger.book.weather == false ? nil : self?.weather }
                try svc.start()
                server=svc
                lanState="正在连接…"
                UserDefaults.standard.set(true,forKey:"lanEnabled")
            } catch {lanState="启动失败，请检查本机名称、证书或端口"}
        }
    }
    func handleLAN(_ action:String) {
        if preview && action != "info" {return}
        if action.hasPrefix("route:") {
            guard !startingLAN,server?.paired == false,
                  !FileManager.default.fileExists(atPath:syncFolder.appendingPathComponent("phone.digest").path) else{return}
            let ip=String(action.dropFirst(6))
            guard ip.isEmpty || LANIdentity.addresses().contains(ip) else {displayLAN();return}
            if ip.isEmpty {UserDefaults.standard.removeObject(forKey:"lanDirectIP")}
            else {UserDefaults.standard.set(ip,forKey:"lanDirectIP")}
            server?.stop();server=nil
            startLAN()
            return
        }
        switch action {
        case "start":startLAN()
        case "stop":
            UserDefaults.standard.set(false,forKey:"lanEnabled")
            server?.stop();server=nil;lanState="未开启"
        case "code":
            guard let server,!server.paired else{return}
            server.newCode()
            DispatchQueue.main.asyncAfter(deadline:.now()+301){[weak self] in self?.displayLAN()}
        case "forget":
            do {try server?.forget()} catch {message("解除配对失败，请重试")}
        case "cert":
            if let url=server?.tls.certificate { NSWorkspace.shared.activateFileViewerSelecting([url]) }
        case "copy":
            if let url=server?.origin {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(url,forType:.string)
            }
        default: break
        }
        displayLAN()
    }
    func displayLAN() {
        guard ready else{return}
        let svc=server
        let summary=svc?.lastSync.map { "最近同步 "+DateFormatter.localizedString(from:$0,dateStyle:.short,timeStyle:.short) }
        let address=svc?.origin ?? ""
        if cachedQR?.0 != address {cachedQR=(address,address.isEmpty ? "" : Self.pairQR(address))}
        let ips=LANIdentity.addresses()
        let unavailable=svc != nil && (selectedIP.map{!ips.contains($0)} ?? false)
        let info=["status":unavailable ? "所选 IP 已离线，请先恢复原网络" : lanState,
                  "ips":ips.joined(separator:","),"ip":selectedIP ?? "","inactive":unavailable ? "1":"","origin":address,"code":svc?.code ?? "",
                  "busy":startingLAN ? "1":"","paired":svc?.paired==true ? "1":"",
                  "last":summary ?? "",
                  "qr":cachedQR?.1 ?? ""]
        if let data=try? JSONEncoder().encode(info) {js("displayLAN("+String(decoding:data,as:UTF8.self)+")")}
    }
    static func pairQR(_ url:String)->String {
        guard let qr=CIFilter(name:"CIQRCodeGenerator",parameters:["inputMessage":Data((url+"/").utf8),"inputCorrectionLevel":"M"])?.outputImage?.transformed(by:CGAffineTransform(scaleX:6,y:6)),
              let cg=CIContext().createCGImage(qr,from:qr.extent),
              let bytes=NSBitmapImageRep(cgImage:cg).representation(using:.png,properties:[:]) else{return ""}
        return "data:image/png;base64,"+bytes.base64EncodedString()
    }
}
