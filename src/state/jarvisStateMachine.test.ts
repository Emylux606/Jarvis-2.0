import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionPhase,
  detectInitialQualityPreset,
  formatPhaseLabel,
  getReactorTargetParams,
  nextPhaseAfterPowerCommand,
  normalizeAudioBands,
  QUALITY_SPECS,
  sanitizeExternalUrl,
  suggestQualityDowngrade,
} from './jarvisStateMachine';

test('phase transitions obey state guards and allow interruption', () => {
  assert.equal(canTransitionPhase('standby', 'power_on'), true);
  assert.equal(canTransitionPhase('online', 'power_on'), false);
  assert.equal(canTransitionPhase('initializing', 'power_off'), true);
  assert.equal(nextPhaseAfterPowerCommand('standby', 'power_on'), 'initializing');
  assert.equal(nextPhaseAfterPowerCommand('initializing', 'power_off'), 'shutting_down');
  assert.equal(nextPhaseAfterPowerCommand('error', 'power_on'), 'initializing');
  assert.equal(nextPhaseAfterPowerCommand('online', 'reset'), 'standby');
});

test('reactor visual parameters distinguish standby, online, thinking, researching, and error', () => {
  const standby = getReactorTargetParams('standby', 'idle');
  const online = getReactorTargetParams('online', 'idle');
  const thinking = getReactorTargetParams('online', 'thinking');
  const researching = getReactorTargetParams('online', 'researching');
  const errorState = getReactorTargetParams('error', 'disconnected');

  assert.ok(online.coreIntensity > standby.coreIntensity * 3);
  assert.ok(online.facilityLightIntensity > standby.facilityLightIntensity);
  assert.ok(thinking.ringSpeedInner > online.ringSpeedInner);
  assert.ok(researching.conduitFlowSpeed > online.conduitFlowSpeed);
  assert.equal(errorState.primaryColorHex, 0xf45d5d);
  assert.notEqual(thinking.primaryColorHex, online.primaryColorHex);
});

test('audio band normalization extracts bass, mid, high, rms, and activity safely', () => {
  const silence = new Uint8Array(128);
  const sBands = normalizeAudioBands(silence, 48000, 256);
  assert.equal(sBands.active, false);
  assert.equal(sBands.rms, 0);

  const bassHeavy = new Uint8Array(128);
  bassHeavy[0] = 220;
  bassHeavy[1] = 200;
  const bBands = normalizeAudioBands(bassHeavy, 48000, 256);
  assert.equal(bBands.active, true);
  assert.ok(bBands.bass > bBands.high);
  assert.ok(bBands.peak <= 1);
  assert.ok(bBands.rms > 0);
});

test('quality tiers step down cleanly when fps drops', () => {
  assert.equal(detectInitialQualityPreset(390, 4), 'mobile');
  assert.equal(detectInitialQualityPreset(1440, 8), 'ultra');
  assert.equal(suggestQualityDowngrade('ultra', 18), 'high');
  assert.equal(suggestQualityDowngrade('high', 45), null);
  assert.equal(suggestQualityDowngrade('mobile', 12), null);
  assert.ok(QUALITY_SPECS.ultra.dustParticleCount > QUALITY_SPECS.mobile.dustParticleCount);
});

test('external url sanitizer rejects unsafe schemes', () => {
  assert.equal(sanitizeExternalUrl('https://example.com/report'), 'https://example.com/report');
  assert.equal(sanitizeExternalUrl('http://example.org'), 'http://example.org/');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,hi'), null);
});

test('phase label formatter produces plain human strings', () => {
  assert.equal(formatPhaseLabel('standby', 'idle'), 'Standby');
  assert.equal(formatPhaseLabel('online', 'researching'), 'Researching');
  assert.equal(formatPhaseLabel('online', 'disconnected'), 'Connection Warning');
});
