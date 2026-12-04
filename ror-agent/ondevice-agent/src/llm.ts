// 폰 안 AI 모델 연결부
// ------------------------------------------------------------
// iOS     : Apple Foundation Models (iOS 26+, Apple Intelligence 지원 기기)   → native/ios/RorOnDeviceLlmModule.swift
// Android : ML Kit GenAI (Gemini Nano, 베타)                                  → native/android/RorOnDeviceLlmModule.kt
//   - 갤럭시: 갤럭시 AI가 기기 안에서 쓰는 모델도 Gemini Nano다. 삼성 자체 모델(Gauss)은 다른 앱에 열려 있지 않아서
//     앱이 쓸 수 있는 갤럭시 AI는 ML Kit를 거친 Gemini Nano뿐이다.
//   - Prompt API(자유 답변)                  : 갤럭시 S26 시리즈, Z Fold7, Z TriFold, Z Flip8, Z Fold8 등
//   - Rewriting API(문장 다듬기, 한국어 지원) : 위 기기 + 갤럭시 S25 시리즈
// 두 네이티브 모듈은 같은 이름(RorOnDeviceLlm)·같은 함수(deviceInfo, availability, generate)를 가진다.
// Android 모듈은 rewriteAvailability, rewrite 도 가진다. 호출 비용은 0원 — 모델이 폰 안에서 돈다.

import type { DeviceInfo, Engine, LlmStatus } from './types.js';

export interface OnDeviceLlm {
  readonly engine: Engine;
  readonly device?: DeviceInfo;
  availability(): Promise<LlmStatus>;
  /** instructions = 역할·규칙, prompt = 사실 카드 + 질문 */
  generate(instructions: string, prompt: string, maxTokens: number): Promise<string>;
  /** 문장 다듬기만 되는 기기(갤럭시 S25 등)용. 없으면 이 경로를 쓰지 않는다 */
  rewriteAvailability?(): Promise<LlmStatus>;
  /** 앱이 쓴 초안을 친근한 말투로 다듬는다 (입력 256토큰 미만) */
  rewrite?(text: string): Promise<string>;
}

export interface NativeLlmModule {
  deviceInfo?(): { maker?: string; model?: string };
  availability(): Promise<string>;
  generate(instructions: string, prompt: string, maxTokens: number): Promise<string>;
  rewriteAvailability?(): Promise<string>;
  rewrite?(text: string): Promise<string>;
}

export function engineFor(platformOS: 'ios' | 'android', maker: string): Engine {
  if (platformOS === 'ios') return 'apple';
  return maker === 'samsung' ? 'galaxy_ai' : 'gemini_nano';
}

/**
 * React Native(Expo) 앱에서 쓰는 실제 연결.
 * 앱 코드에서:  import { requireNativeModule } from 'expo-modules-core';
 *              const llm = createNativeLlm(requireNativeModule('RorOnDeviceLlm'), Platform.OS);
 */
export function createNativeLlm(native: NativeLlmModule, platformOS: 'ios' | 'android'): OnDeviceLlm {
  const raw = native.deviceInfo ? native.deviceInfo() : {};
  const device: DeviceInfo = {
    maker: String(raw.maker ?? (platformOS === 'ios' ? 'apple' : '')).toLowerCase(),
    model: String(raw.model ?? ''),
  };
  const llm: OnDeviceLlm = {
    engine: engineFor(platformOS, device.maker),
    device,
    availability: async () => (await native.availability()) as LlmStatus,
    generate: (i, p, m) => native.generate(i, p, m),
  };
  if (platformOS === 'android' && native.rewriteAvailability && native.rewrite) {
    const ra = native.rewriteAvailability.bind(native), rw = native.rewrite.bind(native);
    llm.rewriteAvailability = async () => (await ra()) as LlmStatus;
    llm.rewrite = (t) => rw(t);
  }
  return llm;
}

/** 화면에 보여줄 AI 이름 */
export function engineLabel(engine: Engine): string {
  return engine === 'apple' ? 'Apple Intelligence' : engine === 'galaxy_ai' ? '갤럭시 AI (Gemini Nano)' : 'Gemini Nano';
}
