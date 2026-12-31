import AppKit
import CoreImage

@MainActor
extension RanchDiary {
    var syncFolder:URL {
        ledger.location.deletingLastPathComponent().appendingPathComponent("局域网同步",isDirectory:true)
    }
    // Keep the original web origin for phones already paired using a numeric address.
    private var pairedAddress:String? {
        guard FileManager.default.fileExists(atPath:syncFolder.appendingPathComponent("phone.digest").path),
              let ip=UserDefaults.standard.string(forKey:"lanDirectIP"),LANIdentity.isLANAddress(ip) else{return nil}
        return ip
    }
    var lanEnabled:Bool { !preview && UserDefaults.standard.bool(forKey:"lanEnabled") }
    func startLAN() {
        guard lanEnabled,!startingLAN else{return}
        if let server {server.start();return}
        guard let host=pairedAddress ?? LANIdentity.localName() else {lanState="请先在系统设置中设置本地主机名";displayLAN();return}
        let dir=syncFolder
        startingLAN=true; lanState="正在准备本机证书…";displayLAN()
        Task {
            defer {startingLAN=false;displayLAN()}
            do {
                let tls=try await Task.detached {try LANIdentity(folder:dir,host:host)}.value
                let svc=try LANServer(tls,folder:dir,ledger:ledger,resources:Bundle.main.resourceURL!)
                svc.status={ [weak self] value in
                    self?.lanState=value;self?.displayLAN()
                }
                svc.changed={ [weak self] in self?.refresh();self?.displayLAN() }
                svc.weather={ [weak self] in
                    guard let self, self.ledger.book.weather != false else {return nil}
                    // A paired phone may be the only visible client of the pasture.
                    self.syncSky(phoneRequested:true)
                    return self.weather
                }
                if !svc.paired {UserDefaults.standard.removeObject(forKey:"lanDirectIP")}
                server=svc
                svc.start()
            } catch {lanState="暂时无法读取证书或配对信息，将自动重试"}
        }
    }
    func handleLAN(_ action:String) {
        if preview && action != "info" {return}
        switch action {
        case "start":
            UserDefaults.standard.set(true,forKey:"lanEnabled")
            startLAN()
        case "forget":
            guard let current=server,current.paired else {displayLAN();return}
            do {try current.forget()}
            catch {message("解除配对失败，请重试");return}
            current.stop();server=nil;lanState="未开启"
            UserDefaults.standard.removeObject(forKey:"lanDirectIP")
            UserDefaults.standard.set(false,forKey:"lanEnabled")
        case "code":
            guard let server,!server.paired,lanState=="已开启" else{return}
            server.newCode()
            DispatchQueue.main.asyncAfter(deadline:.now()+301){[weak self] in self?.displayLAN()}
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
        let info=["enabled":lanEnabled ? "1":"","status":lanState,"origin":address,"code":svc?.code ?? "",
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
