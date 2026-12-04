// RoR Labs 원격 MCP 서버 실행 파일
// ------------------------------------------------------------
// 실행:  npm start   → http://localhost:8787/mcp
//
// 인증 흐름 (운영)
//   사용자 AI 앱 ──OAuth 2.1──▶ RoR Labs Auth Service(Identity Vault, Z2-ID) 로그인·동의
//   ◀── access token (scope: scores:read) ──
//   AI 앱 ──Bearer token──▶ 이 서버 ──introspect──▶ Auth Service → risk_token (요청 수명 동안만 메모리)
//   이 서버 ──risk_token──▶ Score API (Z2-RS) → 점수·요인 코드
// 이 서버는 DB 연결 문자열을 갖지 않는다. account_id 도 모른다.
//
// 시제품에서는 개발용 토큰 표(DEV_TOKENS)로 introspect 를 흉내 낸다.

import express from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import { buildServer } from './server.js';
import { MockScoreApi, HttpScoreApi, type ScoreApi } from './scoreApi.js';

const PORT = Number(process.env.PORT ?? 8787);
const PUBLIC_URL = process.env.PUBLIC_URL ?? `http://localhost:${PORT}`;
const AUTH_ISSUER = process.env.AUTH_ISSUER ?? 'https://auth.rorlabs.io'; // 운영 Auth Service (예정)

// ---- 토큰 검증 ----
const DEV_TOKENS: Record<string, string> = {
  'dev-token-0001': 'rt-sample-0001', // 개발용: access token → risk_token
};

const verifier = {
  async verifyAccessToken(token: string): Promise<AuthInfo> {
    // 운영: POST {AUTH_ISSUER}/oauth/introspect 로 교체
    const riskToken = DEV_TOKENS[token];
    if (!riskToken) {
      const { InvalidTokenError } = await import('@modelcontextprotocol/sdk/server/auth/errors.js');
      throw new InvalidTokenError('invalid token');
    }
    return {
      token,
      clientId: 'dev-client',
      scopes: ['scores:read'],
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      extra: { riskToken },
    };
  },
};

// 도구 콜백의 extra 에서 risk_token 꺼내기
function resolveToken(extra: unknown): string | null {
  const info = (extra as { authInfo?: AuthInfo })?.authInfo;
  const rt = info?.extra?.riskToken;
  return typeof rt === 'string' ? rt : null;
}

const api: ScoreApi = process.env.SCORE_API_URL
  ? new HttpScoreApi(process.env.SCORE_API_URL, process.env.SCORE_API_SERVICE_TOKEN ?? '')
  : new MockScoreApi();

// ---- HTTP 앱 ----
export function createApp() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  // OAuth 보호 리소스 메타데이터 — AI 앱이 "어디서 로그인하는지" 자동으로 찾게 한다
  app.get('/.well-known/oauth-protected-resource', (_req, res) => {
    res.json({
      resource: `${PUBLIC_URL}/mcp`,
      authorization_servers: [AUTH_ISSUER],
      scopes_supported: ['scores:read'],
    });
  });

  const auth = requireBearerAuth({
    verifier,
    requiredScopes: ['scores:read'],
    resourceMetadataUrl: `${PUBLIC_URL}/.well-known/oauth-protected-resource`,
  });

  // 상태 없는(stateless) 모드: 요청마다 서버·전송 객체를 새로 만들고 끝나면 버린다
  // → 이 서버 메모리에 대화·점수가 남지 않는다
  app.post('/mcp', auth, async (req, res) => {
    const server = buildServer(api, resolveToken);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      transport.close();
      server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch {
      // 로그에는 요청 본문을 남기지 않는다 (개발계획서 §7.4)
      if (!res.headersSent) res.status(500).json({ error: 'internal_error' });
    }
  });

  // stateless 모드에서는 GET/DELETE 를 쓰지 않는다
  app.get('/mcp', (_req, res) => res.status(405).end());
  app.delete('/mcp', (_req, res) => res.status(405).end());

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  createApp().listen(PORT, () => console.log(`RoR Labs MCP server → ${PUBLIC_URL}/mcp`));
}
