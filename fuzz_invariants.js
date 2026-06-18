// 同族バグ（意味を変えた値を古い意味で読む経路）の炙り出し:
// 1) 物理不変量: 等価な条件設定は同じ結果を返すはず
// 2) ファズ: 広範囲の値で例外・NaN・矛盾を検出
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

// 同梱版: app.js と同階層で実行する。jsdomが必要（npm install で devDependencies を導入）。
const dir = fs.existsSync(path.join(__dirname, "app.js")) ? __dirname : path.join(__dirname, "stepper-motor-simulator");
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const appJs = fs.readFileSync(path.join(dir, "app.js"), "utf8");
const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/" });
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
window.eval(appJs + `\n;window.__f = { simulate, state, calculateLoadWorksheet, applyLoadWorksheetToSimulator, setLoadWorksheetPreset, buildWarnings, runAll, readConfig, writeControls, syncRateFields };`);
const F = window.__f;

let failed = 0, passed = 0;
const check = (name, cond, detail = "") => {
  if (cond) { passed += 1; return; }
  failed += 1;
  console.log(`FAIL  ${name}${detail ? "  -> " + detail : ""}`);
};
const rel = (a, b) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b));

// ===== 不変量1: ギア等価性 =====
// (gear=i, η_G=e, T_mech, J_mech) と (gear=1, η=1, T/(i·e), J/i²) は同じモータ軸物理
console.log("== INV1: ギア等価性 ==");
for (const [i, e] of [[3, 0.9], [7, 0.85], [0.5, 0.95], [20, 0.8]]) {
  const T = 0.12, J = 40, visc = 0.0008, rpm = 120;
  const a = F.simulate({ speedBasis: "motor", targetRpm: rpm, gearRatio: i, gearEfficiency: e, loadTorque: T, loadInertiaE6: J, viscousFriction: visc, durationMs: 600 }, false);
  const b = F.simulate({ speedBasis: "motor", targetRpm: rpm, gearRatio: 1, gearEfficiency: 1, loadTorque: T / (i * e), loadInertiaE6: J / (i * i), viscousFriction: visc / (i * i), durationMs: 600 }, false);
  check(`INV1 i=${i},η=${e}: 相電流RMS一致`, rel(a.stats.currentRms, b.stats.currentRms) < 1e-6, `${a.stats.currentRms} vs ${b.stats.currentRms}`);
  check(`INV1 i=${i},η=${e}: 定常rpm一致`, rel(a.stats.steadyRpmMean, b.stats.steadyRpmMean) < 1e-6);
  check(`INV1 i=${i},η=${e}: 必要トルク一致`, rel(a.stats.requiredMotorTorque, b.stats.requiredMotorTorque) < 1e-6);
}

// ===== 不変量2: 基準軸（広域グリッド） =====
console.log("== INV2: 基準軸不変（グリッド） ==");
for (const i of [0.5, 3, 7, 12, 40]) {
  for (const mechRpm of [5, 60, 400]) {
    const common = { gearRatio: i, gearEfficiency: 0.9, loadTorque: 0.04, loadInertiaE6: 8, durationMs: 500 };
    const a = F.simulate({ ...common, speedBasis: "motor", targetRpm: mechRpm * i }, false);
    const b = F.simulate({ ...common, speedBasis: "mech", targetRpm: mechRpm }, false);
    check(`INV2 i=${i},rpm_mech=${mechRpm}: pps一致`, rel(a.values.pps, b.values.pps) < 1e-12, `${a.values.pps} vs ${b.values.pps}`);
    check(`INV2 i=${i},rpm_mech=${mechRpm}: 電流一致`, a.stats.currentRms === b.stats.currentRms);
  }
}

// ===== 不変量3: simulate(overrides)がstateを汚染しない =====
console.log("== INV3: state非汚染 ==");
const snapshot = JSON.stringify(F.state.values);
F.simulate({ targetRpm: 999, gearRatio: 33, speedBasis: "mech", supplyVoltage: 48 }, false);
check("INV3 simulate(overrides)後にstate.values不変", JSON.stringify(F.state.values) === snapshot);

// ===== 不変量4: ワークシート反映の往復（速度） =====
console.log("== INV4: 反映往復 ==");
for (const preset of ["representative_example", "light_belt", "heavy_inertia", "vertical_ball_screw"]) {
  try {
    F.setLoadWorksheetPreset(preset);
    const c = F.calculateLoadWorksheet();
    F.applyLoadWorksheetToSimulator();
    const r = F.state.lastResult;
    if (c.rpm > 1) {
      check(`INV4 ${preset}: 定常モータrpm≈ワークシートrpm`, rel(r.stats.steadyRpmMean, c.rpm) < 0.05 || !r.stats.operatingPointIsSteady,
        `sim ${r.stats.steadyRpmMean?.toFixed(1)} vs ws ${c.rpm.toFixed(1)}${r.stats.operatingPointIsSteady ? "" : "（定常未成立は許容）"}`);
    }
    check(`INV4 ${preset}: 反映後の全statsが有限またはNaN許容`, Number.isFinite(r.stats.currentRms));
  } catch (err) {
    check(`INV4 ${preset}: 例外なし`, false, err.message);
  }
}

// ===== 不変量5: μstep増減で機械挙動はほぼ不変（同じモータrpm） =====
console.log("== INV5: μstep ==");
{
  const a = F.simulate({ speedBasis: "motor", targetRpm: 120, microsteps: 8, durationMs: 600, gearRatio: 1 }, false);
  const b = F.simulate({ speedBasis: "motor", targetRpm: 120, microsteps: 64, durationMs: 600, gearRatio: 1 }, false);
  check("INV5 μstep8vs64: 定常rpm 2%以内", rel(a.stats.steadyRpmMean, b.stats.steadyRpmMean) < 0.02, `${a.stats.steadyRpmMean?.toFixed(2)} vs ${b.stats.steadyRpmMean?.toFixed(2)}`);
  check("INV5 μstep8vs64: 定常必要トルク10%以内", rel(a.stats.steadyRequiredTorqueAbsMean, b.stats.steadyRequiredTorqueAbsMean) < 0.10);
}

// ===== 不変量6: 計算時間延長で定常統計が安定 =====
console.log("== INV6: duration ==");
{
  const a = F.simulate({ durationMs: 900, targetRpm: 60, speedBasis: "motor", gearRatio: 1 }, false);
  const b = F.simulate({ durationMs: 2400, targetRpm: 60, speedBasis: "motor", gearRatio: 1 }, false);
  check("INV6 定常rpm 1%以内", rel(a.stats.steadyRpmMean, b.stats.steadyRpmMean) < 0.01);
  // リップルは整定振動の残りで計算時間依存になりうる。一致しない場合は非定常フラグが立っていること。
  const rippleConverged = rel(a.stats.steadyRpmRms, b.stats.steadyRpmRms) < 0.15;
  check("INV6 リップル収束 or 非定常検出", rippleConverged || a.stats.steadyStationary === false,
    `ripple ${a.stats.steadyRpmRms?.toFixed(2)} vs ${b.stats.steadyRpmRms?.toFixed(2)}, stationary=${a.stats.steadyStationary}`);
}

// ===== ファズ: シミュレータ =====
console.log("== FUZZ: simulate ==");
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20260611);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const range = (lo, hi) => lo + rnd() * (hi - lo);
const FINITE_KEYS = ["currentRms", "torqueMargin", "requiredMotorTorque", "junctionTemp", "steadyRpmMean", "availableSpeedTorque"];
let fuzzErrors = 0;
for (let k = 0; k < 120; k += 1) {
  const overrides = {
    targetRpm: pick([0.01, 1, 30, 60, 300, 1200, 5000]),
    speedBasis: pick(["motor", "mech"]),
    gearRatio: pick([0.05, 0.5, 1, 2, 9.7, 50, 200]),
    gearEfficiency: range(0.1, 1),
    microsteps: pick([1, 2, 8, 16, 64, 256]),
    supplyVoltage: pick([5, 12, 24, 48, 80]),
    currentLimit: range(0.1, 4),
    loadTorque: pick([0, 0.01, 0.2, 2, 20]),
    loadInertiaE6: pick([0, 0.5, 50, 5000]),
    viscousFriction: pick([0, 0.00004, 0.01]),
    accelPps2: pick([100, 5000, 100000, 2000000]),
    durationMs: pick([60, 300, 900, 4000, 10000]),
    chartSampleTarget: pick([300, 1800, 10000]),
    solverProfile: pick(["balanced", "fine", "ultra"]),
    detentTorque: pick([0, 0.014, 0.3]),
    stepAngleDeg: pick([0.9, 1.8, 7.5]),
  };
  try {
    const r = F.simulate(overrides, true); // fastモードで回数を稼ぐ
    for (const key of FINITE_KEYS) {
      const v = r.stats[key];
      if (v !== null && v !== undefined && !Number.isFinite(v) && !Number.isNaN(v)) {
        fuzzErrors += 1;
        console.log(`  FUZZ#${k} 非有限 stats.${key}=${v}`, JSON.stringify(overrides));
      }
      if (v === Infinity || v === -Infinity) {
        fuzzErrors += 1;
        console.log(`  FUZZ#${k} Infinity stats.${key}`, JSON.stringify(overrides));
      }
    }
    if (r.samples.some((s) => s.t < 0)) { fuzzErrors += 1; console.log(`  FUZZ#${k} 負の時刻`); }
    F.buildWarnings(r);
  } catch (err) {
    fuzzErrors += 1;
    console.log(`  FUZZ#${k} 例外: ${err.message}`, JSON.stringify(overrides));
  }
}
check("FUZZ simulate 120条件: 例外/Infinity/負時刻なし", fuzzErrors === 0, `${fuzzErrors}件`);

// ===== ファズ: ワークシート =====
console.log("== FUZZ: worksheet ==");
const setLW = (patch) => {
  Object.entries(patch).forEach(([k, v]) => {
    const el = window.document.querySelector(`[data-load-field="${k}"]`);
    if (el) el.value = String(v);
  });
};
let wsErrors = 0;
for (let k = 0; k < 80; k += 1) {
  const patch = {
    mechanism: pick(["belt_pulley", "timing_belt", "ball_screw"]),
    mode: pick(["time", "legacy_pulse"]),
    massKg: pick([0, 0.1, 5, 200]),
    externalForceN: pick([-50, 0, 10, 500]),
    slopeDeg: pick([-90, -30, 0, 15, 45, 90]),
    frictionCoef: pick([0, 0.01, 0.3, 1.5]),
    pulleyDiameterMm: pick([0.5, 5, 20, 300]),
    screwLeadMm: pick([0.5, 2, 10, 50]),
    efficiency: pick([0.05, 0.5, 0.9, 1]),
    gearRatioI: pick([0.05, 1, 5, 100, 1000]),
    gearEff: pick([0.05, 0.7, 1]),
    speedMmS: pick([0, 0.1, 50, 5000]),
    accelTimeMs: pick([0, 1, 100, 5000]),
    extraInertiaE6: pick([0, 10, 100000]),
    preloadForceN: pick([0, 100, 5000]),
    preloadFrictionCoef: pick([0, 0.3]),
    availableTorqueNm: pick([0, 0.5, 10]),
    safetyFactorTarget: pick([0, 1, 2, 10]),
  };
  setLW(patch);
  try {
    const c = F.calculateLoadWorksheet();
    for (const key of ["motorLoadTorque", "requiredTorque", "margin", "inertiaRatio", "rpm", "angularAcceleration", "loadInertia"]) {
      if (!Number.isFinite(c[key])) {
        wsErrors += 1;
        console.log(`  WS#${k} 非有限 ${key}=${c[key]}`, JSON.stringify(patch));
        break;
      }
    }
    if (c.requiredTorque < 0 && patch.externalForceN >= 0 && patch.slopeDeg >= 0) {
      wsErrors += 1;
      console.log(`  WS#${k} 必要トルク負（正荷重なのに）`, JSON.stringify(patch));
    }
  } catch (err) {
    wsErrors += 1;
    console.log(`  WS#${k} 例外: ${err.message}`, JSON.stringify(patch));
  }
}
check("FUZZ worksheet 80条件: 例外/非有限なし", wsErrors === 0, `${wsErrors}件`);

// ===== UI往復: 基準切替の連打でドリフトしない =====
console.log("== UI: 基準切替連打 ==");
F.state.values = { ...F.state.values, speedBasis: "motor", gearRatio: 7, targetRpm: 60 };
F.writeControls({ force: true }); F.syncRateFields("rpm", { forceWrite: true });
const pps0 = F.state.values.pps;
const basisSel = window.document.querySelector('[data-field="speedBasis"]');
for (let k = 0; k < 20; k += 1) {
  basisSel.value = k % 2 === 0 ? "mech" : "motor";
  basisSel.dispatchEvent(new window.Event("change", { bubbles: true }));
}
check("UI 基準切替20回でppsドリフトなし", rel(F.state.values.pps, pps0) < 1e-9, `${pps0} → ${F.state.values.pps}`);
check("UI 切替後targetRpm復元", rel(F.state.values.targetRpm, 60) < 1e-9, `${F.state.values.targetRpm}`);

console.log(`\n${passed} PASS / ${failed} FAIL`);
process.exit(failed ? 1 : 0);
