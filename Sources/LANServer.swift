import Foundation
import Network
import CryptoKit
import Security

// A single, opt-in LAN endpoint. Only the packaged interface is public.
// No record files, file paths, HTTP redirects, cross-origin calls or URL tokens.
// All listener and connection callbacks run on the main queue alongside Ledger.
final class LANServer {
    static let port:UInt16=38437
    let tls:LANIdentity, ledger:Ledger, resources:URL, authFile:URL
    private var listener:NWListener?
    private var retry:DispatchWorkItem?
    private var retryDelay=3
    private var active=[ObjectIdentifier:NWConnection]()
    private var digest:Data?
    private var attempts=0
    private(set) var expires=Date.distantPast
    private var pin=""
    private(set) var lastSync:Date?
    var code:String { Date()<expires ? pin : "" }
    var paired:Bool {digest != nil}
    var origin:String {"https://"+tls.host+":"+String(Self.port)}
    var changed:(()->Void)?
    var status:((String)->Void)?
    var weather:(()->(report:CityWeather?,pending:Bool))?
    init(_ tls:LANIdentity,folder:URL,ledger:Ledger,resources:URL) throws {
        self.tls=tls; self.ledger=ledger; self.resources=resources
        authFile=folder.appendingPathComponent("phone.digest")
        // Never treat unreadable pairing data as permission to pair another device.
        do {
            let stored=try Data(contentsOf:authFile)
            guard stored.count==SHA256.byteCount else {throw CocoaError(.fileReadCorruptFile)}
            digest=stored
        } catch CocoaError.fileReadNoSuchFile {digest=nil}
    }
    func newCode() {
        attempts=0
        let previous=pin
        repeat {pin=String(format:"%04d",Int.random(in:0...9999))} while pin==previous
        expires=Date().addingTimeInterval(300)
    }
    func forget() throws {
        if FileManager.default.fileExists(atPath:authFile.path){try FileManager.default.removeItem(at:authFile)}
        digest=nil; pin="";lastSync=nil
    }
    // A listener in .waiting follows path changes itself. Only failed or
    // unexpectedly cancelled listeners need replacement. Keep the same pairing.
    func start() {
        guard listener==nil else {return}
        retry?.cancel();retry=nil
        status?("正在连接…")
        do {try listen()} catch {scheduleRetry()}
    }
    private func scheduleRetry() {
        guard retry==nil else {return}
        let work=DispatchWorkItem { [weak self] in
            guard let self,self.retry != nil else {return}
            self.retry=nil
            self.start()
        }
        retry=work
        DispatchQueue.main.asyncAfter(deadline:.now() + .seconds(retryDelay),execute:work)
        retryDelay=min(60,retryDelay*2)
        status?("正在重连…")
    }
    private func listen() throws {
        let opts=NWProtocolTLS.Options()
        guard let id=sec_identity_create(tls.identity) else {throw LANIdentity.Issue.key}
        sec_protocol_options_set_local_identity(opts.securityProtocolOptions,id)
        sec_protocol_options_set_min_tls_protocol_version(opts.securityProtocolOptions,.TLSv12)
        let params=NWParameters(tls:opts)
        params.includePeerToPeer=false
        params.prohibitedInterfaceTypes=[.cellular,.other]
        if tls.host=="localhost" {params.requiredInterfaceType = .loopback}
        let l=try NWListener(using:params,on:NWEndpoint.Port(rawValue:Self.port)!)
        listener=l
        l.stateUpdateHandler={ [weak self,weak l] state in
            guard let self,let l,self.listener===l else{return}
            switch state {
            case .ready:
                self.retryDelay=3
                self.status?("已开启")
            case .failed,.cancelled:
                self.listener=nil
                l.cancel()
                self.scheduleRetry()
            case .waiting:self.status?("等待局域网连接")
            default:break
            }
        }
        l.newConnectionHandler={ [weak self,weak l] c in
            guard let self,let l,self.listener===l,self.active.count<24,
                  case .hostPort(let host,_)=c.endpoint,Self.local(host) else {c.cancel();return}
            let key=ObjectIdentifier(c)
            self.active[key]=c
            c.stateUpdateHandler={ [weak self] state in
                switch state {
                case .cancelled,.failed:self?.active[key]=nil
                default:break
                }
            }
            c.start(queue:.main)
            self.read(c,Data())
            DispatchQueue.main.asyncAfter(deadline:.now()+12){ [weak c] in c?.cancel() }
        }
        l.start(queue:.main)
    }
    private static func local(_ host:NWEndpoint.Host)->Bool {
        switch host {
        case .ipv4(let ip):
            let a=ip.rawValue
            return ip.isLoopback || ip.isLinkLocal || a[0]==10 || (a[0]==192 && a[1]==168) ||
                (a[0]==172 && (16...31).contains(a[1]))
        case .ipv6(let ip):
            return ip.isLoopback || ip.isLinkLocal || (ip.rawValue[0] & 0xfe)==0xfc
        default:return false
        }
    }
    func stop() {
        retry?.cancel();retry=nil
        let old=listener
        listener=nil;old?.cancel();pin=""
        for c in active.values {c.cancel()}
        active.removeAll()
    }
    private func read(_ c:NWConnection,_ previous:Data) {
        c.receive(minimumIncompleteLength:1,maximumLength:65536){[weak self] data,_,done,error in
            guard let self,self.listener != nil,let data,error==nil else {c.cancel();return}
            var buf=previous; buf.append(data)
            guard buf.count<1_100_000 else {c.cancel();return}
            guard let split=buf.range(of:Data("\r\n\r\n".utf8)) else {
                if done || buf.count>16384 {c.cancel()} else {self.read(c,buf)}
                return
            }
            guard split.lowerBound<=16384,let raw=String(data:buf[..<split.lowerBound],encoding:.utf8) else {c.cancel();return}
            let lines=raw.components(separatedBy:"\r\n"),request=lines[0].split(separator:" ")
            var headers=[String:String]()
            for line in lines.dropFirst(){
                let parts=line.split(separator:":",maxSplits:1,omittingEmptySubsequences:false)
                guard parts.count==2 else {c.cancel();return}
                let name=parts[0].lowercased()
                if ["content-length","host","origin","authorization"].contains(name), headers[name] != nil {c.cancel();return}
                headers[name]=parts[1].trimmingCharacters(in:.whitespaces)
            }
            guard request.count==3, headers["transfer-encoding"]==nil,
                  let n=Int(headers["content-length"] ?? "0"),(0...1048576).contains(n),
                  "https://"+(headers["host"] ?? "").lowercased()==self.origin else {c.cancel();return}
            let received=buf.count-split.upperBound
            if received<n && !done {self.read(c,buf);return}
            guard received==n else {c.cancel();return}
            let path=String(request[1])
            if request[0]=="GET" {self.asset(c,path);return}
            guard request[0]=="POST",headers["origin"]==self.origin,
                  headers["content-type"]=="application/json",n>0 else {self.reply(c,403);return}
            self.post(c,path,headers["authorization"] ?? "",Data(buf.suffix(n)))
        }
    }
    private func asset(_ c:NWConnection,_ path:String) {
        let name=path=="/" ? "index.html":String(path.dropFirst())
        let files=["index.html","panel.css","mobile.css","panel.js","pasture.js","ranch.js","weather.js","golf-course.png","mobile.js","sw.js","app.webmanifest","touch.png"]
        let types=["html":"text/html; charset=utf-8","css":"text/css","js":"text/javascript","png":"image/png","webmanifest":"application/manifest+json"]
        guard path.first=="/",files.contains(name),let ext=name.split(separator:".").last,
              let type=types[String(ext)],let content=try? Data(contentsOf:resources.appendingPathComponent(name)) else {reply(c,404);return}
        reply(c,200,content,type)
    }
    private func post(_ c:NWConnection,_ path:String,_ auth:String,_ body:Data) {
        guard auth.hasPrefix("Bearer "),auth.count==71, auth.dropFirst(7).allSatisfy({$0.isHexDigit}) else {reply(c,401);return}
        let hash=Data(SHA256.hash(data:Data(auth.utf8)))
        do {
            if path=="/pair" {
                guard !paired,!code.isEmpty,attempts<5 else {reply(c,403);return}
                attempts+=1
                guard let info=try? JSONDecoder().decode([String:String].self,from:body),info["code"]==code else {
                    if attempts>=5 {pin="";changed?()}
                    reply(c,403);return
                }
                try ledger.update { book in
                    if book.sync==nil {book.sync=SyncHistory()}
                    book.sync?.acknowledged=0
                    return true
                }
                try hash.write(to:authFile,options:.atomic)
                digest=hash;pin=""
                changed?()
                reply(c,200,Data("{}".utf8));return
            }
            guard hash==digest else {reply(c,401);return}
            // Keep author QR images out of the public LAN shell and its offline cache.
            if path=="/author/reward" || path=="/author/contact" {
                let reward=path=="/author/reward"
                let file=reward ? "author-reward.png":"author-contact.png"
                let bytes=try Data(contentsOf:resources.appendingPathComponent(file))
                let image="data:image/png;base64,"+bytes.base64EncodedString()
                reply(c,200,try JSONEncoder().encode(["image":image]))
                return
            }
            guard path=="/sync" else {reply(c,401);return}
            let batch=try JSONDecoder().decode(PhoneBatch.self,from:body)
            let now=Moment(Date(),rollover:ledger.book.rules.rollover)
            let snapshot=try ledger.exchange(batch,now:now)
            struct Response:Encodable {
                let snapshot:PhoneSnapshot?, sky:CityWeather?
                let cityOffset:Int, version:String?, skyPending:Bool
            }
            let city=ledger.book.city ?? .shenzhen
            let offset=TimeZone(identifier:city.timezone)?.secondsFromGMT(for:Date()) ?? 28800
            let version=Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String
            let current=weather?()
            let response=try JSONEncoder().encode(Response(snapshot:snapshot,sky:current?.report,
                cityOffset:offset,version:version,skyPending:current?.pending ?? false))
            lastSync=Date()
            if snapshot != nil {changed?()}
            reply(c,200,response)
        } catch { reply(c,409) }
    }
    private func reply(_ c:NWConnection,_ status:Int,_ data:Data=Data(),_ type:String="application/json") {
        let lines=["HTTP/1.1 "+String(status)+(status==200 ? " OK":" Error"),"Content-Type: "+type,
                   "Content-Length: "+String(data.count),"Connection: close","Cache-Control: no-store",
                   "X-Content-Type-Options: nosniff","Referrer-Policy: no-referrer","X-Frame-Options: DENY",
                   "Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'"]
        var res=Data((lines.joined(separator:"\r\n")+"\r\n\r\n").utf8);res.append(data)
        c.send(content:res,completion:.contentProcessed{_ in c.cancel()})
    }
}
