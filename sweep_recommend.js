// 代表シナリオごとに compareDrivers を回し、上位ICを抽出する。
// スコアはシミュレーション結果（余裕・誤差・熱・電圧電流適合）と
// 主観品質係数(quality)の合成である点に注意。
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const dir = path.join(__dirname, "stepper-motor-simulator");
const dom = new JSDOM(fs.readFileSync(path.join(dir, "index.html"), "utf8"), { runScripts: "outside-only", url: "http://localhost/" });
const { window } = dom;
const noopCtx = new Proxy({}, {
  get(_, prop) {
    if (prop === "canvas") return { width: 920, height: 360 };
    if (prop === "measureText") return () => ({ width: 10 });
    return typeof prop === "string" ? () => undefined : undefined;
  },
  set() { return true; },
});
window.HTMLCanvasElement.prototype.getContext = () => noopCtx;
window.requestAnimationFrame = (cb) => setTimeout(cb, 0);
window.eval(fs.readFileSync(path.join(dir, "app.js"), "utf8") + ";window.__s={state,compareDrivers,DRIVERS};");
const S = window.__s;

// シナリオ: [名前, モータ/負荷/指令の上書き]
const scenarios = [
  ["A. 小型静音 12V/0.8A 卓上機器 (NEMA14級, 300rpm)", {
    supplyVoltage: 12, currentLimit: 0.8, ratedCurrent: 0.8, resistance: 4.2, inductanceMh: 5.5,
    holdingTorque: 0.14, rotorInertiaE4: 0.012, targetRpm: 300, microsteps: 16,
    loadTorque: 0.02, loadInertiaE6: 5, gearRatio: 1,
  }],
  ["B. 標準 24V/1.5A 汎用搬送 (NEMA17, 600rpm)", {
    supplyVoltage: 24, currentLimit: 1.5, ratedCurrent: 1.5, resistance: 2.1, inductanceMh: 4.4,
    holdingTorque: 0.48, rotorInertiaE4: 0.054, targetRpm: 600, microsteps: 16,
    loadTorque: 0.08, loadInertiaE6: 30, gearRatio: 1,
  }],
  ["C. 高速 48V/2A 低Lモータ (NEMA17, 1500rpm)", {
    supplyVoltage: 48, currentLimit: 2.0, ratedCurrent: 2.0, resistance: 1.4, inductanceMh: 3.0,
    holdingTorque: 0.59, rotorInertiaE4: 0.082, targetRpm: 1500, microsteps: 16,
    loadTorque: 0.05, loadInertiaE6: 20, gearRatio: 1,
  }],
  ["D. 大電流 48V/2.8A NEMA24 (PKP268級, 450rpm)", {
    supplyVoltage: 48, currentLimit: 2.8, ratedCurrent: 2.8, resistance: 1.2, inductanceMh: 4.6,
    holdingTorque: 2.3, rotorInertiaE4: 0.49, targetRpm: 450, microsteps: 16,
    loadTorque: 0.5, loadInertiaE6: 400, gearRatio: 1,
  }],
  ["E. 65V級 60V/4A 大型 (高速大トルク)", {
    supplyVoltage: 60, currentLimit: 4.0, ratedCurrent: 4.0, resistance: 0.65, inductanceMh: 2.4,
    holdingTorque: 3.0, rotorInertiaE4: 0.9, targetRpm: 900, microsteps: 16,
    loadTorque: 0.7, loadInertiaE6: 800, gearRatio: 1,
  }],
  ["F. バッテリー 7.4V/0.7A 携帯機器 (150rpm)", {
    supplyVoltage: 7.4, currentLimit: 0.7, ratedCurrent: 0.7, resistance: 4.5, inductanceMh: 4.0,
    holdingTorque: 0.1, rotorInertiaE4: 0.009, targetRpm: 150, microsteps: 16,
    loadTorque: 0.01, loadInertiaE6: 2, gearRatio: 1,
  }],
];

for (const [label, overrides] of scenarios) {
  S.state.values = { ...S.state.values, ...overrides, chopperAuto: true, durationMs: 600, solverProfile: "balanced" };
  const ranked = S.compareDrivers().sort((a, b) => b.score - a.score);
  console.log(`\n=== ${label} ===`);
  ranked.slice(0, 6).forEach(({ key, driver, result, score }, i) => {
    const st = result.stats;
    const vOk = overrides.supplyVoltage >= driver.voltageMin && overrides.supplyVoltage <= driver.voltageMax;
    console.log(`${i + 1}. ${driver.name.padEnd(13)} score=${score.toFixed(0).padStart(3)} margin=${st.torqueMargin?.toFixed(2)}x err=${st.maxErrorSteps?.toFixed(2)}step Tj=${st.junctionTemp?.toFixed(0)}°C Irms=${st.currentRms?.toFixed(2)}A ${vOk ? "" : "【電圧範囲外→内部クランプ】"}`);
  });
}
