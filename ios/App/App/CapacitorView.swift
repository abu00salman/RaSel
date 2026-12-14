import SwiftUI
import Capacitor
import WebKit

@MainActor
final class NavigationModel: NSObject, ObservableObject, WKScriptMessageHandler {
    weak var webView: WKWebView?
    @Published var shown = false
    @Published var selected = 0
    @Published var arabic = true
    @Published var night = false

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.host == "localhost",
              let data = message.body as? [String: Any] else { return }
        shown = data["show"] as? Bool ?? false
        selected = data["tab"] as? Int ?? 0
        arabic = data["ar"] as? Bool ?? true
        night = data["dark"] as? Bool ?? false
    }

    func select(_ index: Int) {
        guard (0...2).contains(index) else { return }
        webView?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('rasel-tab',{detail:\(index)}))", completionHandler: nil)
    }
}

struct CapacitorView: UIViewControllerRepresentable {
    let model: NavigationModel
    func makeUIViewController(context: Context) -> CAPBridgeViewController {
        let controller = CAPBridgeViewController()
        controller.loadViewIfNeeded()
        if let web = controller.webView {
            model.webView = web
            web.configuration.userContentController.add(model, name: "raselNav")
        }
        return controller
    }
    func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

struct RaSelRoot: View {
    @StateObject private var nav = NavigationModel()
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var tabs: some View {
        HStack(spacing: 5) {
            ForEach(0..<3, id: \.self) { i in
                let title = nav.arabic ? ["المحادثات","المكالمات","الإعدادات"][i] : ["Chats","Calls","Settings"][i]
                let active = nav.selected == i
                Button { nav.select(i) } label: {
                    VStack(spacing: 4) {
                        Image(systemName: ["bubble.left.and.bubble.right.fill","phone.fill","gearshape.fill"][i])
                            .font(.system(size: 19, weight: .medium))
                        Text(title).font(.caption.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.75)
                    }
                    .foregroundStyle(active ? Color.blue : Color.secondary)
                    .frame(maxWidth: .infinity, minHeight: 53)
                    .background(active ? Color.blue.opacity(0.14) : Color.clear, in: Capsule())
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(active ? .isSelected : [])
            }
        }
        .padding(6)
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.18), value: nav.selected)
    }
    @ViewBuilder private var bar: some View {
        if reduceTransparency {
            tabs.background(Color(uiColor: .secondarySystemBackground), in: Capsule())
        } else if #available(iOS 26.0, *) {
            tabs.glassEffect(.regular.interactive(), in: Capsule())
        } else {
            tabs.background(.regularMaterial, in: Capsule())
        }
    }
    var body: some View {
        ZStack(alignment: .bottom) {
            CapacitorView(model: nav).ignoresSafeArea()
            if nav.shown {
                bar.frame(maxWidth: 420).padding(.horizontal, 16).padding(.bottom, 6)
                    .environment(\.layoutDirection, nav.arabic ? .rightToLeft : .leftToRight)
                    .environment(\.colorScheme, nav.night ? .dark : .light)
            }
        }
    }
}
