// iOS 폰 안 AI 연결 — Apple Foundation Models (iOS 26+)
// ------------------------------------------------------------
// Expo Modules API 로 React Native 에 노출한다. JS 이름: RorOnDeviceLlm
//   deviceInfo() -> { maker, model }
//   availability() -> String   ('available' | 'disabled' | 'unsupported_device' | ...)
//   generate(instructions, prompt, maxTokens) -> String
// 모델은 기기 안에서 돈다. 네트워크 호출 없음, 호출 비용 없음.
//
// ⚠ 시제품 코드: Xcode(iOS 26 SDK) + 실제 Apple Intelligence 지원 기기에서 빌드·검증 필요.
//   API 이름은 WWDC25 공개 문서 기준이며, SDK 업데이트 시 바뀔 수 있다.

import ExpoModulesCore
import UIKit
#if canImport(FoundationModels)
import FoundationModels
#endif

public class RorOnDeviceLlmModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RorOnDeviceLlm")

    // Android 모듈과 같은 모양. JS 가 기기에 맞는 안내 문구를 고를 때만 쓴다 (기기 밖으로 보내지 않음)
    Function("deviceInfo") { () -> [String: String] in
      ["maker": "apple", "model": UIDevice.current.model]
    }

    AsyncFunction("availability") { () -> String in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let model = SystemLanguageModel.default
        switch model.availability {
        case .available:
          // 한국어 지원 여부는 하드코딩하지 말고 런타임에 확인
          let ko = model.supportedLanguages.contains { $0.languageCode?.identifier == "ko" }
          return ko ? "available" : "unsupported_language"
        case .unavailable(.deviceNotEligible):
          return "unsupported_device"
        case .unavailable(.appleIntelligenceNotEnabled):
          return "disabled"
        case .unavailable(.modelNotReady):
          return "downloading"
        case .unavailable(_):
          return "unavailable"
        }
      }
      #endif
      return "unsupported_os"
    }

    AsyncFunction("generate") { (instructions: String, prompt: String, maxTokens: Int) async throws -> String in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        // 질문마다 새 세션: 이전 대화는 JS 쪽(RorAgent)이 최근 2턴만 프롬프트에 넣어 관리한다
        let session = LanguageModelSession(instructions: instructions)
        let options = GenerationOptions(temperature: 0.3, maximumResponseTokens: maxTokens)
        let response = try await session.respond(to: prompt, options: options)
        return response.content
      }
      #endif
      throw NSError(
        domain: "RorOnDeviceLlm", code: 1,
        userInfo: [NSLocalizedDescriptionKey: "On-device model unavailable"])
    }
  }
}
