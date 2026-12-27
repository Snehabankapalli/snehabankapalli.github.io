"use strict";

// All identifiers and amounts are generated. The source log starts at offset 1.
function fixture(size) {
  const initial = [], changes = [];
  const expected = new Map();
  for (let id = 1; id <= size; id++) {
    const cents = 100 + (id * 7919) % 50000;
    const payer = id % 7;
    initial.push({seq: id, id, payer, cents});
    expected.set(id, {payer, cents});
    if (id % 10 === 0) {
      const seq = size + changes.length + 1;
      if (id % 50 === 0) {
        changes.push({seq, id, remove: true});
        expected.delete(id);
      } else {
        changes.push({seq, id, payer, cents: cents + 25});
        expected.set(id, {payer, cents: cents + 25});
      }
    }
  }
  return {initial, changes, expected};
}

function empty() {
  return {offset: 0, rows: new Map()};
}

// Single writer, immutable source offsets. Publish rows and offset together.
function apply(state, batch, interruptAfter = Infinity) {
  const rows = new Map(state.rows);
  let offset = state.offset;
  for (const event of batch) {
    const {seq, id, cents, payer} = event;
    if (!Number.isSafeInteger(seq) || seq < 1) throw Error("invalid offset");
    if (seq <= offset) continue;
    if (seq !== offset + 1) throw Error("missing offset");
    if (!Number.isSafeInteger(id) || id < 1) throw Error("invalid key");
    if (event.remove === true) {
      if (!rows.delete(id)) throw Error("unknown reversal");
    } else {
      if (!Number.isSafeInteger(cents) || cents < 0 ||
          !Number.isInteger(payer) || payer < 0 || payer > 6) {
        throw Error("invalid claim");
      }
      rows.set(id, {payer, cents});
    }
    offset = seq;
    if (offset - state.offset === interruptAfter) throw Error("interrupted");
  }
  return {rows, offset};
}

function reconcile(source, target) {
  const missing = [], extra = [], changed = [];
  for (const [id, claim] of source) {
    const row = target.get(id);
    if (!row) missing.push(id);
    else if (row.cents !== claim.cents || row.payer !== claim.payer) changed.push(id);
  }
  for (const id of target.keys()) if (!source.has(id)) extra.push(id);
  return {missing, extra, changed};
}

function check(condition, message) {
  if (!condition) throw Error(message);
}

function verified(state, input) {
  const diff = reconcile(input.expected, state.rows);
  check(Object.values(diff).every(ids => !ids.length), "parity failed");
  check(state.offset === input.initial.length + input.changes.length, "stale checkpoint");
}

function tests() {
  const data = fixture(100);
  const snapshot = apply(empty(), data.initial);
  const recovered = apply(snapshot, data.changes);
  verified(recovered, data);
  check(recovered.rows.size === 98 && !recovered.rows.has(50), "reversals");
  check(recovered.rows.get(10).cents === 29315, "adjustment");
  verified(apply(recovered, data.changes), data);
  verified(apply(apply(snapshot, data.changes.slice(0, 3)), data.changes), data);

  function rejected(batch, reason, stop) {
    let message;
    try { apply(snapshot, batch, stop); } catch (error) { message = error.message; }
    check(message === reason, reason);
    check(snapshot.offset === 100 && snapshot.rows.size === 100 &&
          snapshot.rows.get(10).cents === 29290, "partial publication");
  }
  rejected(data.changes, "interrupted", 6);
  verified(apply(snapshot, data.changes), data);
  rejected(data.changes.slice(1), "missing offset");
  rejected([{seq: 101, id: 0}], "invalid key");
  rejected([{seq: 101, id: 1, payer: 1, cents: -5}], "invalid claim");
  rejected([{seq: 101, id: 101, remove: true}], "unknown reversal");

  const corrupt = new Map(recovered.rows);
  corrupt.set(1, recovered.rows.get(2));
  corrupt.set(2, recovered.rows.get(1));
  const total = rows => [...rows.values()].reduce((sum, row) => sum + row.cents, 0);
  check(total(corrupt) === total(data.expected), "control total");
  check(reconcile(data.expected, corrupt).changed.join() === "1,2", "swap");
  corrupt.delete(3);
  corrupt.set(999, recovered.rows.get(3));
  const diff = reconcile(data.expected, corrupt);
  check(diff.missing.join() === "3" && diff.extra.join() === "999", "key drift");
  return "PASS: adjustments, reversals, replay, overlap, rollback, recovery, validation and reconciliation";
}

function benchmark(size, clock = Date.now) {
  const data = fixture(size);
  const samples = [];
  for (let run = 0; run < 6; run++) {
    const start = clock();
    const snapshot = apply(empty(), data.initial);
    const loaded = clock();
    const result = apply(snapshot, data.changes);
    const updated = clock();
    verified(result, data);
    const end = clock();
    if (run) samples.push([loaded - start, updated - loaded, end - updated]);
  }
  const medianMs = [0, 1, 2].map(i => samples.map(row => row[i]).sort((a,b) => a-b)[2]);
  return {size, changes: data.changes.length, finalRows: data.expected.size, samples, medianMs};
}

if (typeof module !== "undefined") {
  module.exports = {tests, benchmark};
  if (require.main === module) {
    console.log(tests());
    for (const n of [10000, 100000]) console.log(JSON.stringify(benchmark(n)));
  }
}
