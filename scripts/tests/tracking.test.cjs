const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.resolve(__dirname, "../../assets/js/tracking.js"), "utf8"
);

test("initializes both tracking services and a single non-debug GA page view", () => {
  const scripts = [];
  const dataLayer = [{ event: "existing" }];
  const window = { dataLayer };
  const document = {
    createElement(tag) {
      assert.equal(tag, "script");
      return {};
    },
    head: { appendChild(script) { scripts.push(script); } }
  };
  const context = vm.createContext({ window, document });
  vm.runInContext(source, context);

  assert.equal(window.dataLayer, dataLayer);
  assert.equal(dataLayer.length, 3);
  assert.equal(dataLayer[1][0], "js");
  assert.equal(dataLayer[2][0], "config");
  assert.equal(dataLayer[2][1], "G-1M1TVZT13N");
  assert.equal(dataLayer[2][2].send_page_view, true);
  assert.ok(!Object.hasOwn(dataLayer[2][2], "debug_mode"));
  assert.deepEqual(scripts.map(s => s.src), [
    "https://www.googletagmanager.com/gtag/js?id=G-1M1TVZT13N",
    "https://www.clarity.ms/tag/y1c670qxg2"
  ]);
  assert.ok(scripts.every(s => s.async === true));

  window.clarity("set", "test", "value");
  assert.equal(window.clarity.q.length, 1);
  assert.equal(window.clarity.q[0][0], "set");

  vm.runInContext(source, context);
  assert.equal(dataLayer.length, 3);
  assert.equal(scripts.length, 2);
});
