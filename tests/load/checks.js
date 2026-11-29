/** Load tools intentionally accept only the isolated local application. */
export function localBaseUrl(value) {
  const url = String(value || 'http://127.0.0.1:3340');
  if (!/^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]|host\.docker\.internal)(?::\d{1,5})?\/?$/.test(url)) {
    throw new Error('Load tests require an explicit isolated local HTTP origin. Production targets are refused.');
  }
  return url.replace(/\/$/, '');
}
export function protectedPageOk(response, marker) {
  const body = String(response.body || '');
  return response.status === 200 && !response.headers.Location && body.includes('Account menu') && body.includes(marker) &&
    !/Dashboard could not be loaded|This page couldn|A server error occurred|Application error:|Filling a cache|data-next-error/.test(body);
}
export function portalDestination(location, baseUrl, body = '') {
  // Next can stream its redirect after the HTTP200 shell has been sent.
  const streamed = String(body).match(/<meta\b[^>]*\bid="__next-page-redirect"[^>]*\bcontent="[^"]*url=([^"]+)"[^>]*>/);
  const path = String(location || streamed?.[1] || '').replace(baseUrl, '');
  return ['/portal/reports', '/portal/members', '/portal/attendance'].includes(path) ? path : null;
}
export function writeRecorded(response) {
  return response.status === 200 && /"outcome":"recorded"/.test(String(response.body || '')) && !/"digest":|NEXT_REDIRECT/.test(String(response.body || ''));
}
