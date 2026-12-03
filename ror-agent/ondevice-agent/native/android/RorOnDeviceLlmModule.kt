// Android 폰 안 AI 연결 — ML Kit GenAI (Gemini Nano, 베타) · 갤럭시 AI 포함
// ------------------------------------------------------------
// build.gradle:
//   implementation("com.google.mlkit:genai-prompt:1.0.0-beta4")      // 자유 답변 (Prompt API)        — 최신 버전 확인
//   implementation("com.google.mlkit:genai-rewriting:1.0.0-beta1")   // 문장 다듬기 (Rewriting API)   — 최신 버전 확인
//   implementation("org.jetbrains.kotlinx:kotlinx-coroutines-guava:1.10.2")  // ListenableFuture.await()
// Expo Modules API 로 React Native 에 노출한다. JS 이름: RorOnDeviceLlm (iOS 와 동일)
//
// 갤럭시(삼성) 기기
//   - 갤럭시 AI가 기기 안에서 쓰는 모델도 Gemini Nano다. 삼성 자체 모델(Gauss)·Neural SDK는 다른 앱에 열려 있지 않다.
//   - Prompt API(자유 답변)  : 갤럭시 S26·S26+·S26 Ultra, Z Fold7, Z TriFold, Z Flip8, Z Fold8, Z Fold8 Ultra (ML Kit 기기 목록, 2026-09 확인)
//   - Rewriting API(다듬기)  : 위 기기 + 갤럭시 S25·S25+·S25 Ultra. 한국어 지원, 입력 256토큰 미만
//   - 기기 목록은 바뀌므로 하드코딩하지 않고 checkStatus()/checkFeatureStatus() 로 런타임에 확인한다.
//
// ⚠ 시제품 코드: Android Studio + 실기기(잠긴 부트로더)에서 빌드·검증 필요.
//   - import 경로·클래스명은 ML Kit 베타 버전에 따라 바뀔 수 있다.
//   - ML Kit GenAI 추론은 앱이 화면 맨 앞에 있을 때만 허용된다. 뒤에 있으면 오류 → JS 쪽이 다른 경로로 넘어간다.
//   - 앱별 배터리 할당량을 넘으면 오류(PER_APP_BATTERY_USE_QUOTA_EXCEEDED) → 같은 처리.
//   - Prompt API 입력은 약 4,000토큰 한도 → RorAgent 가 사실 카드만 짧게 보낸다.

package io.rorlabs.ondevicellm

import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Coroutine
import com.google.mlkit.genai.common.DownloadCallback
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.common.GenAiException
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.TextPart
import com.google.mlkit.genai.prompt.generateContentRequest
import com.google.mlkit.genai.rewriting.Rewriter
import com.google.mlkit.genai.rewriting.RewriterOptions
import com.google.mlkit.genai.rewriting.Rewriting
import com.google.mlkit.genai.rewriting.RewritingRequest
import kotlinx.coroutines.guava.await
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

class RorOnDeviceLlmModule : Module() {
  private val model by lazy { Generation.getClient() }

  // 문장 다듬기: 한국어, "친근하게" 말투. 앱이 쓴 초안을 받아 말투만 바꾼다
  private var rewriter: Rewriter? = null
  private fun rewriterClient(): Rewriter {
    rewriter?.let { return it }
    val context = appContext.reactContext ?: throw IllegalStateException("no context")
    val options = RewriterOptions.builder(context)
      .setOutputType(RewriterOptions.OutputType.FRIENDLY)
      .setLanguage(RewriterOptions.Language.KOREAN)
      .build()
    return Rewriting.getClient(options).also { rewriter = it }
  }

  private fun statusName(s: Int): String = when (s) {
    FeatureStatus.AVAILABLE -> "available"
    FeatureStatus.DOWNLOADABLE -> "downloadable"
    FeatureStatus.DOWNLOADING -> "downloading"
    else -> "unsupported_device"
  }

  override fun definition() = ModuleDefinition {
    Name("RorOnDeviceLlm")

    // 제조사·모델명: JS 가 갤럭시인지 알아 안내 문구를 고른다. 기기 밖으로 보내지 않는다
    Function("deviceInfo") {
      mapOf("maker" to Build.MANUFACTURER.lowercase(), "model" to Build.MODEL)
    }

    // 자유 답변(Prompt API) 가능 여부
    AsyncFunction("availability") Coroutine { ->
      try { statusName(model.checkStatus()) } catch (e: Exception) { "unsupported_device" }
    }

    // 문장 다듬기(Rewriting API) 가능 여부 — 갤럭시 S25 처럼 Prompt API 가 없는 기기의 길
    AsyncFunction("rewriteAvailability") Coroutine { ->
      try { statusName(rewriterClient().checkFeatureStatus().await()) } catch (e: Exception) { "unsupported_device" }
    }

    // 사용자가 "모델 받기"를 누르면 호출 (와이파이 권장). Android 전용 — iOS 는 OS가 모델을 관리한다
    // 받을 수 있는 모델(자유 답변·다듬기)을 모두 받는다
    AsyncFunction("download") Coroutine { ->
      var ok = false
      try {
        if (model.checkStatus() == FeatureStatus.DOWNLOADABLE) {
          model.download().collect { s -> if (s == DownloadStatus.DownloadCompleted) ok = true }
        }
      } catch (e: Exception) { }
      try {
        val rw = rewriterClient()
        if (rw.checkFeatureStatus().await() == FeatureStatus.DOWNLOADABLE) {
          ok = suspendCancellableCoroutine { cont ->
            rw.downloadFeature(object : DownloadCallback {
              override fun onDownloadStarted(bytesToDownload: Long) {}
              override fun onDownloadProgress(totalBytesDownloaded: Long) {}
              override fun onDownloadCompleted() { if (cont.isActive) cont.resume(true) }
              override fun onDownloadFailed(e: GenAiException) { if (cont.isActive) cont.resume(false) }
            })
          } || ok
        }
      } catch (e: Exception) { }
      ok
    }

    AsyncFunction("generate") Coroutine { instructions: String, prompt: String, maxTokens: Int ->
      // Prompt API 의 시스템 지시문 설정은 베타 기능이라, 시제품에서는 지시문을 프롬프트 앞에 붙인다
      val full = "$instructions\n\n$prompt"
      val response = model.generateContent(
        generateContentRequest(TextPart(full)) {
          temperature = 0.3f
          topK = 10
          maxOutputTokens = maxTokens
        }
      )
      response.candidates.firstOrNull()?.text ?: ""
    }

    // 앱이 쓴 초안(숫자는 사실 카드와 같음)을 친근한 말투로 다듬는다. 입력 256토큰 미만
    AsyncFunction("rewrite") Coroutine { text: String ->
      val request = RewritingRequest.builder(text).build()
      val results = rewriterClient().runInference(request).await().results
      results.firstOrNull()?.text ?: ""
    }

    OnDestroy {
      rewriter?.close()
      rewriter = null
    }
  }
}
