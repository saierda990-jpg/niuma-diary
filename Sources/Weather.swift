import Foundation

struct CityWeather: Codable {
    struct Current: Codable {
        let time: Double
        let weather_code: Int
        let cloud_cover, precipitation, wind_speed_10m, temperature_2m: Double
    }
    struct Daily: Codable { let sunrise, sunset: [Double] }
    let current: Current
    let daily: Daily
    func valid(at date:Date)->Bool {
        abs(current.time-date.timeIntervalSince1970)<5400 &&
        !daily.sunrise.isEmpty && !daily.sunset.isEmpty
    }
    static func fetch(_ city:City) async throws -> Self {
        var parts=URLComponents(string:"https://api.open-meteo.com/v1/forecast?current=weather_code,cloud_cover,precipitation,wind_speed_10m,temperature_2m&daily=sunrise,sunset&forecast_days=1&timeformat=unixtime")!
        parts.queryItems! += [URLQueryItem(name:"latitude",value:String(city.latitude)),
                              URLQueryItem(name:"longitude",value:String(city.longitude)),
                              URLQueryItem(name:"timezone",value:city.timezone)]
        guard let endpoint=parts.url else {throw URLError(.badURL)}
        var req = URLRequest(url:endpoint,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:9)
        req.httpShouldHandleCookies=false
        let (data,response) = try await URLSession.shared.data(for:req)
        guard (response as? HTTPURLResponse)?.statusCode==200 else {throw URLError(.badServerResponse)}
        return try JSONDecoder().decode(Self.self,from:data)
    }
}

// One forecast for both clients. A cache hit is synchronous, including after a
// relaunch. The menu bar's existing minute tick drives refreshes while closed.
@MainActor
final class WeatherFeed {
    private struct Cache:Codable {
        let city:City, report:CityWeather, fetched:Date
    }
    private let storage:UserDefaults
    private let load:(City) async throws -> CityWeather
    private let now:()->Date
    private let key="pastureWeatherCache"
    private var city:City?
    private var next=Date.distantPast
    private var task:Task<Void,Never>?
    private(set) var report:CityWeather?
    var pending:Bool { task != nil }

    init(storage:UserDefaults = .standard, now:@escaping ()->Date = Date.init,
         load:@escaping (City) async throws -> CityWeather = CityWeather.fetch) {
        self.storage=storage;self.now=now;self.load=load
    }

    func update(_ selected:City?, changed:@escaping ()->Void) {
        let date=now()
        guard let selected else {
            if city != nil || storage.object(forKey:key) != nil {
                task?.cancel();task=nil;city=nil;report=nil
                storage.removeObject(forKey:key)
            }
            return
        }
        if city != selected {
            task?.cancel();task=nil
            city=selected;report=nil;next = .distantPast
            if let data=storage.data(forKey:key),
               let cache=try? JSONDecoder().decode(Cache.self,from:data),
               cache.city==selected, cache.fetched<=date, cache.report.valid(at:date) {
                report=cache.report
                next=cache.fetched.addingTimeInterval(900)
            } else {
                storage.removeObject(forKey:key)
            }
        }
        if let report, !report.valid(at:date) {
            self.report=nil;next = .distantPast
            storage.removeObject(forKey:key)
        }
        guard task==nil, date>=next else {return}
        task=Task { @MainActor in
            let latest=try? await load(selected)
            guard !Task.isCancelled, city==selected else {return}
            task=nil
            let finished=now()
            if let latest, latest.valid(at:finished) {
                report=latest
                next=finished.addingTimeInterval(900)
                let cache=Cache(city:selected,report:latest,fetched:finished)
                if let data=try? JSONEncoder().encode(cache) {storage.set(data,forKey:key)}
            } else {
                // Allow a short retry if the network wasn't ready after wake.
                next=finished.addingTimeInterval(report==nil ? 60 : 300)
            }
            changed()
        }
    }
}

extension City {
    static func search(_ query:String) async throws -> [City] {
        struct Matches:Decodable {let results:[City]?}
        var parts=URLComponents(string:"https://geocoding-api.open-meteo.com/v1/search")!
        parts.queryItems=[URLQueryItem(name:"name",value:query),URLQueryItem(name:"language",value:"zh"),URLQueryItem(name:"count",value:"10")]
        guard let url=parts.url else {throw URLError(.badURL)}
        let (data,response)=try await URLSession.shared.data(for:URLRequest(url:url,timeoutInterval:8))
        guard (response as? HTTPURLResponse)?.statusCode==200 else {throw URLError(.badServerResponse)}
        let results=try JSONDecoder().decode(Matches.self,from:data)
        return (results.results ?? []).filter {$0.valid}
    }
}
