import Foundation

// Compile the release checker in isolation from the status bar app.
@MainActor final class RanchDiary {
    func js(_ script:String) { preconditionFailure("Unexpected UI call") }
}

private final class ReleaseFixture: URLProtocol {
    static var status=200
    static var destination="https://github.com/\(Releases.repo)/releases/tag/v1.2.4"
    override class func canInit(with request:URLRequest)->Bool {true}
    override class func canonicalRequest(for request:URLRequest)->URLRequest {request}
    override func stopLoading() {}
    override func startLoading() {
        let api=request.url?.host=="api.github.com"
        precondition(api || (request.url==Releases.page && request.httpMethod=="HEAD"))
        let url=api ? request.url! : URL(string:Self.destination)!
        let response=HTTPURLResponse(url:url,statusCode:api ? Self.status : 200,httpVersion:nil,headerFields:nil)!
        client?.urlProtocol(self,didReceive:response,cacheStoragePolicy:.notAllowed)
        if api && Self.status==200 { client?.urlProtocol(self,didLoad:Data(#"{"tag_name":"v1.2.3"}"#.utf8)) }
        client?.urlProtocolDidFinishLoading(self)
    }
}

@main enum CheckReleases {
    static func main() async throws {
        let config=URLSessionConfiguration.ephemeral
        config.protocolClasses=[ReleaseFixture.self]
        let session=URLSession(configuration:config)
        for status in [200,403,429] {
            ReleaseFixture.status=status
            let tag=try await Releases.latest(session:session)
            precondition(tag==(status==200 ? "v1.2.3":"v1.2.4"))
        }
        for url in ["https://github.com/other/repo/releases/tag/v9.9.9", "https://example.org/\(Releases.repo)/releases/tag/v9.9.9", Releases.page.absoluteString] {
            ReleaseFixture.destination=url
            do { _=try await Releases.latest(session:session);preconditionFailure("Unexpected release URL") }
            catch URLError.badServerResponse {}
        }
        print("PASS GitHub release lookup, quota fallback and redirect validation")
    }
}
