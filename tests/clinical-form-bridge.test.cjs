const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/clinicalFormBridge.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const bridgeModule = new Module('clinical-form-bridge');
bridgeModule.require = name => {
  assert.equal(name, './mobileApi');
  return { API_BASE_URL: 'http://10.0.2.2:8080/api/mobile' };
};
bridgeModule._compile(compiled, 'clinical-form-bridge');
const bridge = bridgeModule.exports;
const origin = 'http://10.0.2.2:8080';
const access = `${origin}/mobile/hospital/mixture-request/${'A'.repeat(64)}?expires=123&signature=test`;

test('only the configured backend can supply the one-use clinical access URL', () => {
  assert.equal(bridge.clinicalAccessUrl(access), access);
  for (const value of [access.replace('10.0.2.2', 'untrusted.example'), access.replace('/mobile/hospital/mixture-request/', '/other/'), `${access}#fragment`, access.replace('http://', 'http://user:password@')]) {
    assert.throws(() => bridge.clinicalAccessUrl(value));
  }
});

test('clinical navigation stays within the allowed hospital form routes', () => {
  for (const category of ['nutricionales', 'oncologicos']) {
    assert.equal(bridge.isClinicalNavigation(`${origin}/admin/${category}/solicitudes/create?request_popup=1`, access), true);
    assert.equal(bridge.isClinicalNavigation(`${origin}/admin/${category}/solicitudes`, access), true);
  }
  for (const value of [`${origin}/admin/users`, `${origin}/login`, `${origin}/`, 'http://untrusted.example/admin/nutricionales/solicitudes', 'invalid']) {
    assert.equal(bridge.isClinicalNavigation(value, access), false);
  }
});

test('Android messages may report origin only while page navigation remains restricted', () => {
  assert.equal(bridge.isClinicalOrigin(`${origin}/`, access), true);
  assert.equal(bridge.isClinicalNavigation(`${origin}/`, access), false);
  assert.equal(bridge.isClinicalOrigin('http://10.0.2.2:9999/', access), false);
  assert.equal(bridge.isClinicalOrigin('https://untrusted.example/', access), false);
  assert.equal(bridge.isClinicalOrigin('', access), false);
});

test('the clinical bridge ignores malformed messages and accepts typed lifecycle events', () => {
  const events = [];
  const props = { onReady: () => events.push('ready'), onSaved: () => events.push('saved'), onBusy: busy => events.push(busy) };
  for (const value of ['malformed', null, { type: 'other', action: 'saved' }, { type: 'mezclaspro:workflow-modal', action: 'busy', busy: 'true' }, { type: 'mezclaspro:workflow-modal', action: 'unknown' }]) {
    bridge.receiveClinicalMessage(value, props);
  }
  assert.deepEqual(events, []);
  bridge.receiveClinicalMessage(JSON.stringify({ type: 'mezclaspro:workflow-modal', action: 'ready' }), props);
  bridge.receiveClinicalMessage({ type: 'mezclaspro:workflow-modal', action: 'busy', busy: true }, props);
  bridge.receiveClinicalMessage({ type: 'mezclaspro:workflow-modal', action: 'saved' }, props);
  assert.deepEqual(events, ['ready', true, 'saved']);
});
