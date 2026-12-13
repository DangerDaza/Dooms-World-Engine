/**
 * For tests only, loaded into a real SillyTavern with `node --require`:
 * what its server would send to Google's and OpenRouter's speech services
 * goes to a stand-in on this machine instead (DWE_TEST_VOICE_STANDIN, an
 * http address), so no test ever reaches a real service or sends one a
 * key. Every other request is left alone. The stand-in is told which
 * host was meant in `x-test-host`.
 */
const https = require('node:https');
const http = require('node:http');
const { syncBuiltinESMExports } = require('node:module');

const to = process.env.DWE_TEST_VOICE_STANDIN;
if (to) {
    const { hostname, port } = new URL(to);
    const HOSTS = new Set(['generativelanguage.googleapis.com', 'openrouter.ai']);
    const real = https.request;
    https.request = function request(options, onResponse) {
        if (options && typeof options === 'object' && HOSTS.has(options.host)) {
            return http.request({ ...options, host: hostname, port, headers: { ...options.headers, 'x-test-host': options.host } }, onResponse);
        }
        return real.apply(this, arguments);
    };
    syncBuiltinESMExports();
}
