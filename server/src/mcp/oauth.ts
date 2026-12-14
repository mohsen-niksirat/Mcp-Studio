import { randomBytes } from 'node:crypto';
import type { OAuthClientProvider, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

type Saved<K extends 'saveClientInformation' | 'saveTokens' | 'saveDiscoveryState'> =
  Parameters<NonNullable<OAuthClientProvider[K]>>[0];

export function secureEndpoint(url: URL) {
  return !url.username && !url.password && !url.hash &&
    (url.protocol === 'https:' || (url.protocol === 'http:' &&
      ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)));
}

// One instance per immutable server registration. Nothing here is serialized.
export class BrowserGrant implements OAuthClientProvider {
  private client?: Saved<'saveClientInformation'>;
  private token?: Saved<'saveTokens'>;
  private discovery?: Saved<'saveDiscoveryState'>;
  private verifier?: string;
  private issuer?: string;
  private resource?: string;
  private nonce?: string;
  private expires = 0;
  private target?: URL;
  private timer?: NodeJS.Timeout;
  transport?: StreamableHTTPClientTransport;

  constructor(readonly redirectUrl: string, private readonly now = Date.now) {}

  get clientMetadata() {
    return {
      client_name: 'MCP Studio',
      redirect_uris: [this.redirectUrl],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none' as const
    };
  }

  clientInformation() { return this.client; }
  saveClientInformation(value: Saved<'saveClientInformation'>) { this.client = value; }
  tokens() { return this.token; }
  saveTokens(value: Saved<'saveTokens'>) { this.token = value; }
  discoveryState() { return this.discovery; }
  saveDiscoveryState(value: Saved<'saveDiscoveryState'>) { this.discovery = value; }
  authorizationServerUrl() { return this.issuer; }
  saveAuthorizationServerUrl(value: string) { this.issuer = value; }
  resourceUrl() { return this.resource; }
  saveResourceUrl(value: string) { this.resource = value; }
  saveCodeVerifier(value: string) { this.verifier = value; }
  codeVerifier() {
    if (!this.verifier) throw new Error('Missing PKCE verifier');
    return this.verifier;
  }

  state() {
    this.nonce = randomBytes(32).toString('base64url');
    return this.nonce;
  }

  redirectToAuthorization(url: URL) {
    if (!secureEndpoint(url) || !this.nonce || url.searchParams.get('state') !== this.nonce ||
        url.searchParams.get('code_challenge_method') !== 'S256' ||
        !url.searchParams.get('code_challenge') || url.searchParams.get('redirect_uri') !== this.redirectUrl) {
      throw new Error('Invalid authorization request');
    }
    this.target = new URL(url);
    this.expires = this.now() + 300000;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.cancel(), 300000).unref();
  }

  get authorizationUrl() {
    return this.expires > this.now() ? this.target?.href : undefined;
  }

  accepts(state: string) {
    return !!this.authorizationUrl && !!state && state === this.nonce;
  }

  async finish(params: URLSearchParams) {
    if (params.getAll('state').length !== 1 || !this.accepts(params.get('state')!)) {
      throw new Error('Expired or unknown authorization');
    }
    const transport = this.transport;
    this.target = undefined;
    this.nonce = undefined;
    clearTimeout(this.timer);
    try {
      if (!transport || params.has('error') || params.getAll('code').length !== 1 || !params.get('code')) {
        throw new Error('Authorization declined');
      }
      await transport.finishAuth(params);
    } finally {
      this.cancel();
    }
  }

  cancel() {
    clearTimeout(this.timer);
    this.expires = 0;
    this.verifier = this.target = this.nonce = undefined;
    this.transport = undefined;
  }

  invalidateCredentials(scope: 'all' | 'client' | 'tokens' | 'verifier' | 'discovery') {
    if (scope === 'all' || scope === 'tokens') this.token = undefined;
    if (scope === 'all' || scope === 'client') this.client = undefined;
    if (scope === 'all' || scope === 'verifier') this.verifier = undefined;
    if (scope === 'all' || scope === 'discovery') {
      this.discovery = this.issuer = this.resource = undefined;
    }
    if (scope === 'all') this.cancel();
  }
}
