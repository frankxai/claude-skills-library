/**
 * Primary sources cited by every check. Each entry is fetched live during an
 * audit unless --no-source-check is passed; a source that does not answer 200
 * is reported as UNVERIFIED rather than being trusted from memory.
 */

export const SOURCES = [
  {
    id: 'wcag22',
    title: 'Web Content Accessibility Guidelines (WCAG) 2.2',
    url: 'https://www.w3.org/TR/WCAG22/',
    publisher: 'W3C',
    status: 'W3C Recommendation',
  },
  {
    id: 'css-variables',
    title: 'CSS Custom Properties for Cascading Variables Module Level 1',
    url: 'https://www.w3.org/TR/css-variables-1/',
    publisher: 'W3C',
    status: 'W3C Candidate Recommendation',
  },
  {
    id: 'css-fonts-4',
    title: 'CSS Fonts Module Level 4',
    url: 'https://www.w3.org/TR/css-fonts-4/',
    publisher: 'W3C',
    status: 'W3C Working Draft',
  },
  {
    id: 'mediaqueries-5',
    title: 'Media Queries Level 5',
    url: 'https://www.w3.org/TR/mediaqueries-5/',
    publisher: 'W3C',
    status: 'W3C Working Draft',
  },
  {
    id: 'selectors-4',
    title: 'Selectors Level 4',
    url: 'https://www.w3.org/TR/selectors-4/',
    publisher: 'W3C',
    status: 'W3C Working Draft',
  },
  {
    id: 'html-standard',
    title: 'HTML Standard',
    url: 'https://html.spec.whatwg.org/multipage/',
    publisher: 'WHATWG',
    status: 'Living Standard',
  },
  {
    id: 'secure-contexts',
    title: 'Secure Contexts',
    url: 'https://www.w3.org/TR/secure-contexts/',
    publisher: 'W3C',
    status: 'W3C Candidate Recommendation',
  },
  {
    id: 'mdn-viewport',
    title: 'Viewport meta tag',
    url: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Viewport_meta_tag',
    publisher: 'MDN Web Docs',
    status: 'Documentation',
  },
  {
    id: 'schema-org',
    title: 'Schema.org vocabulary',
    url: 'https://schema.org/',
    publisher: 'Schema.org',
    status: 'Community vocabulary',
  },
  {
    id: 'google-structured-data',
    title: 'Structured data: an introduction',
    url: 'https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data',
    publisher: 'Google Search Central',
    status: 'Documentation',
  },
  {
    id: 'llmstxt',
    title: 'The llms.txt file',
    url: 'https://llmstxt.org/',
    publisher: 'llmstxt.org',
    status: 'Community proposal',
  },
  {
    id: 'a2a',
    title: 'Agent2Agent (A2A) Protocol Specification 1.0.0',
    url: 'https://a2a-protocol.org/latest/specification/',
    publisher: 'A2A Project',
    status: 'Open specification 1.0.0',
  },
  {
    id: 'webmcp',
    title: 'WebMCP (Model Context Protocol for the Web)',
    url: 'https://webmachinelearning.github.io/webmcp/',
    publisher: 'W3C Web Machine Learning Community Group',
    status: 'Draft community-group report',
  },
  {
    id: 'mcp-authorization',
    title: 'MCP Specification: Authorization (2025-06-18)',
    url: 'https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization',
    publisher: 'Model Context Protocol',
    status: 'Published specification',
  },
  {
    id: 'rfc9728',
    title: 'RFC 9728: OAuth 2.0 Protected Resource Metadata',
    url: 'https://www.rfc-editor.org/rfc/rfc9728',
    publisher: 'IETF',
    status: 'Proposed Standard',
  },
  {
    id: 'rfc9309',
    title: 'RFC 9309: Robots Exclusion Protocol',
    url: 'https://www.rfc-editor.org/rfc/rfc9309',
    publisher: 'IETF',
    status: 'Proposed Standard',
  },
  {
    id: 'rfc6797',
    title: 'RFC 6797: HTTP Strict Transport Security (HSTS)',
    url: 'https://www.rfc-editor.org/rfc/rfc6797',
    publisher: 'IETF',
    status: 'Proposed Standard',
  },
  {
    id: 'rfc9116',
    title: 'RFC 9116: A File Format to Aid in Security Vulnerability Disclosure',
    url: 'https://www.rfc-editor.org/rfc/rfc9116',
    publisher: 'IETF',
    status: 'Informational',
  },
  {
    id: 'csp3',
    title: 'Content Security Policy Level 3',
    url: 'https://www.w3.org/TR/CSP3/',
    publisher: 'W3C',
    status: 'W3C Working Draft',
  },
  {
    id: 'permissions-policy',
    title: 'Permissions Policy',
    url: 'https://www.w3.org/TR/permissions-policy/',
    publisher: 'W3C',
    status: 'W3C Working Draft',
  },
];

export const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));

export function specFor(id) {
  const s = SOURCE_BY_ID.get(id);
  if (!s) throw new Error(`Unknown source id: ${id}`);
  return { id: s.id, title: s.title, url: s.url, publisher: s.publisher, status: s.status };
}
