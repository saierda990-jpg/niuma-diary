import Foundation

@main
struct WeatherFeedTest {
    @MainActor static func main() async throws {
        let suite="WeatherFeedTest-"+UUID().uuidString
        let storage=UserDefaults(suiteName:suite)!
        defer {storage.removePersistentDomain(forName:suite)}
        var now=Date(), count=0, online=true
        let other=City(name:"广州",latitude:23.13,longitude:113.26,timezone:"Asia/Shanghai")
        func feed()->WeatherFeed {
            WeatherFeed(storage:storage,now:{now}) { city in
                count+=1
                guard online else {throw URLError(.notConnectedToInternet)}
                let t=now.timeIntervalSince1970
                return CityWeather(current:.init(time:t,weather_code:61,cloud_cover:100,
                    precipitation:1,wind_speed_10m:5,temperature_2m:city == .shenzhen ? 22 : 26),
                    daily:.init(sunrise:[t-1000],sunset:[t+2000]))
            }
        }
        func wait(_ f:WeatherFeed) async throws {
            for _ in 0..<100 where f.pending {try await Task.sleep(for:.milliseconds(5))}
            precondition(!f.pending)
        }
        let initial=feed()
        initial.update(.shenzhen) {}
        initial.update(.shenzhen) {fatalError("duplicate request")}
        try await wait(initial)
        precondition(count==1 && initial.report?.current.temperature_2m==22)
        let warm=feed()
        now.addTimeInterval(60)
        warm.update(.shenzhen) {}
        precondition(!warm.pending && warm.report?.current.temperature_2m==22)
        now.addTimeInterval(840)
        online=false
        warm.update(.shenzhen) {}
        precondition(warm.pending && warm.report != nil)
        try await wait(warm)
        precondition(count==2 && warm.report != nil)
        now.addTimeInterval(100)
        warm.update(.shenzhen) {}
        precondition(!warm.pending)
        print("PASS immediate cached launch, deduplication, 15-minute refresh, offline fallback and retry limit")
        now.addTimeInterval(4401)
        warm.update(.shenzhen) {}
        precondition(warm.report==nil && warm.pending)
        try await wait(warm)
        online=true
        now.addTimeInterval(61)
        warm.update(.shenzhen) {}
        try await wait(warm)
        precondition(warm.report?.current.temperature_2m==22)
        let switched=feed()
        switched.update(other) {}
        precondition(switched.report==nil)
        try await wait(switched)
        precondition(switched.report?.current.temperature_2m==26)
        switched.update(.shenzhen) {fatalError("cancelled fetch was applied")}
        switched.update(nil) {}
        await Task.yield()
        precondition(switched.report==nil && !switched.pending)
        let reopened=feed()
        reopened.update(other) {}
        precondition(reopened.report==nil)
        try await wait(reopened)
        print("PASS stale report dropped, recovery, city isolation, disable cancels refresh and clears cache")
    }
}
