import Foundation
// Standalone loopback-only integration fixture. Never use the live ledger.
struct CityWeather:Codable {
    let current:[String:Double], daily:[String:[Double]]
}
let dir=URL(fileURLWithPath:CommandLine.arguments[1])
precondition(!FileManager.default.fileExists(atPath:dir.appendingPathComponent("fixture.json").path))
let tls=try LANIdentity(folder:dir,host:"localhost")
let ledger=try Ledger(dir.appendingPathComponent("fixture.json"))
var server=try LANServer(tls,folder:dir,ledger:ledger,resources:URL(fileURLWithPath:"Resources"))
server.weather={
    if FileManager.default.fileExists(atPath:dir.appendingPathComponent("weather-pending").path) {
        return (nil,true)
    }
    guard let data=try? Data(contentsOf:dir.appendingPathComponent("test-weather.json")) else {return (nil,false)}
    return (try? JSONDecoder().decode(CityWeather.self,from:data),false)
}
server.status={ value in
    print(value)
    if value=="已开启" && !server.paired { server.newCode();try! Data(server.code.utf8).write(to:dir.appendingPathComponent("test-pin")) }
    fflush(stdout)
}
server.start()
let tick=DispatchSource.makeTimerSource(queue:.main)
tick.schedule(deadline:.now(),repeating:.milliseconds(300))
tick.setEventHandler {
    let restart=dir.appendingPathComponent("test-restart")
    if FileManager.default.fileExists(atPath:restart.path) {
        try! FileManager.default.removeItem(at:restart)
        // Hold the old listener open until the replacement encounters a real
        // port conflict. It must recover by itself, with the existing pairing.
        let old=server
        server=try! LANServer(tls,folder:dir,ledger:ledger,resources:old.resources)
        server.weather=old.weather
        precondition(server.paired)
        server.status={ value in
            print("restart",value);fflush(stdout)
            if value=="正在重连…" || value=="等待局域网连接" {
                old.stop()
                try! Data().write(to:dir.appendingPathComponent("test-retrying"))
            } else if value=="已开启" {
                try! Data().write(to:dir.appendingPathComponent("test-recovered"))
            }
        }
        server.start()
        server.start()
    }
    let forget=dir.appendingPathComponent("test-forget")
    if FileManager.default.fileExists(atPath:forget.path) {
        try! FileManager.default.removeItem(at:forget)
        try! server.forget()
        server.newCode()
        try! Data(server.code.utf8).write(to:dir.appendingPathComponent("test-repair-pin"))
    }
    let trigger=dir.appendingPathComponent("test-edit")
    guard FileManager.default.fileExists(atPath:trigger.path) else{return}
    try! FileManager.default.removeItem(at:trigger)
    try! ledger.update { $0.edit("2020-01-02",540,1140,now:Moment(Date())) }
}
tick.resume()
dispatchMain()
