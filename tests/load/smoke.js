/* global __ENV */
import http from 'k6/http';import { check } from 'k6';import { localBaseUrl } from './checks.js';
const base = localBaseUrl(__ENV.BASE_URL);
export const options = { vus: 1, iterations: 1, thresholds: { checks: ['rate==1'], http_req_failed: ['rate<0.01'] } };
export default function smoke() { const response = http.get(`${base}/login`, { redirects: 0, timeout: '20s' });check(response, { 'local sign-in page renders': r => r.status === 200 && String(r.body).includes('Sign in to your account') }); }
