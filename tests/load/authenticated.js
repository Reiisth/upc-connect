/* global __ENV, __ITER, open */
import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter, Rate, Trend } from 'k6/metrics';
import { localBaseUrl, portalDestination, protectedPageOk, writeRecorded } from './checks.js';

const baseUrl = localBaseUrl(__ENV.BASE_URL);
const profile = __ENV.LOAD_PROFILE || 'smoke';
const fixture = __ENV.FIXTURE_FILE ? JSON.parse(open(__ENV.FIXTURE_FILE)) : null;
const secret = fixture?.secret || __ENV.LOAD_TEST_SECRET;
const accounts = fixture?.accounts || (__ENV.TEST_EMAIL && __ENV.TEST_PASSWORD
  ? [{ kind: 'reader', email: __ENV.TEST_EMAIL, password: __ENV.TEST_PASSWORD }] : []);
if (!secret || !accounts.length) throw new Error('Provide dedicated fixture credentials. Never use production accounts.');
const shapes = {
  smoke: { readers: 1, writers: 0, smoke: true }, 'write-smoke': { readers: 0, writers: 1, smoke: true },
  'read-10': { readers: 10, writers: 0 }, 'read-20': { readers: 20, writers: 0 },
  'read-50': { readers: 50, writers: 0 }, 'read-100': { readers: 100, writers: 0 },
  'write-10': { readers: 0, writers: 10 }, 'write-20': { readers: 0, writers: 20 }, 'write-50': { readers: 0, writers: 50 },
  'mixed-100-20': { readers: 100, writers: 20 }, 'mixed-100-50': { readers: 100, writers: 50 }, sustained: { readers: 100, writers: 20 },
  'timing-20': { readers: 16, writers: 4 },
};
const shape = shapes[profile];
if (!shape) throw new Error('Unknown load profile. Select a documented progressive profile.');
if (shape.writers && (!fixture?.actionId || !fixture.memberIds?.length || !fixture.writeServices)) throw new Error('Write workloads require a freshly provisioned isolated fixture and Server Action ID.');
const reads = [
  { name: 'dashboard', path: '/portal/reports', marker: 'Member Registrations' },
  { name: 'members', path: '/portal/members', marker: 'Members pagination' },
  { name: 'services', path: '/portal/services', marker: 'Search services' },
  { name: 'attendance', path: '/portal/attendance', marker: 'Attendance' },
  { name: 'session', path: '/api/portal/session' },
];
const duration = __ENV.TEST_DURATION || (profile === 'sustained' ? '5m' : profile === 'timing-20' ? '30m' : '30s');
const scenario = (vus, execution) => shape.smoke
  ? { executor: 'per-vu-iterations', vus, iterations: 1, maxDuration: '1m', exec: execution }
  : { executor: 'constant-vus', vus, duration, gracefulStop: '10s', exec: execution };
const scenarios = {};
if (shape.readers) scenarios.readers = scenario(shape.readers, 'browse');
if (shape.writers) scenarios.writers = scenario(shape.writers, 'writeAttendance');
const authFailures = new Counter('authentication_failures');
const authDuration = new Trend('authentication_duration', true);
const appFailures = new Rate('application_failures');
const operations = new Counter('application_requests');
const successful = new Counter('application_successes');
const readDuration = new Trend('application_read_duration', true);
const dashboardDuration = new Trend('dashboard_duration', true);
const writeDuration = new Trend('application_write_duration', true);
const recorded = new Counter('writes_recorded');
const duplicates = new Counter('writes_duplicate');
const thresholds = {
  application_failures: [{ threshold: 'rate<0.01', abortOnFail: true, delayAbortEval: '10s' }],
  authentication_failures: ['count==0'], checks: ['rate==1'],
};
if (shape.readers) {
  thresholds.application_read_duration = ['p(95)<=1500']; thresholds.dashboard_duration = ['p(95)<=2500'];
  for (const operation of reads) thresholds[`application_requests{operation:${operation.name}}`] = ['count>0'];
  for (const operation of reads.filter(item => item.name !== 'dashboard')) thresholds[`application_read_duration{operation:${operation.name}}`] = ['p(95)<=1500'];
}
if (shape.writers) { thresholds.application_write_duration = ['p(95)<=2000'];thresholds.writes_recorded = ['count>0']; }
export const options = { scenarios, thresholds, noCookiesReset: true, summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'] };

let authenticated = false;
let account;
function authenticate(kind) {
  if (authenticated) return;
  const choices = accounts.filter(a => a.kind === kind);
  if (!choices.length) exec.test.abort(`No dedicated ${kind} accounts were supplied.`);
  account = choices[(exec.vu.idInTest - 1) % choices.length];
  sleep(((exec.vu.idInTest - 1) % 10) * 0.1);
  const response = http.post(`${baseUrl}/api/load-test/login`, JSON.stringify({ email: account.email, password: account.password }), {
    headers: { 'Content-Type': 'application/json', 'x-load-test-secret': secret }, redirects: 0, timeout: '20s', tags: { operation: 'authenticate' },
  });
  authDuration.add(response.timings.duration);
  let payload;try { payload = response.json(); } catch { payload = null; }
  const valid = check(response, {
    'authentication succeeds': r => r.status === 200 && payload?.success === true,
    'backend is explicitly isolated and local': () => payload?.isolated === true,
    'SSR session cookies are issued': r => Object.keys(r.cookies || {}).some(name => /^sb-.+-auth-token(?:\.\d+)?$/.test(name)),
  });
  if (!valid) { authFailures.add(1);exec.test.abort(`Authentication/isolation check failed (HTTP ${response.status}). No workload continued.`); }
  authenticated = true;
}
function visit(operation) {
  const response = http.get(`${baseUrl}${operation.path}`, { redirects: 0, timeout: '20s', tags: { operation: operation.name } });
  let valid;
  if (operation.name === 'session') { let data;try { data = response.json(); } catch { data = null; }valid = response.status === 200 && typeof data?.userId === 'string' && typeof data?.revision === 'string'; }
  else valid = protectedPageOk(response, operation.marker);
  check(response, { [`${operation.name}: protected content, no error page`]: () => valid });
  operations.add(1, { operation: operation.name });appFailures.add(!valid);
  if (valid) successful.add(1, { operation: operation.name });
  if (operation.name === 'dashboard') dashboardDuration.add(response.timings.duration);
  else readDuration.add(response.timings.duration, { operation: operation.name });
  if (!valid) console.error(`Protected read failed: ${operation.name}, HTTP ${response.status}`);
}
function think() { sleep(Number(__ENV.THINK_SECONDS || 1) + Math.random() * 0.5); }
export function browse() {
  authenticate('reader');
  if (shape.smoke) {
    const entry = http.get(`${baseUrl}/portal`, { redirects: 0, timeout: '20s', tags: { operation: 'portal-entry' } });
    const destination = portalDestination(entry.headers.Location, baseUrl, entry.body);
    check(entry, { 'portal entry redirects only to an allowed same-origin workspace': r => [200, 302, 303, 307, 308].includes(r.status) && destination !== null });
    for (const operation of reads) { visit(operation);think(); }return;
  }
  visit(reads[(__ITER + exec.vu.idInTest - 1) % reads.length]);think();
}
export function writeAttendance() {
  authenticate('writer');
  const slots = fixture.writeServices[account.branchIds[0]];
  if (!slots?.length) exec.test.abort('No isolated ongoing Services exist for this writer scope.');
  const index = __ITER * 150 + exec.vu.idInTest - 1;
  const service = slots[Math.floor(index / fixture.memberIds.length)];
  if (!service) exec.test.abort('Isolated write fixture exhausted; provision a larger fresh run.');
  const member = fixture.memberIds[index % fixture.memberIds.length];
  const response = http.post(`${baseUrl}/portal/services/${service}/attendance`, JSON.stringify([service, member]), {
    headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'Next-Action': fixture.actionId, Accept: 'text/x-component', Origin: baseUrl },
    redirects: 0, timeout: '20s', tags: { operation: 'attendance-write' },
  });
  const valid = writeRecorded(response);
  check(response, { 'QR attendance is newly recorded by the real Server Action': () => valid });
  operations.add(1, { operation: 'attendance-write' });appFailures.add(!valid);writeDuration.add(response.timings.duration);
  if (valid) { recorded.add(1);successful.add(1, { operation: 'attendance-write' }); }
  else if (/"outcome":"duplicate"/.test(String(response.body || ''))) duplicates.add(1);
  if (!valid) console.error(`Attendance write failed: HTTP ${response.status}`);
  think();
}
export function handleSummary(data) {
  const path = __ENV.SUMMARY_PATH || 'load-summary.json';
  return { [path]: JSON.stringify({ profile, workload: { readers: shape.readers, writers: shape.writers, duration: shape.smoke ? 'one browsing session' : duration, read_distribution: shape.readers ? '20% each: dashboard, members, services, attendance, session (rotating per VU)' : 'unexercised', write_operation: shape.writers ? 'existing QR attendance Server Action, unique member/service pairs' : 'unexercised', think_seconds: `${__ENV.THINK_SECONDS || 1} to +0.5 seconds`, authentication: 'once per VU session; independent persistent cookie jars' }, ...data }, null, 2) };
}
