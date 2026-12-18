const test = require("node:test");
const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");

const {
  askConfirmation,
  isValidConfirmationPhrase,
} = require("./bootstrap-admin");

async function simulatePrompt(line) {
  const input = new PassThrough();
  const output = new PassThrough();
  const promise = askConfirmation('Type "PROMOTE": ', { input, output });
  if (line !== null) {
    input.end(`${line}\n`);
  } else {
    input.end();
  }
  const normalized = await promise;
  return {
    normalized,
    accepted: isValidConfirmationPhrase(normalized),
  };
}

test('accepts exact uppercase "PROMOTE" from interactive readline prompt', async () => {
  const res = await simulatePrompt("PROMOTE");
  assert.equal(res.normalized, "PROMOTE");
  assert.equal(res.accepted, true);
});

test('accepts " PROMOTE " with surrounding whitespace after trimming', async () => {
  const res = await simulatePrompt(" PROMOTE ");
  assert.equal(res.normalized, "PROMOTE");
  assert.equal(res.accepted, true);
});

test('rejects lowercase "promote" (case-sensitive)', async () => {
  const res = await simulatePrompt("promote");
  assert.equal(res.normalized, "promote");
  assert.equal(res.accepted, false);
});

test("rejects empty and whitespace-only input as well as EOF", async () => {
  const emptyLine = await simulatePrompt("");
  assert.equal(emptyLine.normalized, "");
  assert.equal(emptyLine.accepted, false);

  const spacesOnly = await simulatePrompt("   ");
  assert.equal(spacesOnly.normalized, "");
  assert.equal(spacesOnly.accepted, false);

  const eofOnly = await simulatePrompt(null);
  assert.equal(eofOnly.normalized, "");
  assert.equal(eofOnly.accepted, false);
});
