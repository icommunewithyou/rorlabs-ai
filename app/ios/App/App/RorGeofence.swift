import Foundation
import Capacitor
import CoreLocation
import UserNotifications

/// 숙박시설 안전 알림 — native region monitoring so the alert works with the app closed.
/// JS: RorGeofence.enable({candidates:[{id,lat,lon,title,body}], radius}) · disable() · status()
/// iOS monitors at most 20 regions per app: the nearest 19 candidates plus one 2 km "refresh" region around the
/// current position whose exit re-picks the nearest set. The candidate list stays on the device.
final class RorGeofenceManager: NSObject, CLLocationManagerDelegate {
    static let shared = RorGeofenceManager()

    struct Candidate: Codable { let id: String; let lat: Double; let lon: Double; let title: String; let body: String }
    struct Store: Codable { var radius: Double; var list: [Candidate] }

    private let manager = CLLocationManager()
    private let refreshId = "ror-refresh"
    private let maxRegions = 19
    private var pendingAuth: ((String) -> Void)?
    private var askedAlways = false
    private var wantRefresh = false

    override init() {
        super.init()
        manager.delegate = self
    }

    private var fileURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return dir.appendingPathComponent("ror-geofence.json")
    }

    func load() -> Store? {
        guard let data = try? Data(contentsOf: fileURL) else { return nil }
        return try? JSONDecoder().decode(Store.self, from: data)
    }

    func save(_ store: Store) {
        try? FileManager.default.createDirectory(at: fileURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        if let data = try? JSONEncoder().encode(store) { try? data.write(to: fileURL) }
    }

    var permission: String {
        switch manager.authorizationStatus {
        case .authorizedAlways: return "always"
        case .authorizedWhenInUse: return "whenInUse"
        case .denied, .restricted: return "denied"
        default: return "prompt"
        }
    }

    /// When-in-use first, then always (iOS shows the upgrade prompt once).
    func requestAlways(_ done: @escaping (String) -> Void) {
        let status = manager.authorizationStatus
        if status == .authorizedAlways { done(permission); return }
        if status == .denied || status == .restricted { done(permission); return }
        pendingAuth = done
        if status == .notDetermined { manager.requestWhenInUseAuthorization() } else { askedAlways = true; manager.requestAlwaysAuthorization() }
        // If the user dismisses the upgrade prompt nothing is reported back; answer with what we have.
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in
            guard let self = self, let cb = self.pendingAuth else { return }
            self.pendingAuth = nil
            cb(self.permission)
        }
    }

    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        if m.authorizationStatus == .authorizedWhenInUse && pendingAuth != nil && !askedAlways {
            askedAlways = true
            m.requestAlwaysAuthorization()
            return
        }
        if let cb = pendingAuth, m.authorizationStatus != .notDetermined { pendingAuth = nil; cb(permission) }
        if m.authorizationStatus == .authorizedAlways || m.authorizationStatus == .authorizedWhenInUse { refresh(nil) }
    }

    func clear() {
        for r in manager.monitoredRegions { manager.stopMonitoring(for: r) }
        try? FileManager.default.removeItem(at: fileURL)
    }

    /// Monitor the nearest candidates around `at` (or the current position).
    func refresh(_ at: CLLocation?) {
        guard let store = load(), CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { return }
        guard let here = at ?? manager.location else { wantRefresh = true; manager.requestLocation(); return }
        for r in manager.monitoredRegions { manager.stopMonitoring(for: r) }
        let near = store.list.sorted {
            here.distance(from: CLLocation(latitude: $0.lat, longitude: $0.lon)) < here.distance(from: CLLocation(latitude: $1.lat, longitude: $1.lon))
        }.prefix(maxRegions)
        for c in near {
            let region = CLCircularRegion(center: CLLocationCoordinate2D(latitude: c.lat, longitude: c.lon), radius: max(30, store.radius), identifier: c.id)
            region.notifyOnEntry = true
            region.notifyOnExit = false
            manager.startMonitoring(for: region)
        }
        let refreshRegion = CLCircularRegion(center: here.coordinate, radius: 2000, identifier: refreshId)
        refreshRegion.notifyOnEntry = false
        refreshRegion.notifyOnExit = true
        manager.startMonitoring(for: refreshRegion)
    }

    func locationManager(_ m: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        if wantRefresh, let loc = locations.last { wantRefresh = false; refresh(loc) }
    }

    func locationManager(_ m: CLLocationManager, didFailWithError error: Error) { wantRefresh = false }

    func locationManager(_ m: CLLocationManager, didExitRegion region: CLRegion) {
        if region.identifier == refreshId { refresh(m.location) }
    }

    func locationManager(_ m: CLLocationManager, didEnterRegion region: CLRegion) {
        guard region.identifier != refreshId, allow(region.identifier),
              let c = load()?.list.first(where: { $0.id == region.identifier }) else { return }
        let content = UNMutableNotificationContent()
        content.title = c.title
        content.body = c.body
        content.sound = .default
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "bld-" + c.id, content: content, trigger: nil))
    }

    /// Once per building per day, three a day.
    private func allow(_ id: String) -> Bool {
        let d = UserDefaults.standard
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        let today = f.string(from: Date())
        if d.string(forKey: "ror-geo-day") != today {
            d.set(today, forKey: "ror-geo-day"); d.set(0, forKey: "ror-geo-n"); d.set([String](), forKey: "ror-geo-ids")
        }
        var ids = d.stringArray(forKey: "ror-geo-ids") ?? []
        let n = d.integer(forKey: "ror-geo-n")
        if n >= 3 || ids.contains(id) { return false }
        ids.append(id)
        d.set(ids, forKey: "ror-geo-ids"); d.set(n + 1, forKey: "ror-geo-n")
        return true
    }
}

@objc(RorGeofencePlugin)
public class RorGeofencePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RorGeofencePlugin"
    public let jsName = "RorGeofence"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "enable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disable", returnType: CAPPluginReturnPromise)
    ]

    private func num(_ v: Any?) -> Double? {
        if let d = v as? Double { return d }
        if let n = v as? NSNumber { return n.doubleValue }
        if let i = v as? Int { return Double(i) }
        return nil
    }

    @objc func status(_ call: CAPPluginCall) {
        let m = RorGeofenceManager.shared
        call.resolve([
            "available": CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self),
            "permission": m.permission,
            "enabled": m.load() != nil,
            "count": m.load()?.list.count ?? 0
        ])
    }

    @objc func enable(_ call: CAPPluginCall) {
        let raw = call.getArray("candidates") ?? []
        var list: [RorGeofenceManager.Candidate] = []
        for item in raw {
            guard let o = item as? [String: Any], let id = o["id"] as? String, let lat = num(o["lat"]), let lon = num(o["lon"]) else { continue }
            list.append(RorGeofenceManager.Candidate(id: id, lat: lat, lon: lon, title: (o["title"] as? String) ?? "ROR Labs", body: (o["body"] as? String) ?? ""))
        }
        let m = RorGeofenceManager.shared
        m.save(RorGeofenceManager.Store(radius: call.getDouble("radius") ?? 60, list: list))
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in
            DispatchQueue.main.async {
                m.requestAlways { perm in
                    m.refresh(nil)
                    call.resolve(["permission": perm, "count": list.count])
                }
            }
        }
    }

    @objc func disable(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            RorGeofenceManager.shared.clear()
            call.resolve()
        }
    }
}

/// Registers the app's own plugins with the Capacitor bridge.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(RorGeofencePlugin())
    }
}