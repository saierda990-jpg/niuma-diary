import Foundation
import AppKit

enum Releases {
    static let repo = "saierda990-jpg/niuma-diary"
    static let current = Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String ?? ""
    static let page = URL(string:"https://github.com/\(repo)/releases/latest")!

    static func latest(session:URLSession = .shared) async throws -> String {
        let url=URL(string:"https://api.github.com/repos/\(repo)/releases/latest")!
        var request=URLRequest(url:url,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:7)
        request.setValue("RanchDiary",forHTTPHeaderField:"User-Agent")
        struct Release:Decodable {let tag_name:String}
        let (data,response)=try await session.data(for:request)
        let status=(response as? HTTPURLResponse)?.statusCode
        if status==403 || status==429 {
            // Several Macs on one network can share GitHub's anonymous API quota.
            // The public latest-release page redirects to the tag without using the API.
            request.url=page
            request.httpMethod="HEAD"
            let (_,redirect)=try await session.data(for:request)
            guard (redirect as? HTTPURLResponse)?.statusCode==200, let target=redirect.url,
                  target.scheme=="https",target.host=="github.com",
                  target.path=="/\(repo)/releases/tag/"+target.lastPathComponent else {
                throw URLError(.badServerResponse)
            }
            return target.lastPathComponent
        }
        guard status==200 else {throw URLError(.badServerResponse)}
        return try JSONDecoder().decode(Release.self,from:data).tag_name
    }
    static func result(_ tag:String) -> String {
        let v=tag.hasPrefix("v") ? String(tag.dropFirst()) : tag
        guard v.range(of:"^[0-9]+[.][0-9]+[.][0-9]+$",options:.regularExpression) != nil else {return "无法识别发布版本"}
        return current.compare(v,options:.numeric) == .orderedAscending ? "发现新版本 "+v : "已是最新版本"
    }
}
@MainActor
extension RanchDiary {
    func checkRelease() {
        Task {
            let result:String
            do {result=Releases.result(try await Releases.latest())}
            catch {result="暂时无法检查更新，请稍后重试或直接查看发布页。"}
            if let data=try? JSONEncoder().encode(result){
                js("updateResult("+String(decoding:data,as:UTF8.self)+")")
            }
        }
    }
}
