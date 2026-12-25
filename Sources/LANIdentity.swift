import Foundation
import Network
import Security
import SystemConfiguration

struct LANIdentity {
    let host:String, identity:SecIdentity, certificate:URL
    static func localName() -> String? {
        guard let name=SCDynamicStoreCopyLocalHostName(nil) as String?,!name.isEmpty else {return nil}
        return name.lowercased()+".local"
    }
    static func isLANAddress(_ host:String) -> Bool {
        guard let ip=IPv4Address(host),ip.rawValue.map({String($0)}).joined(separator:".")==host else{return false}
        let a=ip.rawValue
        return a[0]==10 || (a[0]==192 && a[1]==168) || (a[0]==172 && (16...31).contains(a[1]))
    }
    enum Issue:Error { case name,generate,key }
    init(folder:URL,host:String) throws {
        guard Self.isLANAddress(host) || host.range(of:"^[a-z0-9-]{1,63}[.]local$|^localhost$",options:.regularExpression) != nil else {throw Issue.name}
        self.host=host
        let base=folder.appendingPathComponent(host)
        let share=base.appendingPathComponent("仅发送此证书")
        let keyFile=base.appendingPathComponent("identity.der"), server=base.appendingPathComponent("server.der")
        certificate=share.appendingPathComponent("Niuma-"+host+".cer")
        let fm=FileManager.default
        try fm.createDirectory(at:base,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        try fm.createDirectory(at:share,withIntermediateDirectories:true)
        if !fm.fileExists(atPath:server.path) {
            try Self.generate(host,certificate,keyFile,server)
        }
        let key=try Data(contentsOf:keyFile), cert=try Data(contentsOf:server)
        let attrs=[kSecAttrKeyType:kSecAttrKeyTypeRSA,kSecAttrKeyClass:kSecAttrKeyClassPrivate] as CFDictionary
        guard let privateKey=SecKeyCreateWithData(key as CFData,attrs,nil),
              let leaf=SecCertificateCreateWithData(nil,cert as CFData),
              let id=SecIdentityCreate(nil,leaf,privateKey) else {throw Issue.key}
        identity=id
        guard fm.isReadableFile(atPath:certificate.path) else {throw Issue.key}
    }
    // No shell, no login keychain changes. The one-use signing key only lives in
    // memory and pipes. The private key on disk is for this TLS endpoint only.
    private static func generate(_ host:String,_ root:URL,_ key:URL,_ server:URL) throws {
        let fm=FileManager.default, dir=fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at:dir,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
        defer {try? fm.removeItem(at:dir)}
        func run(_ args:[String],_ input:Data=Data()) throws -> Data {
            let p=Process(),source=Pipe(),result=Pipe()
            p.executableURL=URL(fileURLWithPath:"/usr/bin/openssl")
            p.currentDirectoryURL=dir; p.arguments=args
            p.standardInput=source; p.standardOutput=result; p.standardError=FileHandle.nullDevice
            try p.run()
            source.fileHandleForWriting.write(input); source.fileHandleForWriting.closeFile()
            let out=result.fileHandleForReading.readDataToEndOfFile()
            p.waitUntilExit()
            guard p.terminationStatus==0 else {throw Issue.generate}
            return out
        }
        let ca=try run(["genrsa","2048"])
        let direct=isLANAddress(host)
        let name=(direct ? "Niuma IP "+host+" " : "Niuma Diary ")+String(UUID().uuidString.prefix(8))
        let rootPEM=try run(["req","-new","-x509","-sha256","-days","825","-key","/dev/stdin","-subj","/CN="+name,"-addext","basicConstraints=critical,CA:TRUE,pathlen:0","-addext","keyUsage=critical,keyCertSign,cRLSign","-addext","subjectKeyIdentifier=hash"],ca)
        try rootPEM.write(to:dir.appendingPathComponent("ca.pem"))
        let priv=try run(["genrsa","2048"])
        let req=try run(["req","-new","-sha256","-key","/dev/stdin","-subj","/CN="+host],priv)
        try req.write(to:dir.appendingPathComponent("request"))
        let ext="""
        basicConstraints=critical,CA:FALSE
        keyUsage=critical,digitalSignature,keyEncipherment
        extendedKeyUsage=serverAuth
        subjectAltName=\(direct ? "IP" : "DNS"):\(host)
        subjectKeyIdentifier=hash
        authorityKeyIdentifier=keyid
        """
        try Data(ext.utf8).write(to:dir.appendingPathComponent("extensions"))
        let leaf=try run(["x509","-req","-sha256","-in","request","-CA","ca.pem","-CAkey","/dev/stdin","-set_serial","2","-days","730","-extfile","extensions","-outform","DER"],ca)
        try run(["rsa","-outform","DER"],priv).write(to:key,options:.atomic)
        try fm.setAttributes([.posixPermissions:0o600],ofItemAtPath:key.path)
        try run(["x509","-outform","DER"],rootPEM).write(to:root,options:.atomic)
        try leaf.write(to:server,options:.atomic)
    }
}
