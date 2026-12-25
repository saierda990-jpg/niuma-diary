import Foundation
// Standalone loopback-only integration fixture. Never use the live ledger.
struct CityWeather:Codable {}
let dir=URL(fileURLWithPath:CommandLine.arguments[1])
precondition(!FileManager.default.fileExists(atPath:dir.appendingPathComponent("fixture.json").path))
let tls=try LANIdentity(folder:dir,host:"localhost")
let ledger=try Ledger(dir.appendingPathComponent("fixture.json"))
let server=LANServer(tls,folder:dir,ledger:ledger,resources:URL(fileURLWithPath:"Resources"))
server.status={ value in
    print(value)
    if !server.paired { server.newCode();try! Data(server.code.utf8).write(to:dir.appendingPathComponent("test-pin")) }
    fflush(stdout)
}
try server.start()
let tick=DispatchSource.makeTimerSource(queue:.main)
tick.schedule(deadline:.now(),repeating:.milliseconds(300))
tick.setEventHandler {
    let trigger=dir.appendingPathComponent("test-edit")
    guard FileManager.default.fileExists(atPath:trigger.path) else{return}
    try! FileManager.default.removeItem(at:trigger)
    try! ledger.update { $0.edit("2020-01-02",540,1140,now:Moment(Date())) }
}
tick.resume()
dispatchMain()
