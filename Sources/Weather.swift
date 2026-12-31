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
        let result = try JSONDecoder().decode(Self.self,from:data)
        guard abs(result.current.time-Date().timeIntervalSince1970)<5400,
              !result.daily.sunrise.isEmpty,!result.daily.sunset.isEmpty else {throw URLError(.cannotParseResponse)}
        return result
    }
}

@MainActor
extension RanchDiary {
    func syncSky(phoneRequested:Bool = false) {
        guard !preview, isVisible || phoneRequested, ledger.book.weather != false else {return}
        let now=Date()
        if let weather=weather,abs(weather.current.time-now.timeIntervalSince1970)>5400 {
            self.weather=nil
        }
        guard now>=nextForecast, !fetching else {return}
        let city=ledger.book.city ?? .shenzhen
        fetching=true
        Task { @MainActor in

            do {
                let latest=try await CityWeather.fetch(city)
                if ledger.book.weather != false && city==(ledger.book.city ?? .shenzhen) {
                    weather=latest
                    nextForecast=Date().addingTimeInterval(900)
                }
            } catch {
                if city==(ledger.book.city ?? .shenzhen) {nextForecast=Date().addingTimeInterval(300)}
            }
            fetching=false
            refresh()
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
@MainActor
extension RanchDiary {
    func searchCity(_ query:String) {
        cityQuery+=1
        let request=cityQuery
        Task {
            let cities=try? await City.search(query)
            guard request==cityQuery,let data=try? JSONEncoder().encode(cities) else {return}
            js("showCities("+String(decoding:data,as:UTF8.self)+")")
        }
    }
}
