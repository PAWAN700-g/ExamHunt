const test = require("node:test");
const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");

const { askConfirmation } = require("./bootstrap-admin");
const {
  isValidSuperAdminConfirmationPhrase,
} = require("./bootstrap-super-admin");

async function simulatePrompt(line) {
  const input = new PassThrough();
  const output = new PassThrough();
  const promise = askConfirmation('Type "PROMOTE SUPER_ADMIN": ', { input, output });
  if (line !== null) {
    input.end(`${line}\n`);
  } else {
    input.end();
  }
  const normalized = await promise;
  return {
    normalized,
    accepted: isValidSuperAdminConfirmationPhrase(normalized),
  };
}

test('accepts exact uppercase "PROMOTE SUPER_ADMIN"', async () => {
  const res = await simulatePrompt("PROMOTE SUPER_ADMIN");
  assert.equal(res.accepted, true);
});

test('accepts " PROMOTE SUPER_ADMIN " after trimming', async () => {
  const res = await simulatePrompt("  PROMOTE SUPER_ADMIN  ");
  assert.equal(res.accepted, true);
});

test('rejects lowercase "promote super_admin", "PROMOTE", and empty input', async () => {
  assert.equal((await simulatePrompt("promote super_admin")).accepted, false);
  assert.equal((await simulatePrompt("PROMOTE")).accepted, false);
  assert.equal((await simulatePrompt("")).accepted, false);
  assert.equal((await simulatePrompt(null)).accepted, false);
});
