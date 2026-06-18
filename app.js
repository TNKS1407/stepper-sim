"use strict";

const TWO_PI = Math.PI * 2;
const CHART_SAMPLE_MIN = 300;
const CHART_SAMPLE_MAX = 10000;
const CHART_AREA = { left: 56, right: 18, top: 20, bottom: 34 };
const EXAMPLE_TORQUE_CURVE_JSON = JSON.stringify(
  {
    graph: {
      title: "速度-トルク曲線の入力例",
      type: "line_chart",
      description: "入力例です。実機のカタログ値または実測値に置き換えて使います。",
      confidence: 0.5,
    },
    axes: {
      x: {
        label: "Pulse rate",
        unit: "pps",
        scale: "linear",
        min: 0,
        max: null,
        tick_labels: [],
        confidence: 0.5,
      },
      y: {
        label: "Torque",
        unit: "N·m",
        scale: "linear",
        min: 0,
        max: null,
        tick_labels: [],
        confidence: 0.5,
      },
    },
    input_notes: {
      x_axis_basis: "ppsとだけ書いた場合は、カタログ曲線としてフルステップ相当PPSで扱います。STEP入力PPSの実測曲線ではPPS基準を切り替えてください。",
      y_axis_basis: "トルクはモータ軸の脱出トルクまたは使用したい上限トルクをN·mで入力します。",
    },
    curves: [
      {
        id: "pullout_example",
        label: "Pull-out torque example",
        legend_text: "Pull-out",
        y_axis: "y",
        point_order: "x_ascending",
        approx_points: [
          { x: 0, y: 0.8, confidence: 0.5 },
          { x: 500, y: 0.72, confidence: 0.5 },
          { x: 1000, y: 0.58, confidence: 0.5 },
          { x: 2000, y: 0.34, confidence: 0.5 },
          { x: 3200, y: 0.2, confidence: 0.5 },
          { x: 5000, y: 0.1, confidence: 0.5 },
        ],
        confidence: 0.5,
        notes: "入力例です。実機の曲線ではありません。",
      },
    ],
    warnings: ["入力例です。実機の曲線ではありません。"],
  },
  null,
  2
);

const EXAMPLE_MANUAL_OPERATING_POINTS = `x,torque_nm,label
60 rpm,0.08,低速試算
180 rpm,0.13,中速試算
0.9 kpps,0.18,フルステップkpps点
6400 input_pps,0.10,STEP入力PPS点`;

const PWM_PROFILES = {
  tmcStealth: {
    minKhz: 15.6,
    typKhz: 35.1,
    maxKhz: 87.8,
    kind: "programmable PWM_FREQ",
    note: "StealthChop PWM frequency depends on clock/PWM_FREQ; SpreadCycle tuning is commonly around 16-30 kHz.",
  },
  tmcSpread: {
    minKhz: 16,
    typKhz: 25,
    maxKhz: 30,
    kind: "spreadCycle tuning",
    note: "SpreadCycle chopper tuning target used as a practical comparison range.",
  },
  fixed30: {
    minKhz: 30,
    typKhz: 30,
    maxKhz: 30,
    kind: "fixed-frequency PWM",
    note: "Datasheet lists internal current-control PWM frequency around 30 kHz.",
  },
  drvSmartTune: {
    minKhz: 31.3,
    typKhz: 41.7,
    maxKhz: 142.9,
    kind: "configurable fixed off-time",
    note: "Derived from configurable tOFF values. Actual switching frequency also depends on current ripple and motor L/R.",
  },
  fixedOff30Nominal: {
    typKhz: 30,
    kind: "fixed off-time nominal",
    note: "Fixed-off-time current regulation; no single public fixed fPWM was found, so 30 kHz is used as a nominal comparison value.",
  },
  a4988OffTime: {
    minKhz: 25,
    typKhz: 33.3,
    maxKhz: 50,
    kind: "fixed off-time",
    note: "Approximate range from 20/30/40 us off-time settings. Actual chopper frequency is not strictly fixed.",
  },
  stspin820OffTime: {
    minKhz: 6.8,
    typKhz: 30,
    maxKhz: 76.9,
    kind: "programmable fixed off-time",
    note: "Approximate range from 13-146 us tOFF via ROFF. Actual frequency varies with current regulation state.",
  },
  l6470Pwm: {
    minKhz: 15.6,
    typKhz: 31.3,
    maxKhz: 62.5,
    kind: "programmable PWM",
    note: "Programmable PWM frequency based on oscillator settings.",
  },
  l6208OffTime: {
    minKhz: 16.4,
    typKhz: 40,
    maxKhz: 76.9,
    kind: "constant off-time",
    note: "Approximate range from 13-61 us recirculation time through external RC.",
  },
  externalAdjustable: {
    typKhz: 40,
    kind: "external oscillator/off-time",
    note: "PWM/chopper frequency is set by external components; use the board setting in chopper frequency.",
  },
  tb6600: {
    typKhz: 40,
    kind: "external oscillator",
    note: "Datasheet example gives fCHOP = 40 kHz when Rosc = 51 kohm.",
  },
  amis30543: {
    minKhz: 20.5,
    typKhz: 22.8,
    maxKhz: 50.2,
    kind: "internal oscillator",
    note: "Normal PWM is 20.5-25.1 kHz; double PWM mode reaches about 41.0-50.2 kHz.",
  },
  tmcLowVoltage: {
    minKhz: 15.6,
    typKhz: 35.1,
    maxKhz: 87.8,
    kind: "low-voltage StealthChop",
    note: "Low-voltage Trinamic family representative. PWM frequency is programmable and mode-dependent.",
  },
  externalFetController: {
    typKhz: 30,
    kind: "external MOSFET chopper",
    note: "Controller IC; real loss and switching frequency are set by external FETs, sense resistors, decay setting, and board design.",
  },
  stspin220Pwm: {
    minKhz: 20,
    typKhz: 50,
    maxKhz: 100,
    kind: "low-voltage fixed off-time",
    note: "Low-voltage STSPIN representative. Chopper frequency is a practical comparison value; use board settings when known.",
  },
  powerstepPwm: {
    minKhz: 15.6,
    typKhz: 31.3,
    maxKhz: 125,
    kind: "programmable PWM",
    note: "PowerSTEP/L647x style programmable PWM. Frequency and current regulation depend on register settings and motor parameters.",
  },
  allegroMixedDecay: {
    minKhz: 20,
    typKhz: 30,
    maxKhz: 50,
    kind: "mixed-decay fixed off-time",
    note: "Allegro translator family representative. Actual chopper timing is set by fixed-off-time/current regulation settings.",
  },
  onsemiLegacyPwm: {
    minKhz: 18,
    typKhz: 25,
    maxKhz: 35,
    kind: "PWM current regulation",
    note: "Legacy automotive stepper driver representative; use device-specific PWM settings for detailed comparison.",
  },
};

const DRIVERS = {
  tmc2209: {
    released: "2019",
    name: "TMC2209",
    maker: "ADI Trinamic",
    voltageMin: 4.75,
    voltageMax: 29,
    currentMax: 2.0,
    practicalCurrent: 1.4,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["StealthChop2", "SpreadCycle", "StealthChop2 + SpreadCycle"],
    decays: ["stealth voltage PWM", "spreadCycle adaptive"],
    rdsTotal: 0.34,
    thermalRja: 36,
    quality: 0.88,
    pwm: PWM_PROFILES.tmcStealth,
    source: "ADI product page / datasheet Rev.1.09",
  },
  tmc5262: {
    name: "TMC5262",
    maker: "ADI Trinamic",
    voltageMin: 4.5,
    voltageMax: 65,
    currentMax: 6.0,
    practicalCurrent: 4.25,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["StealthChop+", "SpreadCycle", "StealthChop+ + SpreadCycle"],
    decays: ["stealth voltage PWM", "spreadCycle adaptive"],
    rdsTotal: 0.08,
    thermalRja: 28,
    quality: 0.93,
    released: "2023",
    pwm: PWM_PROFILES.tmcStealth,
    source: "ADI TMC5262 datasheet (65V / 4.25A RMS / 6A peak, FET ~40mΩ, ランプ生成器内蔵+S/D)",
  },
  tmc2241: {
    name: "TMC2241",
    maker: "ADI Trinamic",
    voltageMin: 4.5,
    voltageMax: 65,
    currentMax: 3.0,
    practicalCurrent: 2.1,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["StealthChop2", "SpreadCycle", "StealthChop2 + SpreadCycle"],
    decays: ["stealth voltage PWM", "spreadCycle adaptive"],
    rdsTotal: 0.17,
    thermalRja: 32,
    quality: 0.91,
    released: "2025",
    pwm: PWM_PROFILES.tmcStealth,
    source: "ADI TMC2241 product page (65V / 3.0A max, S/D + SPI/UART, ICS)",
  },
  tmc2211: {
    name: "TMC2211",
    maker: "ADI Trinamic",
    voltageMin: 4.5,
    voltageMax: 65,
    currentMax: 3.0,
    practicalCurrent: 2.0,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["StealthChop2", "SpreadCycle"],
    decays: ["stealth voltage PWM", "spreadCycle adaptive"],
    rdsTotal: 0.17,
    thermalRja: 34,
    quality: 0.90,
    released: "2025",
    pwm: PWM_PROFILES.tmcStealth,
    source: "ADI TMC2211 datasheet (65V / 2A RMS / 3A max, ピン設定S/D, ICS)",
  },
  tmc2226: {
    released: "2020",
    name: "TMC2226",
    maker: "ADI Trinamic",
    voltageMin: 4.75,
    voltageMax: 29,
    currentMax: 2.0,
    practicalCurrent: 1.4,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["StealthChop2", "SpreadCycle", "StealthChop2 + SpreadCycle", "CoolStep"],
    decays: ["stealth voltage PWM", "spreadCycle adaptive"],
    rdsTotal: 0.34,
    thermalRja: 34,
    quality: 0.89,
    pwm: PWM_PROFILES.tmcStealth,
    source: "ADI product page / datasheet Rev.1.10",
  },
  tmc2300: {
    released: "2020",
    name: "TMC2300",
    maker: "ADI Trinamic",
    voltageMin: 2,
    voltageMax: 11,
    currentMax: 1.2,
    practicalCurrent: 0.8,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["Low voltage STEP/DIR", "StealthChop2", "SpreadCycle"],
    decays: ["stealth voltage PWM", "spreadCycle adaptive"],
    rdsTotal: 0.42,
    thermalRja: 38,
    quality: 0.76,
    pwm: PWM_PROFILES.tmcLowVoltage,
    source: "ADI TMC2300 product page / datasheet. Rds/thermal are representative values.",
  },
  tmc5160: {
    released: "2018",
    name: "TMC5160",
    maker: "ADI Trinamic",
    voltageMin: 8,
    voltageMax: 60,
    currentMax: 4.7,
    practicalCurrent: 3.0,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["SpreadCycle", "StealthChop2", "dcStep"],
    decays: ["spreadCycle adaptive", "fast mixed"],
    rdsTotal: 0.12,
    thermalRja: 24,
    quality: 0.95,
    pwm: PWM_PROFILES.tmcStealth,
    source: "ADI product page / datasheet Rev.1.17",
  },
  tmc2160: {
    released: "2018",
    name: "TMC2160",
    maker: "ADI Trinamic",
    voltageMin: 8,
    voltageMax: 60,
    currentMax: 4.0,
    practicalCurrent: 3.0,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["External MOSFET", "SpreadCycle", "StealthChop2", "dcStep"],
    decays: ["spreadCycle adaptive", "fast mixed", "stealth voltage PWM"],
    rdsTotal: 0.10,
    thermalRja: 24,
    quality: 0.9,
    pwm: PWM_PROFILES.externalFetController,
    source: "ADI TMC2160 product page / datasheet. Current and Rds depend on external MOSFETs.",
  },
  tmc2240: {
    released: "2023",
    name: "TMC2240",
    maker: "ADI Trinamic",
    voltageMin: 4.5,
    voltageMax: 36,
    currentMax: 2.1,
    practicalCurrent: 1.6,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["StealthChop2", "SpreadCycle", "StealthChop2 + SpreadCycle", "Direct phase"],
    decays: ["spreadCycle adaptive", "stealth voltage PWM", "fast mixed"],
    rdsTotal: 0.23,
    thermalRja: 28,
    quality: 0.94,
    pwm: PWM_PROFILES.tmcStealth,
    source: "ADI product page / datasheet Rev.2",
  },
  tmc5240: {
    released: "2023",
    name: "TMC5240",
    maker: "ADI Trinamic",
    voltageMin: 4.5,
    voltageMax: 36,
    currentMax: 2.1,
    practicalCurrent: 1.7,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["Motion controller", "StealthChop2", "SpreadCycle", "dcStep", "Encoder feedback"],
    decays: ["spreadCycle adaptive", "stealth voltage PWM", "fast mixed"],
    rdsTotal: 0.23,
    thermalRja: 28,
    quality: 0.96,
    pwm: PWM_PROFILES.tmcStealth,
    source: "ADI TMC5240 product page / datasheet. Rds/thermal are board-level representative values.",
  },
  tmc2210: {
    name: "TMC2210",
    maker: "ADI Trinamic",
    voltageMin: 4.5,
    voltageMax: 36,
    currentMax: 2.1,
    practicalCurrent: 1.5,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["STEP/DIR", "Pin configuration", "StealthChop2", "SpreadCycle"],
    decays: ["spreadCycle adaptive", "stealth voltage PWM", "fast mixed"],
    rdsTotal: 0.23,
    thermalRja: 30,
    quality: 0.9,
    pwm: PWM_PROFILES.tmcStealth,
    source: "ADI TMC2210 product page. Rds/thermal are representative values.",
  },
  tmc2130: {
    released: "2016",
    name: "TMC2130",
    maker: "ADI Trinamic",
    voltageMin: 4.75,
    voltageMax: 46,
    currentMax: 2.0,
    practicalCurrent: 1.2,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["StealthChop", "SpreadCycle", "dcStep", "CoolStep"],
    decays: ["spreadCycle adaptive", "stealth voltage PWM", "fast mixed"],
    rdsTotal: 0.5,
    thermalRja: 32,
    quality: 0.82,
    pwm: PWM_PROFILES.tmcStealth,
    source: "ADI product page / datasheet Rev.1.16",
  },
  tmc2660: {
    released: "2011",
    name: "TMC2660",
    maker: "ADI Trinamic",
    voltageMin: 9,
    voltageMax: 30,
    currentMax: 2.2,
    practicalCurrent: 1.8,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["SpreadCycle", "CoolStep", "MicroPlyer interpolation"],
    decays: ["spreadCycle adaptive", "fast mixed", "slow"],
    rdsTotal: 0.28,
    thermalRja: 28,
    quality: 0.83,
    pwm: PWM_PROFILES.tmcSpread,
    source: "ADI product page / datasheet Rev.1.07",
  },
  drv8825: {
    released: "2010",
    name: "DRV8825",
    maker: "Texas Instruments",
    voltageMin: 8.2,
    voltageMax: 45,
    currentMax: 2.5,
    practicalCurrent: 1.5,
    microsteps: [1, 2, 4, 8, 16, 32],
    modes: ["STEP/DIR indexer"],
    decays: ["mixed", "slow", "fast"],
    rdsTotal: 0.5,
    thermalRja: 32,
    quality: 0.68,
    pwm: PWM_PROFILES.fixed30,
    source: "TI product page / datasheet Rev.F",
  },
  drv8434s: {
    released: "2020",
    name: "DRV8434S",
    maker: "Texas Instruments",
    voltageMin: 4.5,
    voltageMax: 48,
    currentMax: 2.5,
    practicalCurrent: 1.8,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["STEP/DIR + SPI", "Stall detection", "Torque DAC"],
    decays: ["Smart Tune Ripple Control", "Smart Tune Dynamic Decay", "mixed", "slow"],
    rdsTotal: 0.33,
    thermalRja: 32,
    quality: 0.86,
    pwm: PWM_PROFILES.drvSmartTune,
    source: "TI product page / datasheet",
  },
  drv8434a: {
    released: "2020",
    name: "DRV8434A",
    maker: "Texas Instruments",
    voltageMin: 4.5,
    voltageMax: 48,
    currentMax: 2.5,
    practicalCurrent: 1.8,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["STEP/DIR", "Stall detection", "Smart Tune"],
    decays: ["Smart Tune Ripple Control", "Smart Tune Dynamic Decay", "mixed", "slow"],
    rdsTotal: 0.33,
    thermalRja: 32,
    quality: 0.84,
    pwm: PWM_PROFILES.drvSmartTune,
    source: "TI DRV8434A product page / datasheet. Representative values aligned with DRV8434 family.",
  },
  drv8711: {
    released: "2014",
    name: "DRV8711",
    maker: "Texas Instruments",
    voltageMin: 8,
    voltageMax: 52,
    currentMax: 8.0,
    practicalCurrent: 5.0,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["External MOSFET controller", "STEP/DIR", "SPI"],
    decays: ["mixed", "slow", "fast", "auto mixed"],
    rdsTotal: 0.08,
    thermalRja: 24,
    quality: 0.78,
    pwm: PWM_PROFILES.externalFetController,
    source: "TI DRV8711 product page / datasheet. Current, Rds, and heat depend on external MOSFETs.",
  },
  drv8428: {
    released: "2020",
    name: "DRV8428",
    maker: "Texas Instruments",
    voltageMin: 4.2,
    voltageMax: 33,
    currentMax: 1.0,
    practicalCurrent: 0.7,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["STEP/DIR", "Integrated current sense"],
    decays: ["Smart Tune", "mixed"],
    rdsTotal: 1.5,
    thermalRja: 42,
    quality: 0.78,
    pwm: PWM_PROFILES.drvSmartTune,
    source: "TI DRV8428 product page / datasheet",
  },
  drv8436: {
    released: "2020",
    name: "DRV8436",
    maker: "Texas Instruments",
    voltageMin: 4.5,
    voltageMax: 48,
    currentMax: 1.5,
    practicalCurrent: 1.1,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["STEP/DIR", "Integrated current sense", "Smart tune"],
    decays: ["Smart Tune", "mixed", "slow"],
    rdsTotal: 0.9,
    thermalRja: 38,
    quality: 0.82,
    pwm: PWM_PROFILES.drvSmartTune,
    source: "TI integrated-current-sense family table. Rds/thermal are representative values.",
  },
  drv8452: {
    name: "DRV8452",
    maker: "Texas Instruments",
    voltageMin: 4.5,
    voltageMax: 48,
    currentMax: 4.0,
    practicalCurrent: 2.8,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["STEP/DIR", "Integrated current sense", "Smart tune"],
    decays: ["Smart Tune", "mixed", "slow"],
    rdsTotal: 0.33,
    thermalRja: 30,
    quality: 0.9,
    pwm: PWM_PROFILES.drvSmartTune,
    source: "TI integrated-current-sense family table. Rds/thermal are representative values.",
  },
  drv8462: {
    released: "2022",
    name: "DRV8462",
    maker: "Texas Instruments",
    voltageMin: 4.5,
    voltageMax: 60,
    currentMax: 5.0,
    practicalCurrent: 3.5,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["STEP/DIR", "Integrated current sense", "Smart tune"],
    decays: ["Smart Tune", "mixed", "slow"],
    rdsTotal: 0.23,
    thermalRja: 28,
    quality: 0.93,
    pwm: PWM_PROFILES.drvSmartTune,
    source: "TI integrated-current-sense family table. Rds/thermal are representative values.",
  },
  drv8886: {
    released: "2017",
    name: "DRV8886",
    maker: "Texas Instruments",
    voltageMin: 8,
    voltageMax: 37,
    currentMax: 2.0,
    practicalCurrent: 1.4,
    microsteps: [1, 2, 4, 8, 16],
    modes: ["STEP/DIR indexer", "Integrated current sense"],
    decays: ["mixed", "slow", "slow-mixed"],
    rdsTotal: 0.55,
    thermalRja: 34,
    quality: 0.69,
    pwm: PWM_PROFILES.fixedOff30Nominal,
    source: "TI product page / datasheet Rev.C",
  },
  drv8889q1: {
    released: "2020",
    name: "DRV8889-Q1",
    maker: "Texas Instruments",
    voltageMin: 4.5,
    voltageMax: 45,
    currentMax: 1.5,
    practicalCurrent: 1.2,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["STEP/DIR + SPI", "Stall detection", "Torque DAC"],
    decays: ["Smart Tune Ripple Control", "Smart Tune Dynamic Decay", "mixed", "slow"],
    rdsTotal: 0.9,
    thermalRja: 34,
    quality: 0.84,
    pwm: PWM_PROFILES.drvSmartTune,
    source: "TI product page / datasheet Rev.E",
  },
  a4988: {
    released: "2009",
    name: "A4988",
    maker: "Allegro",
    voltageMin: 8,
    voltageMax: 35,
    currentMax: 2.0,
    practicalCurrent: 1.2,
    microsteps: [1, 2, 4, 8, 16],
    modes: ["Translator"],
    decays: ["automatic mixed/slow", "mixed", "slow"],
    rdsTotal: 0.64,
    thermalRja: 32,
    quality: 0.52,
    pwm: PWM_PROFILES.a4988OffTime,
    source: "Allegro product page / datasheet Rev.8",
  },
  a5984: {
    released: "2015",
    name: "A5984",
    maker: "Allegro",
    voltageMin: 8,
    voltageMax: 40,
    currentMax: 2.0,
    practicalCurrent: 1.4,
    microsteps: [1, 2, 4, 8, 16, 32],
    modes: ["Translator", "Mixed decay"],
    decays: ["mixed", "slow", "fast"],
    rdsTotal: 0.45,
    thermalRja: 32,
    quality: 0.62,
    pwm: PWM_PROFILES.allegroMixedDecay,
    source: "Allegro A5984 product page / datasheet. Representative thermal/current values.",
  },
  stspin820: {
    released: "2018",
    name: "STSPIN820",
    maker: "STMicroelectronics",
    voltageMin: 7,
    voltageMax: 45,
    currentMax: 1.5,
    practicalCurrent: 1.0,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["STEP/DIR indexer", "Fixed off-time PWM"],
    decays: ["mixed", "slow", "fast"],
    rdsTotal: 1.0,
    thermalRja: 42,
    quality: 0.65,
    pwm: PWM_PROFILES.stspin820OffTime,
    source: "ST product page / datasheet",
  },
  stspin220: {
    released: "2017",
    name: "STSPIN220",
    maker: "STMicroelectronics",
    voltageMin: 1.8,
    voltageMax: 10,
    currentMax: 1.3,
    practicalCurrent: 0.9,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
    modes: ["Low-voltage STEP/DIR", "Fixed off-time PWM"],
    decays: ["mixed", "slow", "fast"],
    rdsTotal: 0.45,
    thermalRja: 45,
    quality: 0.66,
    pwm: PWM_PROFILES.stspin220Pwm,
    source: "ST STSPIN220 product page / datasheet. Representative chopper/current values.",
  },
  l6470: {
    released: "2010",
    name: "L6470",
    maker: "STMicroelectronics",
    voltageMin: 8,
    voltageMax: 45,
    currentMax: 3.0,
    practicalCurrent: 2.4,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128],
    modes: ["Voltage mode motion engine", "Current-mode approximation"],
    decays: ["slew-limited", "auto"],
    rdsTotal: 0.32,
    thermalRja: 22,
    quality: 0.78,
    pwm: PWM_PROFILES.l6470Pwm,
    source: "ST product page / datasheet Rev.7",
  },
  powerstep01: {
    released: "2015",
    name: "PowerSTEP01",
    maker: "STMicroelectronics",
    voltageMin: 7.5,
    voltageMax: 85,
    currentMax: 10.0,
    practicalCurrent: 5.0,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128],
    modes: ["Motion engine", "Voltage mode", "Current mode"],
    decays: ["slew-limited", "auto", "current-mode approximation"],
    rdsTotal: 0.03,
    thermalRja: 18,
    quality: 0.82,
    pwm: PWM_PROFILES.powerstepPwm,
    source: "ST PowerSTEP01 product page / datasheet. Board cooling dominates practical current.",
  },
  l6208: {
    released: "2003",
    name: "L6208",
    maker: "STMicroelectronics",
    voltageMin: 8,
    voltageMax: 52,
    currentMax: 2.8,
    practicalCurrent: 1.8,
    microsteps: [1, 2],
    modes: ["Full/Half-step sequencer", "Constant off-time PWM"],
    decays: ["fast", "slow"],
    rdsTotal: 0.6,
    thermalRja: 24,
    quality: 0.56,
    pwm: PWM_PROFILES.l6208OffTime,
    source: "ST product page / datasheet",
  },
  mp6500: {
    name: "MP6500",
    maker: "Monolithic Power Systems",
    voltageMin: 4.5,
    voltageMax: 35,
    currentMax: 2.5,
    practicalCurrent: 1.5,
    microsteps: [1, 2, 4, 8],
    modes: ["Translator", "Internal current sense"],
    decays: ["automatic mixed/slow", "auto"],
    rdsTotal: 0.32,
    thermalRja: 38,
    quality: 0.62,
    pwm: PWM_PROFILES.fixedOff30Nominal,
    source: "MPS product page / datasheet",
  },
  lv8729: {
    name: "LV8729",
    maker: "onsemi",
    voltageMin: 6,
    voltageMax: 45,
    currentMax: 1.8,
    practicalCurrent: 1.2,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128],
    modes: ["CLK input", "Microstep translator"],
    decays: ["mixed", "slow", "fast"],
    rdsTotal: 0.55,
    thermalRja: 36,
    quality: 0.6,
    pwm: PWM_PROFILES.onsemiLegacyPwm,
    source: "onsemi LV8729 product page / datasheet. Representative practical values.",
  },
  tb67s109a: {
    released: "2014",
    name: "TB67S109A",
    maker: "Toshiba",
    voltageMin: 10,
    voltageMax: 47,
    currentMax: 4.0,
    practicalCurrent: 2.8,
    microsteps: [1, 2, 4, 8, 16, 32],
    modes: ["Clock input", "PWM constant current"],
    decays: ["advanced mixed", "mixed", "slow", "fast"],
    rdsTotal: 0.49,
    thermalRja: 30,
    quality: 0.73,
    pwm: PWM_PROFILES.externalAdjustable,
    source: "Toshiba product page / datasheet",
  },
  tb67s249: {
    released: "2018",
    name: "TB67S249FTG",
    maker: "Toshiba",
    voltageMin: 10,
    voltageMax: 47,
    currentMax: 4.5,
    practicalCurrent: 3.0,
    microsteps: [1, 2, 4, 8, 16, 32],
    modes: ["Active Gain Control", "Clock input", "RS-less control"],
    decays: ["Advanced Dynamic Mixed Decay", "mixed", "slow", "fast"],
    rdsTotal: 0.49,
    thermalRja: 28,
    quality: 0.76,
    pwm: PWM_PROFILES.externalAdjustable,
    source: "Toshiba product page / datasheet",
  },
  tb67s128: {
    released: "2017",
    name: "TB67S128FTG",
    maker: "Toshiba",
    voltageMin: 6.5,
    voltageMax: 44,
    currentMax: 5.0,
    practicalCurrent: 2.1,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128],
    modes: ["Active Gain Control", "Clock input", "Serial (SPI)", "RS-less control"],
    decays: ["Advanced Dynamic Mixed Decay", "mixed", "slow", "fast"],
    rdsTotal: 0.49,
    thermalRja: 28,
    quality: 0.87,
    pwm: PWM_PROFILES.toshibaAgc || PWM_PROFILES.offTime || Object.values(PWM_PROFILES)[0],
    source: "Toshiba製品ページ/Pololu#2998 (50V abs / 動作6.5-44V / 5Aピーク / 実用連続〜2.1A / 1/128 / AGC・ADMD・ACDSセンス抵抗レス)",
  },
  tb6600hg: {
    name: "TB6600HG",
    maker: "Toshiba",
    voltageMin: 8,
    voltageMax: 42,
    currentMax: 4.5,
    practicalCurrent: 3.0,
    microsteps: [1, 2, 4, 8, 16],
    modes: ["Parallel input", "PWM constant current"],
    decays: ["mixed", "slow", "fast"],
    rdsTotal: 0.8,
    thermalRja: 18,
    quality: 0.58,
    pwm: PWM_PROFILES.tb6600,
    source: "Toshiba datasheet",
  },
  amis30543: {
    released: "2013",
    name: "AMIS-30543",
    maker: "onsemi",
    voltageMin: 6,
    voltageMax: 30,
    currentMax: 3.0,
    practicalCurrent: 2.0,
    microsteps: [1, 2, 4, 8, 16, 32, 64, 128],
    modes: ["SPI current translator", "Load angle output"],
    decays: ["automatic fast/slow", "low EMC PWM"],
    rdsTotal: 0.8,
    thermalRja: 30,
    quality: 0.7,
    pwm: PWM_PROFILES.amis30543,
    source: "onsemi datasheet Rev.3",
  },
};

const OZ_IN_TO_NM = 0.00706155;

function ozIn(value) {
  return Number((value * OZ_IN_TO_NM).toFixed(3));
}

const MOTOR_FIELD_LABELS = {
  stepAngleDeg: "step",
  ratedCurrent: "I",
  resistance: "R",
  inductanceMh: "L",
  holdingTorque: "T hold",
  rotorInertiaE4: "Jr",
  detentTorque: "detent",
  damping: "粘性B",
};

const MOTOR_REFERENCE_VISIBLE_FIELDS = new Set([
  "stepAngleDeg",
  "ratedCurrent",
  "resistance",
  "inductanceMh",
  "holdingTorque",
  "rotorInertiaE4",
  "detentTorque",
]);

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "\"":
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return char;
    }
  });
}

function makeMotorPreset({
  name,
  stepAngleDeg,
  ratedCurrent,
  resistance,
  inductanceMh,
  holdingTorque,
  rotorInertiaE4,
  estimated = false,
  note = "",
  detentTorque,
  damping,
  source = "",
}) {
  return {
    name,
    phaseKind: "2",
    stepAngleDeg,
    ratedCurrent,
    resistance,
    inductanceMh,
    holdingTorque,
    rotorInertiaE4,
    detentTorque: detentTorque ?? holdingTorque * 0.025,
    damping: damping ?? (holdingTorque > 1.5 ? 0.00018 : holdingTorque > 0.5 ? 0.00009 : holdingTorque > 0.2 ? 0.00007 : 0.000045),
    estimated,
    note,
    source,
  };
}

function gcm2ToE4(value) {
  return Number((value * 0.001).toFixed(4));
}

const MOTOR_PRESETS = {
  nidec_kv4234_n2b801: makeMotorPreset({
    name: "Nidec KV4234-N2B801",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.2,
    resistance: 2.3,
    inductanceMh: 3.6,
    holdingTorque: 0.26,
    rotorInertiaE4: gcm2ToE4(42),
    detentTorque: 0.010,
    source: "Nidec KV42 catalog table",
  }),
  nidec_kv4239_t2b801: makeMotorPreset({
    name: "Nidec KV4239-T2B801",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.4,
    resistance: 2.1,
    inductanceMh: 4.5,
    holdingTorque: 0.30,
    rotorInertiaE4: gcm2ToE4(59),
    detentTorque: 0.012,
    source: "Nidec KV42 catalog table",
  }),
  nidec_kv4242_n2b801: makeMotorPreset({
    name: "Nidec KV4242-N2B801",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.2,
    resistance: 3.1,
    inductanceMh: 5.0,
    holdingTorque: 0.42,
    rotorInertiaE4: gcm2ToE4(69),
    detentTorque: 0.014,
    source: "Nidec KV42 catalog table",
  }),
  nidec_kv4248_n2b801: makeMotorPreset({
    name: "Nidec KV4248-N2B801",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.3,
    resistance: 3.0,
    inductanceMh: 6.1,
    holdingTorque: 0.53,
    rotorInertiaE4: gcm2ToE4(79),
    detentTorque: 0.016,
    source: "Nidec KV42 catalog table",
  }),
  sol_17hs19_2004s1: makeMotorPreset({
    name: "StepperOnline 17HS19-2004S1",
    stepAngleDeg: 1.8,
    ratedCurrent: 2.0,
    resistance: 1.4,
    inductanceMh: 3.0,
    holdingTorque: 0.59,
    rotorInertiaE4: gcm2ToE4(82),
    detentTorque: 0.022,
    estimated: true,
    note: "3Dプリンタ定番（Voron Z等）。detentと粘性は推定。",
    source: "StepperOnline 17HS19-2004S1 datasheet (1.8°/2.0A/1.4Ω/3.0mH/0.59N·m/82g·cm²)",
  }),
  om_pkp244d15: makeMotorPreset({
    name: "Oriental PKP244D15",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.5,
    resistance: 2.1,
    inductanceMh: 4.4,
    holdingTorque: 0.48,
    rotorInertiaE4: gcm2ToE4(54),
    detentTorque: 0.018,
    estimated: true,
    note: "PKPシリーズ NEMA17 42mm角。detentと粘性は推定。",
    source: "Oriental Motor PKPシリーズカタログ (1.8°/1.5A/2.1Ω/4.4mH/0.48N·m/54g·cm²)",
  }),
  om_pkp268d14: makeMotorPreset({
    name: "Oriental PKP268D14",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.4,
    resistance: 4.9,
    inductanceMh: 17.6,
    holdingTorque: 2.3,
    rotorInertiaE4: gcm2ToE4(490),
    detentTorque: 0.08,
    estimated: true,
    note: "PKPシリーズ NEMA24 60mm角・76mm長。高インダクタンスのため高速はVM高めが前提。detentと粘性は推定。",
    source: "Oriental Motor PKPシリーズカタログ (1.8°/1.4A/4.9Ω/17.6mH/2.3N·m/490g·cm²)",
  }),
  nema14_typ: makeMotorPreset({
    name: "NEMA14 representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.0,
    resistance: 3.5,
    inductanceMh: 4.5,
    holdingTorque: 0.18,
    rotorInertiaE4: 0.020,
    estimated: true,
    note: "特定型番ではなく、35 mm級2相bipolarの代表値。",
  }),
  nema17_compact: makeMotorPreset({
    name: "NEMA17 compact representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.2,
    resistance: 2.8,
    inductanceMh: 3.5,
    holdingTorque: 0.28,
    rotorInertiaE4: 0.045,
    estimated: true,
    note: "特定型番ではなく、42 mm薄型〜標準長の代表値。",
  }),
  nema17_mid: makeMotorPreset({
    name: "NEMA17 mid representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.5,
    resistance: 2.1,
    inductanceMh: 3.2,
    holdingTorque: 0.45,
    rotorInertiaE4: 0.070,
    estimated: true,
    note: "特定型番ではなく、一般的な42 mm 1.5 A級の代表値。",
  }),
  nema17_high_torque: makeMotorPreset({
    name: "NEMA17 high-torque representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.7,
    resistance: 1.6,
    inductanceMh: 3.0,
    holdingTorque: 0.65,
    rotorInertiaE4: 0.095,
    estimated: true,
    note: "特定型番ではなく、長めの42 mm高トルク級の代表値。",
  }),
  nema23_typ: makeMotorPreset({
    name: "NEMA23 representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 2.8,
    resistance: 1.1,
    inductanceMh: 3.2,
    holdingTorque: 1.2,
    rotorInertiaE4: 0.35,
    estimated: true,
    note: "特定型番ではなく、56 mm 2〜3 A級の代表値。",
  }),
  nema34_typ: makeMotorPreset({
    name: "NEMA34 representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 5.0,
    resistance: 0.65,
    inductanceMh: 4.5,
    holdingTorque: 4.0,
    rotorInertiaE4: 2.5,
    estimated: true,
    note: "特定型番ではなく、86 mm級のざっくり代表値。IC直駆動より外付けパワー段/専用ドライバ向け。",
  }),
  nema08_typ: makeMotorPreset({
    name: "NEMA8 representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 0.6,
    resistance: 6.0,
    inductanceMh: 2.8,
    holdingTorque: 0.035,
    rotorInertiaE4: 0.003,
    estimated: true,
    note: "20 mm級の小型2相bipolar代表値。小型XYや軽負荷向けの初期検討用。",
  }),
  nema11_typ: makeMotorPreset({
    name: "NEMA11 representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 0.9,
    resistance: 4.5,
    inductanceMh: 3.2,
    holdingTorque: 0.10,
    rotorInertiaE4: 0.012,
    estimated: true,
    note: "28 mm級2相bipolarの代表値。小型ステージや軽量搬送の概算用。",
  }),
  nema17_pancake: makeMotorPreset({
    name: "NEMA17 pancake representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.0,
    resistance: 3.8,
    inductanceMh: 2.8,
    holdingTorque: 0.18,
    rotorInertiaE4: 0.030,
    estimated: true,
    note: "42 mm薄型の代表値。低慣性だが保持トルクは控えめ。",
  }),
  nema17_09deg: makeMotorPreset({
    name: "NEMA17 0.9deg representative",
    stepAngleDeg: 0.9,
    ratedCurrent: 1.5,
    resistance: 2.0,
    inductanceMh: 4.2,
    holdingTorque: 0.42,
    rotorInertiaE4: 0.075,
    estimated: true,
    note: "0.9度/400 step per rev級の代表値。細かい基本角の影響を見るための概算値。",
  }),
  nema17_low_inductance: makeMotorPreset({
    name: "NEMA17 low-inductance representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 2.0,
    resistance: 1.1,
    inductanceMh: 1.6,
    holdingTorque: 0.50,
    rotorInertiaE4: 0.075,
    estimated: true,
    note: "高速域の電流追従を見やすい低L・高電流寄りの42 mm代表値。",
  }),
  nema17_geared_equiv: makeMotorPreset({
    name: "NEMA17 geared motor-side representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 1.7,
    resistance: 1.7,
    inductanceMh: 3.4,
    holdingTorque: 0.55,
    rotorInertiaE4: 0.085,
    estimated: true,
    note: "ギヤ付きNEMA17のモータ単体側を想定した代表値。ギヤ比は負荷側で別途入力。",
  }),
  nema23_low_inductance: makeMotorPreset({
    name: "NEMA23 low-inductance representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 3.0,
    resistance: 0.75,
    inductanceMh: 1.8,
    holdingTorque: 1.0,
    rotorInertiaE4: 0.30,
    estimated: true,
    note: "56 mm級の低インダクタンス寄り代表値。48 V以上の高速域比較に使いやすい。",
  }),
  nema23_high_torque: makeMotorPreset({
    name: "NEMA23 high-torque representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 3.5,
    resistance: 0.9,
    inductanceMh: 4.0,
    holdingTorque: 2.0,
    rotorInertiaE4: 0.62,
    estimated: true,
    note: "長めの56 mm高トルク級代表値。ドライバの電流・熱余裕も合わせて確認してください。",
  }),
  nema24_typ: makeMotorPreset({
    name: "NEMA24 representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 4.0,
    resistance: 0.75,
    inductanceMh: 3.5,
    holdingTorque: 3.0,
    rotorInertiaE4: 1.0,
    estimated: true,
    note: "60 mm級の代表値。中型搬送や昇降の一次検討用。",
  }),
  nema34_high_torque: makeMotorPreset({
    name: "NEMA34 high-torque representative",
    stepAngleDeg: 1.8,
    ratedCurrent: 6.0,
    resistance: 0.5,
    inductanceMh: 6.0,
    holdingTorque: 8.0,
    rotorInertiaE4: 5.5,
    estimated: true,
    note: "86 mm長尺高トルク級の代表値。IC直駆動ではなく外付けパワー段や専用ドライバ向け。",
  }),
};

const MOTOR_PRESET_OPTIONS = [
  ...Object.entries(MOTOR_PRESETS).map(([key, preset]) => [key, preset.name]),
  ["custom", "Custom"],
];

const MOTOR_ESTIMATE_DETAILS = {
  nidec_kv4234_n2b801: {
    status: "公開カタログ値",
    fields: {
      detentTorque: "代表値。公開表の主値ではなく、保持トルク比から見た目安",
      damping: "時間応答用の内部仮定",
    },
    basis: "Nidec KV42カタログ表のstep/I/R/L/T/Jrを使用。detentと粘性はシミュレーション用の代表値です。",
  },
  nidec_kv4239_t2b801: "nidec_kv4234_n2b801",
  nidec_kv4242_n2b801: "nidec_kv4234_n2b801",
  nidec_kv4248_n2b801: "nidec_kv4234_n2b801",
  nema14_typ: {
    status: "NEMA代表値",
    fields: {
      stepAngleDeg: "NEMA14級の代表値",
      ratedCurrent: "NEMA14級の代表値",
      resistance: "NEMA14級の代表値",
      inductanceMh: "NEMA14級の代表値",
      holdingTorque: "NEMA14級の代表値",
      rotorInertiaE4: "NEMA14級の代表値",
      detentTorque: "保持トルクの約2.5%として置いた内部モデル値",
      damping: "時間応答用の内部仮定",
    },
    basis: "実型番ではなく、初期検討用の寸法クラス代表値です。部品選定では実データシート値へ置き換えてください。",
  },
  nema08_typ: "nema14_typ",
  nema11_typ: "nema14_typ",
  nema17_compact: "nema14_typ",
  nema17_mid: "nema14_typ",
  nema17_high_torque: "nema14_typ",
  nema17_pancake: "nema14_typ",
  nema17_09deg: "nema14_typ",
  nema17_low_inductance: "nema14_typ",
  nema17_geared_equiv: "nema14_typ",
  nema23_typ: "nema14_typ",
  nema23_low_inductance: "nema14_typ",
  nema23_high_torque: "nema14_typ",
  nema24_typ: "nema14_typ",
  nema34_typ: "nema14_typ",
  nema34_high_torque: "nema14_typ",
};

function resolveMotorEstimateInfo(key, seen = new Set()) {
  const entry = MOTOR_ESTIMATE_DETAILS[key];
  if (typeof entry !== "string") return entry || { status: "公開値/代表値", fields: {}, basis: "" };
  if (seen.has(key)) return { status: "公開値/代表値", fields: {}, basis: "" };
  seen.add(key);
  return resolveMotorEstimateInfo(entry, seen);
}

Object.entries(MOTOR_PRESETS).forEach(([key, motor]) => {
  const info = resolveMotorEstimateInfo(key);
  motor.dataStatus = info.status;
  motor.estimateDetails = info.fields || {};
  motor.estimateBasis = info.basis || motor.note || "";
  motor.estimated = motor.estimated || Object.keys(motor.estimateDetails).length > 0;
});

const SOLVER_PROFILES = {
  balanced: {
    label: "標準",
    maxDt: 16e-6,
    minDt: 1.5e-6,
    pulseDiv: 16,
    electricalTauDiv: 18,
    mechanicalPeriodDiv: 50,
    maxLoops: 350000,
    sampleTarget: 1000,
  },
  fine: {
    label: "高精度",
    maxDt: 8e-6,
    minDt: 0.8e-6,
    pulseDiv: 28,
    electricalTauDiv: 26,
    mechanicalPeriodDiv: 80,
    maxLoops: 700000,
    sampleTarget: 1800,
  },
  ultra: {
    label: "検証用",
    maxDt: 4e-6,
    minDt: 0.4e-6,
    pulseDiv: 44,
    electricalTauDiv: 36,
    mechanicalPeriodDiv: 120,
    maxLoops: 1200000,
    sampleTarget: 3200,
  },
  compare: {
    label: "比較用",
    maxDt: 120e-6,
    minDt: 6e-6,
    pulseDiv: 4,
    electricalTauDiv: 6,
    mechanicalPeriodDiv: 14,
    maxLoops: 45000,
    sampleTarget: 140,
  },
};

const DEFAULTS = {
  motorPreset: "nidec_kv4242_n2b801",
  driver: "tmc2209",
  driverMode: "SpreadCycle",
  decayMode: "spreadCycle adaptive",
  phaseKind: "2",
  stepAngleDeg: 1.8,
  microsteps: 16,
  supplyVoltage: 24,
  currentLimit: 1.2,
  chopperAuto: true,
  chopperKhz: 32,
  pps: 3200,
  targetRpm: 60,
  speedBasis: "motor",
  accelPps2: 16000,
  durationMs: 900,
  solverProfile: "fine",
  chartSampleTarget: 1800,
  gearRatio: 1,
  gearEfficiency: 0.9,
  loadInertiaE6: 0.0,
  loadTorque: 0.06,
  viscousFriction: 0.00004,
  ratedCurrent: 1.2,
  resistance: 3.1,
  inductanceMh: 5.0,
  holdingTorque: 0.42,
  rotorInertiaE4: 0.069,
  detentTorque: 0.014,
  damping: 0.00007,
  ambientTemp: 35,
};


const LOAD_WORKSHEET_DEFAULTS = {
  mechanism: "belt_pulley",
  mode: "time",
  massKg: 5,
  externalForceN: 0,
  slopeDeg: 0,
  frictionCoef: 0.01,
  pulleyDiameterMm: 20,
  screwLeadMm: 10,
  efficiency: 0.85,
  preloadForceN: 0,
  preloadFrictionCoef: 0.3,
  gearRatioI: 1,
  gearEff: 1,
  speedMmS: 50,
  accelTimeMs: 100,
  extraInertiaE6: 10,
  availableTorqueNm: 0,
  safetyFactorTarget: 2,
};

const LOAD_WORKSHEET_PRESETS = {
  representative_example: {
    label: "代表例: 水平ベルト搬送",
    values: {
      mechanism: "belt_pulley",
      mode: "time",
      massKg: 5,
      externalForceN: 0,
      slopeDeg: 0,
      frictionCoef: 0.01,
      pulleyDiameterMm: 20,
      screwLeadMm: 10,
      efficiency: 0.85,
      preloadForceN: 0,
      preloadFrictionCoef: 0.3,
      speedMmS: 50,
      accelTimeMs: 100,
      extraInertiaE6: 10,
      availableTorqueNm: 0.5,
      safetyFactorTarget: 2,
    },
  },
  light_belt_transfer: {
    label: "軽量ベルト: 高速搬送",
    values: {
      mechanism: "timing_belt",
      mode: "time",
      massKg: 1.2,
      externalForceN: 0,
      slopeDeg: 0,
      frictionCoef: 0.01,
      pulleyDiameterMm: 16,
      screwLeadMm: 10,
      efficiency: 0.88,
      preloadForceN: 0,
      preloadFrictionCoef: 0.3,
      speedMmS: 120,
      accelTimeMs: 80,
      extraInertiaE6: 3,
      availableTorqueNm: 0.35,
      safetyFactorTarget: 2,
    },
  },
  heavy_inertia_transfer: {
    label: "高慣性: 重め水平搬送",
    values: {
      mechanism: "belt_pulley",
      mode: "time",
      massKg: 8,
      externalForceN: 0,
      slopeDeg: 0,
      frictionCoef: 0.01,
      pulleyDiameterMm: 30,
      screwLeadMm: 10,
      efficiency: 0.85,
      preloadForceN: 0,
      preloadFrictionCoef: 0.3,
      speedMmS: 60,
      accelTimeMs: 200,
      extraInertiaE6: 40,
      availableTorqueNm: 0.8,
      safetyFactorTarget: 2,
    },
  },
  vertical_ball_screw: {
    label: "垂直ねじ: 昇降負荷",
    values: {
      mechanism: "ball_screw",
      mode: "time",
      massKg: 2.5,
      externalForceN: 0,
      slopeDeg: 90,
      frictionCoef: 0.02,
      pulleyDiameterMm: 20,
      screwLeadMm: 8,
      efficiency: 0.9,
      preloadForceN: 5,
      preloadFrictionCoef: 0.3,
      speedMmS: 25,
      accelTimeMs: 150,
      extraInertiaE6: 5,
      availableTorqueNm: 0.5,
      safetyFactorTarget: 2,
    },
  },
};

const CONTROL_SECTIONS = [
  {
    title: "モータ",
    fields: [
      {
        id: "motorPreset",
        label: "プリセット",
        type: "select",
        wide: true,
        options: MOTOR_PRESET_OPTIONS,
      },
      {
        id: "phaseKind",
        label: "相数",
        type: "select",
        options: [
          ["2", "2相 bipolar"],
          ["5", "5相 placeholder"],
        ],
      },
      {
        id: "stepAngleDeg",
        label: "基本ステップ角",
        unit: "deg",
        type: "number",
        min: 0.36,
        max: 7.5,
        step: 0.1,
      },
      {
        id: "ratedCurrent",
        label: "定格電流",
        unit: "A/相",
        type: "number",
        min: 0.1,
        max: 8,
        step: 0.05,
      },
      {
        id: "resistance",
        advanced: true,
        label: "巻線抵抗",
        unit: "Ω",
        type: "number",
        min: 0.05,
        max: 40,
        step: 0.05,
      },
      {
        id: "inductanceMh",
        advanced: true,
        label: "巻線インダクタンス",
        unit: "mH",
        type: "number",
        min: 0.05,
        max: 80,
        step: 0.1,
      },
      {
        id: "holdingTorque",
        label: "保持トルク",
        unit: "N·m",
        type: "number",
        min: 0.01,
        max: 20,
        step: 0.01,
      },
      {
        id: "rotorInertiaE4",
        advanced: true,
        label: "ロータ慣性",
        unit: "×10⁻⁴ kg·m²",
        type: "number",
        min: 0.001,
        max: 20,
        step: 0.001,
      },
      {
        id: "detentTorque",
        advanced: true,
        label: "ディテントトルク",
        unit: "N·m",
        type: "number",
        min: 0,
        max: 1,
        step: 0.001,
      },
      {
        id: "damping",
        advanced: true,
        label: "モータ粘性",
        unit: "N·m·s/rad",
        type: "number",
        min: 0,
        max: 0.02,
        step: 0.00001,
      },
    ],
  },
  {
    title: "ドライバIC",
    fields: [
      {
        id: "driver",
        label: "IC",
        type: "select",
        wide: true,
        options: Object.keys(DRIVERS).map((key) => [key, DRIVERS[key].name]),
      },
      {
        id: "driverMode",
        label: "動作モード",
        type: "select",
        wide: true,
        options: [],
      },
      {
        id: "decayMode",
        label: "Decay / chopper",
        type: "select",
        wide: true,
        options: [],
      },
      {
        id: "microsteps",
        label: "マイクロステップ",
        type: "select",
        options: [],
      },
      {
        id: "supplyVoltage",
        label: "VM",
        unit: "V",
        type: "number",
        min: 4,
        max: 80,
        step: 0.5,
      },
      {
        id: "currentLimit",
        label: "電流制限（ピーク）",
        unit: "A/相",
        help: "currentLimitDef",
        type: "number",
        min: 0.05,
        max: 8,
        step: 0.05,
      },
      {
        id: "chopperAuto",
        label: "チョッパ周波数をIC推奨値へ自動",
        type: "checkbox",
        wide: true,
      },
      {
        id: "chopperKhz",
        label: "チョッパ周波数",
        unit: "kHz",
        type: "number",
        min: 8,
        max: 80,
        step: 1,
      },
      {
        id: "ambientTemp",
        label: "周囲温度",
        unit: "°C",
        type: "number",
        min: -10,
        max: 85,
        step: 1,
      },
    ],
  },
  {
    title: "指令",
    fields: [
      {
        id: "targetRpm",
        label: "目標速度（モータ軸）",
        unit: "rpm",
        type: "number",
        min: 0.001,
        max: 20000,
        step: 0.1,
      },
      {
        id: "speedBasis",
        label: "速度の基準軸",
        type: "select",
        help: "speedBasisDef",
        options: [
          ["motor", "モータ軸"],
          ["mech", "機構軸（ギア出力）"],
        ],
      },
      {
        id: "pps",
        label: "STEP入力PPS（自動換算）",
        unit: "pulse/s",
        type: "number",
        min: 0.001,
        max: 180000,
        step: 100,
      },
      {
        id: "accelPps2",
        label: "STEP加速度（自動換算）",
        unit: "pulse/s²",
        type: "number",
        min: 100,
        max: 2000000,
        step: 1000,
      },
      {
        id: "durationMs",
        label: "計算時間",
        unit: "ms",
        type: "number",
        min: 50,
        max: 10000,
        step: 50,
      },
      {
        id: "solverProfile",
        advanced: true,
        label: "計算精度",
        unit: "profile",
        type: "select",
        options: [
          ["balanced", "標準"],
          ["fine", "高精度"],
          ["ultra", "検証用"],
        ],
      },
      {
        id: "chartSampleTarget",
        advanced: true,
        label: "波形サンプル（自動下限あり）",
        unit: "pts",
        type: "number",
        min: 300,
        max: 10000,
        step: 100,
      },
    ],
  },
  {
    title: "機械負荷",
    fields: [
      {
        id: "gearRatio",
        label: "減速比 i（>1で減速）",
        unit: "モータ:機構",
        help: "gearAxisDef",
        type: "number",
        min: 0.05,
        max: 200,
        step: 0.1,
      },
      {
        id: "gearEfficiency",
        label: "効率",
        unit: "0-1",
        type: "number",
        min: 0.1,
        max: 1,
        step: 0.01,
      },
      {
        id: "loadInertiaE6",
        label: "負荷慣性（機構軸）",
        unit: "×10⁻⁶ kg·m²",
        type: "number",
        min: 0,
        max: 20000,
        step: 0.1,
      },
      {
        id: "loadTorque",
        label: "負荷トルク（機構軸）",
        unit: "N·m",
        type: "number",
        min: 0,
        max: 50,
        step: 0.01,
      },
      {
        id: "viscousFriction",
        label: "粘性摩擦（機構軸）",
        unit: "N·m·s/rad",
        type: "number",
        min: 0,
        max: 0.5,
        step: 0.00001,
      },
    ],
  },
];

// 各フィールドのUI宣言(min/max)を物理範囲の単一の真実として集約。
// readConfigはこの範囲へクランプしてからシミュレーションに渡す。
const FIELD_LIMITS = (() => {
  const limits = {};
  CONTROL_SECTIONS.forEach((section) => {
    section.fields.forEach((field) => {
      if (field.type === "number" && (Number.isFinite(field.min) || Number.isFinite(field.max))) {
        limits[field.id] = { min: Number.isFinite(field.min) ? field.min : -Infinity, max: Number.isFinite(field.max) ? field.max : Infinity };
      }
    });
  });
  return limits;
})();

function clampToFieldLimits(values) {
  Object.entries(FIELD_LIMITS).forEach(([id, lim]) => {
    const v = Number(values[id]);
    if (!Number.isFinite(v)) return;
    values[id] = clamp(v, lim.min, lim.max);
  });
  return values;
}

const state = {
  values: { ...DEFAULTS },
  chart: "speed",
  chartZoom: { start: null, end: null, dragging: false, dragStartX: 0, dragCurrentX: 0 },
  lastResult: null,
  debounce: 0,
  lastEditedRate: "rpm",
  torqueCurves: [],
  selectedTorqueCurveId: "",
  curveRateBasis: "auto",
  torquePointMode: "auto",
  manualOperatingPointsText: "",
  manualOperatingPoints: [],
  manualOperatingPointWarnings: [],
  clipTorqueWithCurve: false,
  worksheetReflected: null,
  reflectGearNotice: null,
  showTorqueLimitInTime: true,
  showSteadyWindow: true,
  seriesVisibility: {},
  torqueCurveWarnings: [],
  loadWorksheet: { ...LOAD_WORKSHEET_DEFAULTS },
  referenceSort: { drivers: { key: "maker", dir: 1 }, motors: { key: "holdingTorque", dir: 1 } },
  mechanismZoom: 1,
  mechanismPanX: 0,
  mechanismPanY: 0,
  mechanismHeightManual: null,
  metricHelpOpenKey: "",
};

const elements = {
  controls: document.getElementById("controls"),
  metrics: document.getElementById("metrics"),
  modelSummary: document.getElementById("modelSummary"),
  warnings: document.getElementById("warnings"),
  driverCards: document.getElementById("driverCards"),
  chartCanvas: document.getElementById("chartCanvas"),
  vectorCanvas: document.getElementById("vectorCanvas"),
  sampleRows: document.getElementById("sampleRows"),
  sampleCount: document.getElementById("sampleCount"),
  riskBadge: document.getElementById("riskBadge"),
  timeReadout: document.getElementById("timeReadout"),
  modelStatus: document.getElementById("modelStatus"),
  compareMode: document.getElementById("compareMode"),
  driverReferenceRows: document.getElementById("driverReferenceRows"),
  motorReferenceRows: document.getElementById("motorReferenceRows"),
  chartZoomReadout: document.getElementById("chartZoomReadout"),
  showTorqueLimitInTime: document.getElementById("showTorqueLimitInTime"),
  clipTorqueWithCurve: document.getElementById("clipTorqueWithCurve"),
  showSteadyWindow: document.getElementById("showSteadyWindow"),
  torqueAveragePanel: document.getElementById("torqueAveragePanel") || document.getElementById("steadyStats"),
  torqueCurveBasisReadout: document.getElementById("torqueCurveBasisReadout"),
  zoomInButton: document.getElementById("zoomInButton"),
  zoomOutButton: document.getElementById("zoomOutButton"),
  zoomResetButton: document.getElementById("zoomResetButton"),
  torqueCurveInput: document.getElementById("torqueCurveInput"),
  torqueCurveFile: document.getElementById("torqueCurveFile"),
  torqueCurveSelect: document.getElementById("torqueCurveSelect"),
  torqueCurveBasis: document.getElementById("torqueCurveBasis"),
  torquePointMode: document.getElementById("torquePointMode"),
  torquePointSelectionStatus: document.getElementById("torquePointSelectionStatus"),
  torqueCurveStatus: document.getElementById("torqueCurveStatus"),
  torqueCurveCanvas: document.getElementById("torqueCurveCanvas"),
  torqueCurveLegend: document.getElementById("torqueCurveLegend"),
  manualOperatingPointsInput: document.getElementById("manualOperatingPointsInput"),
  manualOperatingPointStatus: document.getElementById("manualOperatingPointStatus"),
  loadManualOperatingPointsButton: document.getElementById("loadManualOperatingPointsButton"),
  exampleManualOperatingPointsButton: document.getElementById("exampleManualOperatingPointsButton"),
  clearManualOperatingPointsButton: document.getElementById("clearManualOperatingPointsButton"),
  chartLegend: document.getElementById("chartLegend"),
  steadyStats: document.getElementById("steadyStats"),
  torqueSeriesToggles: document.getElementById("torqueSeriesToggles"),
  loadTorqueCurveButton: document.getElementById("loadTorqueCurveButton"),
  clearTorqueCurveButton: document.getElementById("clearTorqueCurveButton"),
  exampleTorqueCurveButton: document.getElementById("exampleTorqueCurveButton"),
  loadWorksheet: document.getElementById("loadWorksheet"),
  loadCalcRows: document.getElementById("loadCalcRows"),
  loadFormulaBox: document.getElementById("loadFormulaBox"),
  loadRepresentativeExampleButton: document.getElementById("loadRepresentativeExampleButton"),
  loadLightBeltExampleButton: document.getElementById("loadLightBeltExampleButton"),
  loadHeavyInertiaExampleButton: document.getElementById("loadHeavyInertiaExampleButton"),
  loadBallScrewExampleButton: document.getElementById("loadBallScrewExampleButton"),
  loadApplyButton: document.getElementById("loadApplyButton"),
  mechanismCanvas: document.getElementById("mechanismCanvas"),
  motionPatternCanvas: document.getElementById("motionPatternCanvas"),
  loadEquationCards: document.getElementById("loadEquationCards"),
  loadVariableLegend: document.getElementById("loadVariableLegend"),
  loadExamplesBox: document.getElementById("loadExamplesBox"),
  mechanismCaption: document.getElementById("mechanismCaption"),
  motionPatternCaption: document.getElementById("motionPatternCaption"),
};

function formatNumber(value, digits = 2) {
  if (!Number.isFinite(value)) return "n/a";
  const abs = Math.abs(value);
  if (abs >= 10000) return value.toExponential(2);
  if (abs >= 100) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(1);
  return value.toFixed(digits);
}

function formatSig(value, digits = 3) {
  if (!Number.isFinite(value)) return "n/a";
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs < 0.001 || abs >= 10000) return value.toExponential(Math.max(0, digits - 1));
  return Number(value.toPrecision(digits)).toString();
}

function formatRounded(value, digits = 2) {
  if (!Number.isFinite(value)) return "n/a";
  const abs = Math.abs(value);
  if (abs >= 100) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(1);
  return value.toFixed(digits);
}

function formatCompact(value, digits = 3) {
  if (!Number.isFinite(value)) return "n/a";
  const abs = Math.abs(value);
  if (abs === 0) return "0";
  if (abs < 0.001 || abs >= 10000) return value.toExponential(2);
  if (abs < 0.01) return value.toFixed(4);
  if (abs < 1) return value.toFixed(digits);
  if (abs < 100) return value.toFixed(2);
  return value.toFixed(0);
}


const TORQUE_POINT_MODES = {
  auto: {
    label: "自動代表点",
    shortLabel: "自動",
    description: "定常評価が成立していれば定常評価点、成立していなければ終端評価点を強調します。",
  },
  commanded_required: {
    label: "指令速度必要点",
    shortLabel: "指令必要",
    description: "入力した指令速度と、その条件で要求されるモータ軸必要トルクの組み合わせです。曲線上限ではありません。",
  },
  steady_required: {
    label: "定常評価点",
    shortLabel: "定常",
    description: "定常評価区間の平均速度と定常|必要トルク|平均です。同期して定常に入った条件では、選定で一番読みやすい点です。",
  },
  final_required: {
    label: "終端評価点",
    shortLabel: "終端",
    description: "計算終了時の速度と必要トルクです。加速未完了や脱調時の参考点として使います。",
  },
  commanded_limit: {
    label: "曲線上限@指令速度",
    shortLabel: "上限@指令",
    description: "指令速度で速度-トルク曲線から読んだ上限トルクです。必要点ではなく、余裕計算の分子側です。",
  },
};

function getTorquePointModeInfo(key) {
  return TORQUE_POINT_MODES[key] || TORQUE_POINT_MODES.auto;
}

// ===== 数式表示の方針 =====
// MathJax(CDN)が使えるときはLaTeXを組版し、不達・失敗時は生のLaTeX文字列を
// 「見せない」: 自動でプレーン数式（θ, √, 分数のスラッシュ表記）へ変換する。
// 式カード（負荷計算）は逆方向で、HTML手組みのプレーン表示が既定、
// MathJaxが使えるときだけLaTeX版へ昇格する。どちらの経路でも生LaTeXは露出しない。
function latexToPlain(tex) {
  let s = String(tex);
  s = s.replace(/\\\[|\\\]|\\\(|\\\)/g, " ");
  // 順序が重要: まず上付き・下付きの中括弧を剥がす（^{rms} → ^rms）。
  // これをfracより先にやらないと、\frac{..}{\theta_{step}} のような
  // 引数内に中括弧が残るケースで [^{}]* が不成立になり、fracが展開されない。
  for (let guard = 0; guard < 8 && /[\^_]\{/.test(s); guard += 1) {
    s = s.replace(/([\^_])\{([^{}]*)\}/g, "$1$2");
  }
  // 記号マクロは mathrm/frac より先に解決する。
  // \mathrm{g{\cdot}cm^2} のように引数内へ {\cdot} が入るケースで、
  // 先に \cdot を解決しないと [^{}]* の引数マッチが永遠に成立しないため。
  const map = [
    [/\\theta/g, "θ"], [/\\omega/g, "ω"], [/\\alpha/g, "α"], [/\\delta/g, "δ"],
    [/\\eta/g, "η"], [/\\mu/g, "μ"], [/\\pi/g, "π"], [/\\phi/g, "φ"],
    [/\\times/g, "×"], [/\\cdot/g, "·"], [/\\circ/g, "°"], [/\\approx/g, "≈"], [/\\le/g, "≤"], [/\\ge/g, "≥"],
    [/\\qquad|\\quad/g, "   "], [/\\,|\\;|\\ /g, " "],
    [/\\sin/g, "sin"], [/\\cos/g, "cos"], [/\\exp/g, "exp"], [/\\max/g, "max"],
  ];
  map.forEach(([re, to]) => { s = s.replace(re, to); });
  // sqrtはfracの引数に入ることがあるため、fracより先に展開して中括弧を消す
  s = s.replace(/\\sqrt\{([^{}]*)\}/g, "√($1)");
  // 入れ子fracを内側から展開
  for (let guard = 0; guard < 8 && /\\frac/.test(s); guard += 1) {
    s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)");
  }
  s = s.replace(/\\left|\\right/g, "");
  // mathrm/textは引数に入れ子中括弧があっても良いよう、マクロ名だけ除去する。
  // 中括弧は最後の溶解ループが外す。
  s = s.replace(/\\mathrm|\\text/g, "");
  // 単純な (x)/(y) で括弧が不要なケースを軽く整理
  s = s.replace(/\(([A-Za-z0-9θωαδημπφ·^_]+)\)\/\(([A-Za-z0-9θωαδημπφ·^_ ]+)\)/g, "$1 / $2");
  s = s.replace(/\\([A-Za-z]+)/g, "$1"); // 取りこぼしマクロは名前だけ残す
  // 残存する中括弧グループを内側から溶解（{·} など）
  for (let guard = 0; guard < 8 && /\{[^{}]*\}/.test(s); guard += 1) {
    s = s.replace(/\{([^{}]*)\}/g, "$1");
  }
  return s.replace(/\s+/g, " ").trim();
}

function applyMathPlainFallback(root = document) {
  root.querySelectorAll(".math-block, .metric-formula-math").forEach((el) => {
    if (el.querySelector("mjx-container") || el.classList.contains("math-plain")) return;
    if (el.dataset.tex === undefined) el.dataset.tex = el.textContent;
    el.textContent = latexToPlain(el.dataset.tex);
    el.classList.add("math-plain");
  });
}

function restorePlainToTex(root = document) {
  root.querySelectorAll(".math-plain").forEach((el) => {
    el.textContent = el.dataset.tex || el.textContent;
    el.classList.remove("math-plain");
  });
}

// 式カードのLaTeX昇格（HTML手組みが既定、MathJax可用時のみ置換）
function upgradeMathIn(container) {
  if (!container || !window.MathJax?.typesetPromise) return;
  const nodes = [...container.querySelectorAll('.math-upgrade[data-tex]:not([data-mj="1"])')];
  if (!nodes.length) return;
  nodes.forEach((n) => {
    n.dataset.plain = n.innerHTML;
    n.textContent = "\\(" + n.dataset.tex + "\\)";
    n.dataset.mj = "1";
  });
  window.MathJax.typesetPromise(nodes).catch(() => {
    nodes.forEach((n) => {
      n.innerHTML = n.dataset.plain;
      n.dataset.mj = "0";
    });
  });
}

function requestMathTypeset(root = document.body) {
  try {
    if (window.MathJax?.typesetPromise) {
      window.MathJax.typesetPromise([root]).catch(() => applyMathPlainFallback(root));
    } else {
      // 不達: 生LaTeXを見せず、プレーン数式に変換して表示する。
      applyMathPlainFallback(root);
    }
  } catch (_) {
    applyMathPlainFallback(root);
  }
}

// CDN不達のフォールバック: 一定時間でMathJaxが来なければ全math-blockをプレーン化。
// 遅れて到着した場合は __onMathJaxReady が復元して組版する。
const MATH_FALLBACK_MS = 3500;
window.setTimeout(() => {
  if (!window.MathJax?.typesetPromise) applyMathPlainFallback(document);
}, MATH_FALLBACK_MS);

window.__onMathJaxReady = () => {
  try {
    restorePlainToTex(document);
    window.MathJax.typesetPromise().catch(() => applyMathPlainFallback(document));
    upgradeMathIn(document);
  } catch (_) {
    applyMathPlainFallback(document);
  }
};

const METRIC_HELP = {
  currentLimitDef: {
    title: "電流制限の定義（ピーク値）",
    body: "このツールの電流制限は、正弦波電流指令の振幅、つまり各相のピーク電流です。発熱に効く相電流RMSは正弦波駆動でピーク÷√2になります。紛らわしい理由: (1) ドライバICによって設定値の定義が違います。例えばDRV系のフルスケール電流やVref換算はピーク定義、TMC系のIRUN/電流スケールはRMS定義が基本です。同じ「1.5A」でも√2倍（約41%）違う電流が流れます。(2) モータカタログの定格電流は2相同時通電・温度上昇基準の値で、保持トルクもその条件の測定です。正弦波マイクロステップでピーク=定格に設定すると、出せる最大トルクは保持トルクの約70.7%になります。(3) フルステップ2相励磁では各相が常時±設定値で流れるため、RMS=設定値となり、同じ設定なら銅損は正弦波駆動の2倍です。使っているICのデータシートで、設定レジスタ/Vrefがピークかどうかを必ず確認してください。RMS定義のICなら、ここにはRMS×√2を入力します。",
    formula: String.raw`I_{rms}^{sine} = \frac{I_{peak}}{\sqrt{2}}, \qquad T_{max}^{sine} \approx \frac{T_{hold}}{\sqrt{2}}`,
    read: "本ツールへの入力 = ピーク値。IC設定がRMS定義の場合は√2倍してから入力。発熱の確認は相電流RMSカードで行います。",
  },
  gearAxisDef: {
    title: "減速比と軸の語彙",
    body: "このツールでは軸を2語で区別します。モータ軸: モータの回転子の軸。機構軸: ギアの出力軸で、プーリやボールねじが付く軸（直結なら同一）。減速比 i = モータ軸回転数 ÷ 機構軸回転数で、>1が減速です。換算則: 速度は×i（機構→モータ）、トルクは÷(i×ギア効率)、慣性は÷i²。慣性だけ2乗で効くため、慣性比が大きい系では少しの減速で大きく改善します。負荷トルク・負荷慣性・粘性の入力欄はすべて機構軸基準で、内部でモータ軸へ換算します。",
    formula: String.raw`i=\frac{n_{motor}}{n_{mech}},\quad T_{motor}=\frac{T_{mech}}{i\,\eta_G},\quad J_{motor}=\frac{J_{mech}}{i^2}`,
    read: "減速比を振るときは「速度の基準軸」を機構軸にすると、負荷の動きを固定したまま余裕の変化を見られます。",
  },
  speedBasisDef: {
    title: "速度の基準軸",
    body: "目標速度欄の意味を切り替えます。モータ軸: 入力値がそのままモータ回転数になります（減速比を変えるとギア出力側の速度が変わる）。機構軸: 入力値はギア出力（＝プーリ/ねじ側）の回転数で、減速比を変えてもこちらを固定し、モータ回転数とSTEP加速度が自動で追従します。『同じ負荷の動きのまま、減速比を振って余裕の変化を見る』検討は機構軸基準が便利です。負荷計算ワークシートから反映した場合は自動的に機構軸基準になります。基準を切り替えても物理状態は変わらず、欄の数値が読み替わるだけです。",
    formula: String.raw`n_{motor} = n_{mech} \times i`,
    read: "減速比を振って検討するなら機構軸、モータ単体の挙動を見るならモータ軸。",
  },
  finalSpeed: {
    title: "定常速度 / 最終速度",
    body: "定常評価区間が成立している場合はその区間の平均回転数（モータ軸）を表示します。終端の瞬時値だと計算時間の端数で値が揺れるためです。加速未完了や脱調時は計算終了時点の移動平均値に切り替わります。gearRatioを入れている場合、機構軸はモータ回転数÷減速比の換算値です。本ツールでは「モータ軸」と「機構軸（ギア出力＝プーリ/ねじ軸）」の2語で軸を区別します。",
    formula: String.raw`n = \frac{60\omega}{2\pi}, \qquad n_{out}=\frac{n_{motor}}{G}`,
    read: "targetとの差が大きい場合は、加速が終わっていない、脱調している、または負荷角が大きすぎる可能性があります。",
  },
  maxErrorSteps: {
    title: "最大追従誤差",
    body: "指令した電気角に対して、ロータがどれだけ遅れているかをフルステップ換算で表します。0.40 stepなら、基本ステップ角1.8°のモータで約0.72°機械角の遅れです。",
    formula: String.raw`e_{step}=\frac{|\theta_{cmd}-\theta|}{\theta_{step}}`,
    read: "ステッピングモータはある程度の負荷角でトルクを出します。小さい誤差は正常ですが、大きく増え続ける場合は同期余裕が不足しています。",
  },
  maxLoadAngle: {
    title: "最大負荷角",
    body: "ロータ磁極と固定子電流ベクトルの電気角差です。ステッピングモータがトルクを出すための角度で、負荷が大きいほど増えます。",
    formula: String.raw`\delta = \mathrm{wrap}(\theta_{cmd,e}-\theta_e)`,
    read: "90°電気角に近づくほど同期余裕が小さくなります。大きな値が出ると、平均トルクは足りていても振動や脱調の危険が上がります。",
  },
  torqueMargin: {
    title: "トルク余裕",
    body: "使えるトルクを、必要トルクで割った値です。速度-トルク曲線を読み込んでいる場合は、その曲線から指令速度の上限トルクを読みます。曲線がない場合は、保持トルク・電流・逆起電力から見積もった解析近似を使います。",
    formula: String.raw`T_{margin}=\frac{T_{available}}{T_{required}}`,
    read: "1.0未満は不足、1.0〜1.4程度はかなり厳しめです。実機では共振、温度、電源降下があるため、余裕は多めに見ます。",
  },
  currentRms: {
    title: "相電流RMS",
    body: "2相の電流波形から求めた相あたりのRMS電流です。ドライバとモータの熱計算に使います。下段のerrは、目標正弦波電流に対する最大追従誤差です。",
    formula: String.raw`I_{rms}=\sqrt{\mathrm{mean}\left(\frac{I_A^2+I_B^2}{2}\right)}`,
    read: "高速域では巻線インダクタンスと逆起電力で電流が目標に追従しにくくなります。errが大きいと、保持トルク通りのトルクは出ません。",
  },
  pwmPps: {
    title: "PWM/PPS",
    body: "1つのSTEP入力パルスあたり、チョッパ電流制御の周期が何回あるかを示します。マイクロステップが細かいほどSTEP入力PPSが上がるため、この比は下がります。",
    formula: String.raw`\mathrm{PWM/PPS}=\frac{f_{chopper}}{f_{input}}`,
    read: "値が小さいと、マイクロステップ電流を細かく作る前に次のSTEPへ進みます。グラフの電流遅れやトルクリップルと合わせて見ます。",
  },
  steadyRequiredTorque: {
    title: "定常必要トルク",
    body: "定常評価区間で、負荷トルク、粘性摩擦、加速項から見たモータ軸必要トルクの平均です。モータが実際に発生したトルクとは別の線です。",
    formula: String.raw`T_{req}=T_{load}+B\omega+J\frac{d\omega}{dt}`,
    read: "速度-トルク運転点の縦軸には、この必要トルクを使います。瞬時トルクではなく、選定に使いやすい平均値を見ます。",
  },
  bemfMargin: {
    title: "逆起電力余裕",
    body: "巻線に発生する逆起電力が電源電圧に対してどれくらい近いかを見ます。表示値は 1 - max(BEMF/VM) です。",
    formula: String.raw`E_{bemf}\approx K_e\omega, \qquad M_E=1-\max\left(\frac{|E_{bemf}|}{V_M}\right)`,
    read: "高速域で余裕が小さいほど、電流が増えにくくなりトルクが落ちます。電源電圧を上げると改善することがあります。",
  },
  thermal: {
    title: "簡易熱",
    body: "ドライバICの損失と熱抵抗から見積もったジャンクション温度の一次近似です。基板銅箔、放熱、風量で大きく変わります。",
    formula: String.raw`T_j\approx T_{amb}+I_{rms}^2 R_{DS(on),total}\cdot2\cdot\theta_{JA}`,
    read: "絶対値より、IC比較と危険域の発見に使います。実機の放熱条件が分かる場合は、その値へ置き換えてください。",
  },
  solverStep: {
    title: "計算刻み",
    body: "時間積分の1ステップの長さです。STEP間隔、巻線時定数L/R、機械振動の概算から自動で決めます。",
    formula: String.raw`\Delta t=\min\left(\Delta t_{max},\frac{T_{step}}{N_p},\frac{\tau_e}{N_e},\frac{T_{mech}}{N_m}\right)`,
    read: "stepsは内部計算回数、ptsはグラフ用サンプル数です。警告が出る場合は、検証用プロファイルかサンプル数増加で確認します。",
  },
};

function ensureMetricPopover() {
  let popover = document.getElementById("metricHelpPopover");
  if (!popover) {
    popover = document.createElement("div");
    popover.id = "metricHelpPopover";
    popover.className = "metric-popover";
    popover.hidden = true;
    document.body.appendChild(popover);
  }
  return popover;
}

function hideMetricHelp() {
  const popover = document.getElementById("metricHelpPopover");
  if (popover) popover.hidden = true;
  state.metricHelpOpenKey = "";
}

function showMetricHelp(button, key) {
  const help = METRIC_HELP[key];
  if (!help || !button) return;
  const popover = ensureMetricPopover();
  popover.innerHTML = `
    <button class="metric-popover-close" type="button" aria-label="閉じる">×</button>
    <h3>${escapeHtml(help.title)}</h3>
    <p>${escapeHtml(help.body)}</p>
    <p><b>式</b></p>
    <div class="metric-formula-math">\[ ${escapeHtml(help.formula)} \]</div>
    <p><b>読み方</b><br>${escapeHtml(help.read)}</p>`;
  popover.hidden = false;
  requestMathTypeset(popover);
  state.metricHelpOpenKey = key;
  const rect = button.getBoundingClientRect();
  const width = Math.min(360, Math.max(280, window.innerWidth - 24));
  popover.style.width = `${width}px`;
  const left = Math.min(window.innerWidth - width - 10, Math.max(10, rect.left + window.scrollX - width + rect.width));
  const top = rect.bottom + window.scrollY + 8;
  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

function toggleMetricHelp(button, key) {
  if (state.metricHelpOpenKey === key) {
    hideMetricHelp();
    return;
  }
  showMetricHelp(button, key);
}

function formatPwmRange(pwm) {
  if (!pwm) return "unknown";
  if (Number.isFinite(pwm.minKhz) && Number.isFinite(pwm.maxKhz) && pwm.minKhz !== pwm.maxKhz) {
    return `${formatNumber(pwm.minKhz, 1)}-${formatNumber(pwm.maxKhz, 1)} kHz`;
  }
  if (Number.isFinite(pwm.typKhz)) {
    return `${formatNumber(pwm.typKhz, 1)} kHz`;
  }
  return pwm.kind || "off-time";
}

function getDriverPwmProfile(driver, values = state.values) {
  if (!driver) return null;
  const modeText = `${values?.driverMode || ""} ${values?.decayMode || ""}`;

  // TMC系はStealthChopとSpreadCycleで周波数の意味が変わる。
  // driver.pwmは代表値だが、選択モードが分かる場合はモード側を優先する。
  if (/Trinamic/i.test(driver.maker || "") || /^TMC/i.test(driver.name || "")) {
    if (/spread/i.test(modeText) || /dcStep/i.test(modeText)) return PWM_PROFILES.tmcSpread;
    if (/stealth/i.test(modeText)) return PWM_PROFILES.tmcStealth;
  }

  // TI Smart Tune系は固定周波数というよりOFF時間/リップル制御の代表値。
  // 各ICに紐づくprofileをそのまま使う。
  return driver.pwm || null;
}

function recommendedChopperKhz(driver, values = state.values) {
  const pwm = getDriverPwmProfile(driver, values);
  if (Number.isFinite(pwm?.typKhz)) return pwm.typKhz;
  if (Number.isFinite(pwm?.minKhz) && Number.isFinite(pwm?.maxKhz)) return (pwm.minKhz + pwm.maxKhz) / 2;
  return DEFAULTS.chopperKhz;
}

function applyRecommendedChopperFrequency(options = {}) {
  const driver = DRIVERS[state.values.driver] || DRIVERS.tmc2209;
  if (!options.force && !state.values.chopperAuto) return false;
  const recommended = recommendedChopperKhz(driver, state.values);
  if (!Number.isFinite(recommended)) return false;
  state.values.chopperKhz = Number(recommended.toFixed(2));
  writeControlValue("chopperKhz", state.values.chopperKhz, { skipFocused: false });
  return true;
}

function getPwmRatios(values) {
  const stepPps = Math.max(1e-9, Math.abs(values.pps));
  const pwmHz = Math.max(0.001, values.chopperKhz) * 1000;
  const perStepPulse = pwmHz / stepPps;
  const perFullStep = perStepPulse * Math.max(1, values.microsteps);
  const perElectricalCycle = perFullStep * 4;
  return { pwmHz, perStepPulse, perFullStep, perElectricalCycle };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function finiteOr(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function getSolverProfile(values, fast) {
  if (fast) return SOLVER_PROFILES.compare;
  return SOLVER_PROFILES[values.solverProfile] || SOLVER_PROFILES.fine;
}

function nearestSupported(value, options) {
  return options.reduce((best, next) =>
    Math.abs(next - value) < Math.abs(best - value) ? next : best
  );
}

function normalizeAngle(angle) {
  let normalized = angle % TWO_PI;
  if (normalized > Math.PI) normalized -= TWO_PI;
  if (normalized < -Math.PI) normalized += TWO_PI;
  return normalized;
}

function stepsPerRevFor(values) {
  const stepAngle = Math.max(1e-9, Number(values.stepAngleDeg));
  return 360 / stepAngle;
}

function ppsToRpm(pps, values) {
  const stepsPerRev = stepsPerRevFor(values);
  const microsteps = Math.max(1e-9, Number(values.microsteps));
  return (Number(pps) / microsteps / stepsPerRev) * 60;
}

function rpmToPps(rpm, values) {
  const stepsPerRev = stepsPerRevFor(values);
  const microsteps = Math.max(1e-9, Number(values.microsteps));
  return (Number(rpm) * stepsPerRev * microsteps) / 60;
}

function normalizeNumericText(raw) {
  return String(raw ?? "")
    .trim()
    .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/[＋]/g, "+")
    .replace(/[−－ー]/g, "-")
    .replace(/[．｡。]/g, ".")
    .replace(/[，]/g, ",")
    .replace(/\s+/g, "");
}

function parseUserNumber(raw) {
  const normalized = normalizeNumericText(raw);
  if (["", "+", "-", ".", "+.", "-."].includes(normalized)) {
    return { valid: false, intermediate: true, normalized };
  }

  let text = normalized;
  const commaCount = (text.match(/,/g) || []).length;
  if (text.includes(".") && commaCount > 0) {
    text = text.replace(/,/g, "");
  } else if (!text.includes(".") && commaCount === 1 && /^[-+]?\d+,\d+$/.test(text)) {
    text = text.replace(",", ".");
  } else {
    text = text.replace(/,/g, "");
  }

  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(text)) {
    return { valid: false, intermediate: false, normalized };
  }
  const value = Number(text);
  return { valid: Number.isFinite(value), intermediate: false, normalized: text, value };
}

function sanitizeNumber(value, fallback = 0) {
  const parsed = typeof value === "string" ? parseUserNumber(value) : { valid: Number.isFinite(Number(value)), value: Number(value) };
  return parsed.valid ? parsed.value : fallback;
}



function formatInputNumber(value) {
  if (!Number.isFinite(Number(value))) return "";
  const num = Number(value);
  if (Math.abs(num) >= 100000 || (Math.abs(num) > 0 && Math.abs(num) < 0.0001)) {
    return String(Number(num.toPrecision(8)));
  }
  return String(Number(num.toFixed(8)));
}

function createControls() {
  elements.controls.innerHTML = "";

  CONTROL_SECTIONS.forEach((section) => {
    const block = document.createElement("section");
    block.className = "control-section";
    const heading = document.createElement("h3");
    heading.textContent = section.title;
    block.appendChild(heading);

    const grid = document.createElement("div");
    grid.className = "field-grid";
    // advanced指定のフィールドは折りたたみへ。プリセットで自動設定される値や
    // 初期検討で触らない値を畳み、最初に見える入力を減らす。
    const advancedGrid = document.createElement("div");
    advancedGrid.className = "field-grid";

    section.fields.forEach((field) => {
      const wrapper = document.createElement("div");
      wrapper.className = field.wide ? "field wide" : "field";
      const label = document.createElement("label");
      label.setAttribute("for", field.id);
      const helpButton = field.help
        ? `<button class="help-dot" type="button" data-metric-help="${field.help}" aria-label="${field.label}の説明">?</button>`
        : "";
      label.innerHTML = `${field.label}${helpButton}<span class="unit">${field.unit || ""}</span>`;
      wrapper.appendChild(label);

      const control =
        field.type === "select"
          ? document.createElement("select")
          : document.createElement("input");
      control.id = field.id;
      control.dataset.field = field.id;

      if (field.type === "select") {
        fillOptions(control, field.options);
      } else if (field.type === "checkbox") {
        control.type = "checkbox";
        control.className = "field-checkbox";
      } else {
        // type=number はIME・小数点入力中に値が巻き戻りやすいため、
        // text + decimal inputmodeで受け、内部で安全にパースする。
        control.type = "text";
        control.inputMode = "decimal";
        control.autocomplete = "off";
        control.lang = "en";
        control.dataset.kind = "number";
        control.dataset.min = String(field.min ?? "");
        control.dataset.max = String(field.max ?? "");
        control.dataset.step = String(field.step ?? "any");
      }

      wrapper.appendChild(control);
      (field.advanced ? advancedGrid : grid).appendChild(wrapper);
    });

    block.appendChild(grid);
    if (advancedGrid.children.length) {
      const details = document.createElement("details");
      details.className = "advanced-fields";
      const summary = document.createElement("summary");
      summary.textContent = "詳細パラメータ";
      details.appendChild(summary);
      details.appendChild(advancedGrid);
      block.appendChild(details);
    }
    elements.controls.appendChild(block);
  });

  document.querySelectorAll("[data-field]").forEach((input) => {
    input.addEventListener("input", handleInput);
    input.addEventListener("change", handleInput);
  });

  syncDynamicOptions();
  applyRecommendedChopperFrequency();
  syncRateFields("rpm", { forceWrite: true });
  writeControls({ force: true });
}

function fillOptions(select, options) {
  select.innerHTML = "";
  options.forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = String(value);
    option.textContent = label;
    select.appendChild(option);
  });
}

function syncDynamicOptions() {
  const driver = DRIVERS[state.values.driver] || DRIVERS.tmc2209;
  const modeSelect = document.getElementById("driverMode");
  const decaySelect = document.getElementById("decayMode");
  const microSelect = document.getElementById("microsteps");

  fillOptions(
    modeSelect,
    driver.modes.map((mode) => [mode, mode])
  );
  fillOptions(
    decaySelect,
    driver.decays.map((mode) => [mode, mode])
  );
  fillOptions(
    microSelect,
    driver.microsteps.map((step) => [step, `1/${step}`])
  );

  if (!driver.modes.includes(state.values.driverMode)) {
    state.values.driverMode = driver.modes[0];
  }
  if (!driver.decays.includes(state.values.decayMode)) {
    state.values.decayMode = driver.decays[0];
  }
  if (!driver.microsteps.includes(Number(state.values.microsteps))) {
    state.values.microsteps = nearestSupported(Number(state.values.microsteps), driver.microsteps);
  }
  syncRateFields("geometry", { forceWrite: false });
}

function writeControlValue(id, value, options = {}) {
  const input = document.getElementById(id);
  if (!input) return;
  if (input.type === "checkbox") {
    input.checked = Boolean(value);
    return;
  }
  if (options.skipFocused && document.activeElement === input && input.dataset.kind === "number") return;
  input.value = input.dataset.kind === "number" ? formatInputNumber(value) : String(value);
}

function writeControls(options = {}) {
  Object.entries(state.values).forEach(([id, value]) => {
    writeControlValue(id, value, options);
  });
}

// targetRpm欄の意味は speedBasis で切り替わる:
//   motor: targetRpm = モータ軸rpm（従来動作）
//   mech : targetRpm = 機構軸（ギア出力）rpm。モータ軸rpm = targetRpm × gearRatio。
// pps は常にモータ軸STEP入力で、内部の真実はppsに置く。
function motorRpmFromTarget(values = state.values) {
  const gear = Math.max(1e-9, Number(values.gearRatio) || 1);
  return values.speedBasis === "mech" ? values.targetRpm * gear : values.targetRpm;
}

function targetFromMotorRpm(motorRpm, values = state.values) {
  const gear = Math.max(1e-9, Number(values.gearRatio) || 1);
  return values.speedBasis === "mech" ? motorRpm / gear : motorRpm;
}

function syncRateFields(source, options = {}) {
  const stepsPerRev = stepsPerRevFor(state.values);
  const microsteps = Math.max(1e-9, Number(state.values.microsteps));
  if (!Number.isFinite(stepsPerRev) || !Number.isFinite(microsteps)) return;

  if (source === "pps") {
    // PPSを直接打った場合も、最終的な目標は速度として保持する。
    // その後にマイクロステップを変えた場合は、このrpmを保ったままPPSを再計算する。
    state.values.targetRpm = targetFromMotorRpm(ppsToRpm(state.values.pps, state.values));
    writeControlValue("targetRpm", state.values.targetRpm, { skipFocused: !options.forceWrite });
    return;
  }

  // rpm / step角 / マイクロステップ / 基準軸 / 減速比変更時は、targetRpmを正としてPPSを従属値にする。
  state.values.pps = rpmToPps(motorRpmFromTarget(), state.values);
  writeControlValue("pps", state.values.pps, { skipFocused: !options.forceWrite });
}

function updateSpeedAxisLabel() {
  const label = document.querySelector('label[for="targetRpm"]');
  if (!label) return;
  const axis = state.values.speedBasis === "mech" ? "機構軸" : "モータ軸";
  label.innerHTML = `目標速度（${axis}）<span class="unit">rpm</span>`;
}

function handleInput(event) {
  const id = event.target.dataset.field;
  if (!id) return;

  if (event.target.type === "checkbox") {
    state.values[id] = Boolean(event.target.checked);
    if (id === "chopperAuto" && state.values.chopperAuto) {
      applyRecommendedChopperFrequency({ force: true });
      writeControls({ force: true });
    }
    resetChartZoom();
    scheduleRun();
    return;
  }

  if (event.target.dataset.kind === "number") {
    const parsed = parseUserNumber(event.target.value);
    const lim = FIELD_LIMITS[id];
    const outOfRange = parsed.valid && lim && (parsed.value < lim.min || parsed.value > lim.max);
    event.target.classList.toggle("input-invalid", (!parsed.valid && !parsed.intermediate) || outOfRange);
    if (outOfRange) {
      event.target.title = `物理範囲外です（${lim.min} 〜 ${lim.max}）。計算には範囲内へ丸めた値を使用します。`;
    } else if (event.target.title?.includes("物理範囲外")) {
      event.target.title = "";
    }
    if (!parsed.valid) return;
    const previousNumberValue = Number(state.values[id]);
    state.values[id] = parsed.value;

    if (id === "chopperKhz") {
      state.values.chopperAuto = false;
      writeControlValue("chopperAuto", false, { skipFocused: false });
    }

    if (id === "loadTorque") {
      state.worksheetReflected = null;
    }

    if (id === "gearRatio" || id === "gearEfficiency") {
      state.reflectGearNotice = null;
    }

    if (id === "gearRatio") {
      const prevGear = Math.max(1e-9, Number.isFinite(previousNumberValue) ? previousNumberValue : 1);
      const nextGear = Math.max(1e-9, parsed.value);
      if (state.values.speedBasis === "mech" && nextGear !== prevGear) {
        // 機構軸基準: 負荷の動き（機構軸rpm・機構軸加速度）を固定し、
        // モータ軸rpm・STEP加速度を i に追従させる。「ギアを振って余裕を見る」用途。
        state.values.accelPps2 *= nextGear / prevGear;
        writeControlValue("accelPps2", state.values.accelPps2, { skipFocused: false });
        syncRateFields("geometry", { forceWrite: true });
      }
    }

    if (id === "pps") {
      state.lastEditedRate = "rpm";
      syncRateFields("pps");
    } else if (id === "targetRpm") {
      state.lastEditedRate = "rpm";
      syncRateFields("rpm");
    } else if (id === "stepAngleDeg") {
      syncRateFields("geometry");
    }

    resetChartZoom();
    scheduleRun();
    return;
  }

  const rawValue = event.target.value;
  const previousMicrosteps = Math.max(1, Number(state.values.microsteps) || 1);
  const previousBasis = state.values.speedBasis;
  state.values[id] = id === "microsteps" ? Number(rawValue) : rawValue;

  if (id === "motorPreset") {
    applyMotorPreset(rawValue);
  }

  if (id === "driver") {
    syncDynamicOptions();
    applyRecommendedChopperFrequency();
    writeControls({ force: true });
  }

  if (id === "driverMode" || id === "decayMode") {
    applyRecommendedChopperFrequency();
    writeControls({ force: true });
  }

  if (id === "speedBasis" && state.values.speedBasis !== previousBasis) {
    // 基準切替は物理状態を変えない: モータ軸rpmを保ったままtargetRpmの数値を読み替える。
    const gear = Math.max(1e-9, Number(state.values.gearRatio) || 1);
    state.values.targetRpm = state.values.speedBasis === "mech"
      ? state.values.targetRpm / gear
      : state.values.targetRpm * gear;
    writeControlValue("targetRpm", state.values.targetRpm, { skipFocused: false });
    updateSpeedAxisLabel();
    syncRateFields("geometry", { forceWrite: true });
  }

  if (id === "microsteps") {
    const nextMicrosteps = Math.max(1, Number(state.values.microsteps) || 1);
    if (Number.isFinite(previousMicrosteps) && previousMicrosteps > 0 && nextMicrosteps !== previousMicrosteps) {
      state.values.accelPps2 *= nextMicrosteps / previousMicrosteps;
      writeControlValue("accelPps2", state.values.accelPps2, { skipFocused: false });
    }
    syncRateFields("geometry", { forceWrite: true });
  }

  resetChartZoom();
  scheduleRun();
}

function applyMotorPreset(key) {
  if (!MOTOR_PRESETS[key]) return;
  const preset = MOTOR_PRESETS[key];
  const metadataFields = new Set(["name", "estimated", "note", "dataStatus", "estimateDetails", "estimateBasis"]);
  Object.entries(preset).forEach(([id, value]) => {
    if (!metadataFields.has(id)) state.values[id] = value;
  });
  state.values.currentLimit = preset.ratedCurrent;
  syncRateFields("geometry", { forceWrite: true });
  writeControls({ force: true });
}

function scheduleRun() {
  clearTimeout(state.debounce);
  state.debounce = setTimeout(runAll, 250);
}

function readConfig(overrides = {}) {
  const values = { ...state.values, ...overrides };
  const driver = DRIVERS[values.driver] || DRIVERS.tmc2209;
  values.microsteps = sanitizeNumber(values.microsteps, DEFAULTS.microsteps);
  values.stepAngleDeg = sanitizeNumber(values.stepAngleDeg, DEFAULTS.stepAngleDeg);
  values.supplyVoltage = sanitizeNumber(values.supplyVoltage, DEFAULTS.supplyVoltage);
  values.currentLimit = sanitizeNumber(values.currentLimit, DEFAULTS.currentLimit);
  values.chopperAuto = values.chopperAuto !== false;
  values.chopperKhz = sanitizeNumber(values.chopperKhz, DEFAULTS.chopperKhz);
  if (values.chopperAuto) {
    values.chopperKhz = recommendedChopperKhz(driver, values);
  }
  values.targetRpm = sanitizeNumber(values.targetRpm, DEFAULTS.targetRpm);
  // 物理範囲クランプ: type=textのため0や負値が入力可能で、例えばstepAngleDeg=0は
  // stepsPerRev=∞ → maxErrorSteps等がNaNになる。UI宣言のmin/maxを物理境界として強制する。
  clampToFieldLimits(values);
  values.speedBasis = values.speedBasis === "mech" ? "mech" : "motor";
  // targetRpmの意味はspeedBasisに依存する。機構軸基準ならモータ軸rpm = targetRpm × gearRatio。
  // ここでモータ軸へ換算せずにrpmToPpsへ渡すと、基準切替で物理が変わってしまう（相電流が変わるバグの原因だった）。
  values.pps = rpmToPps(motorRpmFromTarget(values), values);
  values.accelPps2 = sanitizeNumber(values.accelPps2, DEFAULTS.accelPps2);
  values.durationMs = sanitizeNumber(values.durationMs, DEFAULTS.durationMs);
  values.solverProfile = values.solverProfile || "fine";
  // 旧版UIのキー(normal/verify)はコード本体に存在せずfineへフォールバックしていた。読み替えて救済する。
  if (values.solverProfile === "normal") values.solverProfile = "balanced";
  if (values.solverProfile === "verify") values.solverProfile = "ultra";
  values.chartSampleTarget = sanitizeNumber(values.chartSampleTarget, DEFAULTS.chartSampleTarget);
  values.gearRatio = sanitizeNumber(values.gearRatio, DEFAULTS.gearRatio);
  values.gearEfficiency = sanitizeNumber(values.gearEfficiency, DEFAULTS.gearEfficiency);
  values.loadInertiaE6 = sanitizeNumber(values.loadInertiaE6, DEFAULTS.loadInertiaE6);
  values.loadTorque = sanitizeNumber(values.loadTorque, DEFAULTS.loadTorque);
  values.viscousFriction = sanitizeNumber(values.viscousFriction, DEFAULTS.viscousFriction);
  values.ratedCurrent = sanitizeNumber(values.ratedCurrent, DEFAULTS.ratedCurrent);
  values.resistance = sanitizeNumber(values.resistance, DEFAULTS.resistance);
  values.inductanceMh = sanitizeNumber(values.inductanceMh, DEFAULTS.inductanceMh);
  values.holdingTorque = sanitizeNumber(values.holdingTorque, DEFAULTS.holdingTorque);
  values.rotorInertiaE4 = sanitizeNumber(values.rotorInertiaE4, DEFAULTS.rotorInertiaE4);
  values.detentTorque = sanitizeNumber(values.detentTorque, DEFAULTS.detentTorque);
  values.damping = sanitizeNumber(values.damping, DEFAULTS.damping);
  values.ambientTemp = sanitizeNumber(values.ambientTemp, DEFAULTS.ambientTemp);
  return { values, driver };
}

function getControlProfile(driver, values) {
  const mode = values.driverMode;
  const decay = values.decayMode;
  let decayFactor = 0.62;
  let bandwidth = values.chopperKhz * 70;
  let voltageUtil = 0.9;
  let ripple = 0.018;

  if (/slow-mixed|mixed\/slow|fast\/slow|automatic fast\/slow|automatic mixed\/slow/i.test(decay)) {
    decayFactor = 0.48;
    bandwidth *= 0.72;
    ripple = 0.023;
  } else if (/slow/i.test(decay)) {
    decayFactor = 0.18;
    bandwidth *= 0.42;
    ripple = 0.028;
  } else if (/fast/i.test(decay)) {
    decayFactor = 0.96;
    bandwidth *= 1.05;
    ripple = 0.034;
  } else if (/mixed/i.test(decay)) {
    decayFactor = 0.62;
    bandwidth *= 0.92;
    ripple = 0.021;
  }
  if (/spread/i.test(decay) || /SpreadCycle/i.test(mode)) {
    decayFactor = 0.86;
    bandwidth *= 1.18;
    voltageUtil = 0.94;
    ripple = 0.015;
  }
  if (/Smart Tune/i.test(decay)) {
    decayFactor = 0.78;
    bandwidth *= 1.12;
    voltageUtil = 0.92;
    ripple = 0.012;
  }
  if (/advanced/i.test(decay) || /dynamic/i.test(decay)) {
    decayFactor = 0.82;
    bandwidth *= 1.08;
    voltageUtil = 0.92;
    ripple = 0.016;
  }
  if (/stealth/i.test(decay) || /StealthChop/i.test(mode)) {
    decayFactor = 0.34;
    bandwidth *= 0.55;
    voltageUtil = 0.82;
    ripple = 0.01;
  }
  if (/dcStep/i.test(mode)) {
    decayFactor = 0.88;
    bandwidth *= 1.05;
    voltageUtil = 0.92;
  }
  if (/Voltage mode/i.test(mode) || /slew/i.test(decay)) {
    decayFactor = 0.55;
    bandwidth *= 0.65;
    voltageUtil = 0.86;
  }
  if (/automatic/i.test(decay)) {
    decayFactor = 0.54;
    bandwidth *= 0.78;
  }

  return {
    decayFactor,
    bandwidth: clamp(bandwidth, 250, 6000),
    voltageUtil,
    ripple,
    driverQuality: driver.quality,
  };
}

function simulate(overrides = {}, fast = false) {
  const { values, driver } = readConfig(overrides);
  const stepsPerRev = 360 / values.stepAngleDeg;
  const rotorTeeth = stepsPerRev / 4;
  const microsteps = Math.max(1, values.microsteps);
  const duration = clamp(values.durationMs / 1000, 0.05, 10);
  const control = getControlProfile(driver, values);
  const torqueCurve = getSelectedTorqueCurve();

  const resistance = Math.max(0.001, values.resistance);
  const inductance = Math.max(1e-6, values.inductanceMh / 1000);
  const rotorInertia = Math.max(1e-9, values.rotorInertiaE4 * 1e-4);
  const loadInertia = Math.max(0, values.loadInertiaE6) * 1e-6;
  const gear = Math.max(0.05, values.gearRatio);
  const efficiency = clamp(values.gearEfficiency, 0.1, 1);
  const reflectedInertia = loadInertia / (gear * gear);
  const totalInertia = Math.max(1e-9, rotorInertia + reflectedInertia);
  const loadTorqueMotor = Math.max(0, values.loadTorque) / (gear * efficiency);
  const viscousMotor = Math.max(0, values.viscousFriction) / (gear * gear) + Math.max(0, values.damping);
  const currentLimit = clamp(values.currentLimit, 0, driver.currentMax);
  // カタログ保持トルクは2相励磁(Ia=Ib=I_rated)での値であり、そのとき電流ベクトルの
  // 大きさは √2·I_rated。正弦波指令の |I_vector| = I_limit と整合させるには
  // Kt = T_hold / (√2 · I_rated) が必要。T_hold/I_rated では正弦波マイクロステップの
  // 利用可能トルクを約1.41倍過大評価する（マイクロステップ最大トルク ≈ 0.707·T_hold の事実と矛盾する）。
  const kt = values.holdingTorque / (Math.SQRT2 * Math.max(0.05, values.ratedCurrent));
  const ke = kt;
  const commandElecStep = (Math.PI / 2) / microsteps;
  const direction = values.pps >= 0 ? 1 : -1;

  const solver = getSolverProfile(values, fast);
  const pulseInterval = 1 / Math.max(1e-9, Math.abs(values.pps));
  const electricalTau = inductance / resistance;
  const lowSpeedStiffness = Math.max(1e-6, kt * Math.max(currentLimit, 0.05) * rotorTeeth);
  const naturalOmega = Math.sqrt(lowSpeedStiffness / totalInertia);
  const mechanicalPeriod = TWO_PI / Math.max(1, naturalOmega);
  const rawDt = Math.min(
    solver.maxDt,
    pulseInterval / solver.pulseDiv,
    electricalTau / solver.electricalTauDiv,
    mechanicalPeriod / solver.mechanicalPeriodDiv
  );
  const dtFloorApplied = rawDt < solver.minDt;
  const requestedDt = clamp(rawDt, solver.minDt, solver.maxDt);
  const requestedLoops = Math.max(2, Math.ceil(duration / requestedDt));
  const solverLimited = requestedLoops > solver.maxLoops;
  const loops = Math.min(solver.maxLoops, requestedLoops);
  const actualDt = duration / loops;
  // 表示サンプルの自動下限: フルステップ周期あたり約8点を確保しないと、
  // 速度リップル等が間引きでエイリアシングし、実際は安定なのにグラフ上で低周波のうねりに見える。
  const fullStepRateForSampling = Math.max(1, Math.abs(values.pps) / microsteps);
  const minSampleTarget = Math.ceil(duration * fullStepRateForSampling * 8);
  const userSampleTarget = Math.round(clamp(Number.isFinite(values.chartSampleTarget) ? values.chartSampleTarget : solver.sampleTarget, CHART_SAMPLE_MIN, CHART_SAMPLE_MAX));
  const sampleTarget = fast
    ? Math.round(solver.sampleTarget)
    : Math.round(clamp(Math.max(userSampleTarget, minSampleTarget), CHART_SAMPLE_MIN, CHART_SAMPLE_MAX));
  const sampleAutoRaised = !fast && sampleTarget > userSampleTarget;
  const samplesPerFullStep = sampleTarget / Math.max(1e-9, duration * fullStepRateForSampling);
  const sampleInterval = Math.max(actualDt, duration / Math.max(1, sampleTarget - 1));

  // 平滑窓と定常評価区間は入力値だけから決まるため、ループ前に確定できる。
  const motionWindowSeconds = clamp(4 / fullStepRateForSampling, 0.012, 0.15);
  const torqueWindowSeconds = clamp(4 / fullStepRateForSampling, 0.008, 0.12);
  const accelTimeToTarget = Math.abs(values.pps) / Math.max(1e-9, values.accelPps2);
  const steadyCandidate = accelTimeToTarget + 2 * torqueWindowSeconds;
  const steadyReached = steadyCandidate < duration * 0.92;
  const steadyStart = steadyReached ? Math.max(0, Math.min(duration * 0.9, steadyCandidate)) : duration * 0.75;
  const steadyEnd = duration;

  // 定常統計は表示用の間引きサンプルからではなく、積分の全刻みからオンラインで集計する。
  // 間引きサンプル経由だと、サンプル周期とステップ周期の干渉でリップル・p-p・RMSが
  // エイリアシングし、サンプル数設定が統計値そのものを変えてしまう。
  const makeAcc = () => ({ sum: 0, absSum: 0, sqSum: 0, min: Infinity, max: -Infinity, n: 0 });
  const steadyAcc = {
    torque: makeAcc(),
    requiredTorque: makeAcc(),
    rpm: makeAcc(),
    speedErrorRpm: makeAcc(),
    errorSteps: makeAcc(),
    loadAngleDeg: makeAcc(),
    currentMag: makeAcc(),
    currentErrorMag: makeAcc(),
  };
  const accPush = (acc, v) => {
    if (!Number.isFinite(v)) return;
    acc.sum += v;
    acc.absSum += Math.abs(v);
    acc.sqSum += v * v;
    if (v < acc.min) acc.min = v;
    if (v > acc.max) acc.max = v;
    acc.n += 1;
  };
  const accStats = (acc) => {
    if (!acc.n) return { mean: NaN, absMean: NaN, rms: NaN, rippleRms: NaN, min: NaN, max: NaN, duration: 0, count: 0 };
    const mean = acc.sum / acc.n;
    const meanSq = acc.sqSum / acc.n;
    return {
      mean,
      absMean: acc.absSum / acc.n,
      rms: Math.sqrt(Math.max(0, meanSq)),
      rippleRms: Math.sqrt(Math.max(0, meanSq - mean * mean)),
      min: acc.min,
      max: acc.max,
      duration: acc.n * actualDt,
      count: acc.n,
    };
  };

  // 脱調・過負荷域での数値発散防止。電流はチョッパ制限相当、角速度は
  // 逆起電力から見た無負荷最高速度の目安で飽和させる。
  const iCap = Math.max(0.12, currentLimit * (1.22 + Math.min(0.22, control.ripple * 5)));
  const targetOmegaMech = (Math.abs(values.pps) / microsteps / stepsPerRev) * TWO_PI;
  const omegaCap = Math.max(
    200,
    targetOmegaMech * 3,
    (values.supplyVoltage * control.voltageUtil / Math.max(ke, 1e-3)) * 1.4
  );

  let t = 0;
  let pulseAccumulator = 0;
  let commandPulse = 0;
  let commandElec = 0;
  let theta = 0;
  let omega = 0;
  let ia = currentLimit;
  let ib = 0;
  let nextSample = 0;
  let maxErrorSteps = 0;
  let maxLoadAngleDeg = 0;
  let maxCurrentError = 0;
  let maxBemfRatio = 0;
  let torqueSignedSum = 0;
  let torqueAbsSum = 0;
  let torqueSqSum = 0;
  let requiredTorqueSignedSum = 0;
  let requiredTorqueAbsSum = 0;
  let speedSum = 0;
  let currentSqSum = 0;
  let inputPowerSum = 0;
  let torquePeak = 0;
  let missed = false;
  let omegaClampCount = 0;
  let nonFiniteEvents = 0;
  let torqueCurveExtrapolated = false;
  let torqueCurveRuntimeMinNm = Infinity;
  const samples = [];

  for (let n = 0; n <= loops; n += 1) {
    const accelLimitedPps = Math.min(Math.abs(values.pps), Math.max(0, values.accelPps2 * t));
    pulseAccumulator += accelLimitedPps * actualDt;
    const wholePulses = Math.floor(pulseAccumulator);
    if (wholePulses > 0) {
      pulseAccumulator -= wholePulses;
      commandPulse += wholePulses * direction;
      commandElec += wholePulses * commandElecStep * direction;
    }

    const rotorElec = theta * rotorTeeth;
    const targetA = currentLimit * Math.cos(commandElec);
    const targetB = currentLimit * Math.sin(commandElec);
    const bemfA = -ke * omega * Math.sin(rotorElec);
    const bemfB = ke * omega * Math.cos(rotorElec);

    ia = stepCurrent(ia, targetA, bemfA, resistance, inductance, values, driver, control, actualDt, iCap);
    ib = stepCurrent(ib, targetB, bemfB, resistance, inductance, values, driver, control, actualDt, iCap);

    const qCurrent = -ia * Math.sin(rotorElec) + ib * Math.cos(rotorElec);
    const saturation = 1 / (1 + Math.pow(Math.max(0, Math.abs(qCurrent) / Math.max(values.ratedCurrent, 0.1) - 1.15), 2) * 0.4);
    let electromagneticTorque = kt * qCurrent * saturation;
    let curveTorqueLimit = null;
    if (torqueCurve) {
      const curveX = getCurveRuntimeX(torqueCurve, omega, stepsPerRev, microsteps);
      const curveLookup = lookupTorqueCurve(torqueCurve, curveX);
      if (curveLookup && Number.isFinite(curveLookup.yNm)) {
        curveTorqueLimit = Math.max(0, curveLookup.yNm);
        // 既定では曲線は余裕・運転点表示専用。クリップONのときだけ瞬時電磁トルクを包絡で飽和させる。
        if (state.clipTorqueWithCurve) {
          electromagneticTorque = clamp(electromagneticTorque, -curveTorqueLimit, curveTorqueLimit);
        }
        torqueCurveRuntimeMinNm = Math.min(torqueCurveRuntimeMinNm, curveTorqueLimit);
        torqueCurveExtrapolated = torqueCurveExtrapolated || curveLookup.extrapolated;
      }
    }
    const detent = -values.detentTorque * Math.sin(4 * rotorElec);
    const motorTorque = electromagneticTorque + detent;
    const omegaBefore = omega;
    const passiveLoad = passiveLoadTorque(omegaBefore, motorTorque, loadTorqueMotor, direction);
    const mechanical = stepMechanical(
      theta,
      omegaBefore,
      motorTorque - passiveLoad,
      viscousMotor,
      totalInertia,
      actualDt,
      omegaCap
    );
    const alpha = (mechanical.omega - omegaBefore) / Math.max(1e-12, actualDt);
    const viscousTorque = viscousMotor * omegaBefore;
    const inertiaTorque = totalInertia * alpha;
    const requiredTorque = passiveLoad + viscousTorque + inertiaTorque;
    theta = mechanical.theta;
    omega = mechanical.omega;
    if (mechanical.clamped) omegaClampCount += 1;

    if (![theta, omega, ia, ib].every(Number.isFinite)) {
      nonFiniteEvents += 1;
      theta = finiteOr(theta, 0);
      omega = clamp(finiteOr(omega, 0), -omegaCap, omegaCap);
      ia = clamp(finiteOr(ia, targetA), -iCap, iCap);
      ib = clamp(finiteOr(ib, targetB), -iCap, iCap);
    }

    const commandMechanical = commandElec / rotorTeeth;
    const errorAngle = commandMechanical - theta;
    const errorSteps = errorAngle / (TWO_PI / stepsPerRev);
    const loadAngle = normalizeAngle(commandElec - theta * rotorTeeth);
    const loadAngleDeg = (loadAngle * 180) / Math.PI;
    const currentError = Math.hypot(targetA - ia, targetB - ib);
    const bemfRatio = Math.max(Math.abs(bemfA), Math.abs(bemfB)) / Math.max(1, values.supplyVoltage);

    if (t >= steadyStart) {
      accPush(steadyAcc.torque, motorTorque);
      accPush(steadyAcc.requiredTorque, requiredTorque);
      accPush(steadyAcc.rpm, (omega * 60) / TWO_PI);
      accPush(steadyAcc.speedErrorRpm, (omega * 60) / TWO_PI - direction * (accelLimitedPps / microsteps / stepsPerRev) * 60);
      accPush(steadyAcc.errorSteps, errorSteps);
      accPush(steadyAcc.loadAngleDeg, loadAngleDeg);
      accPush(steadyAcc.currentMag, Math.hypot(ia, ib));
      accPush(steadyAcc.currentErrorMag, currentError);
    }

    maxErrorSteps = Math.max(maxErrorSteps, Math.abs(errorSteps));
    maxLoadAngleDeg = Math.max(maxLoadAngleDeg, Math.abs(loadAngleDeg));
    maxCurrentError = Math.max(maxCurrentError, currentError);
    maxBemfRatio = Math.max(maxBemfRatio, bemfRatio);
    torqueSignedSum += motorTorque;
    torqueAbsSum += Math.abs(motorTorque);
    torqueSqSum += motorTorque * motorTorque;
    requiredTorqueSignedSum += requiredTorque;
    requiredTorqueAbsSum += Math.abs(requiredTorque);
    torquePeak = Math.max(torquePeak, Math.abs(motorTorque));
    speedSum += Math.abs(omega);
    currentSqSum += ia * ia + ib * ib;
    inputPowerSum += estimateInputPower(ia, ib, resistance, values.supplyVoltage, control, driver);
    if (Math.abs(errorSteps) > 2.2 || Math.abs(loadAngleDeg) > 130) missed = true;

    if (t >= nextSample || n === loops) {
      const rpm = (omega * 60) / TWO_PI;
      const commandRpm = direction * (accelLimitedPps / microsteps / stepsPerRev) * 60;
      const speedErrorRpm = rpm - commandRpm;
      const currentMag = Math.hypot(ia, ib);
      const currentErrorMag = currentError;
      const sample = {
        t,
        commandPulse,
        theta,
        commandMechanical,
        omega,
        commandRpm,
        rpm,
        outputRpm: rpm / gear,
        speedErrorRpm,
        errorSteps,
        loadAngleDeg,
        ia,
        ib,
        currentMag,
        currentErrorMag,
        targetA,
        targetB,
        torque: motorTorque,
        outputTorque: motorTorque * gear * efficiency,
        passiveLoadTorque: passiveLoad,
        viscousTorque,
        inertiaTorque,
        requiredTorque,
        requiredOutputTorque: requiredTorque * gear * efficiency,
        torqueCurveLimit: curveTorqueLimit,
        bemfRatio,
        qCurrent,
      };
      if (n === loops && samples.length >= sampleTarget) {
        samples[samples.length - 1] = sample;
      } else if (samples.length < sampleTarget) {
        samples.push(sample);
      }
      nextSample += sampleInterval;
    }

    t += actualDt;
  }

  const fastDisplayWindow = fast ? 5 : Math.max(3, Math.min(61, Math.round(0.006 / sampleInterval) | 1));
  const motionSmoothingWindow = Math.max(3, Math.min(1001, Math.round(motionWindowSeconds / sampleInterval) | 1));
  const torqueSmoothingWindow = Math.max(3, Math.min(801, Math.round(torqueWindowSeconds / sampleInterval) | 1));
  // 符号付き運動量のRmsAvgキーは「リップルRMS(DC除去後)」とする。DC込みRMSは定常走行中
  // ほぼ|平均|に一致して振動の情報を持たないため、振動確認の目的に合わせて意味を変更した。
  // トルク系と電流追従誤差は熱等価・追従評価の意味でDC込みRMSを維持する。
  applyMovingStats(samples, "rpm", motionSmoothingWindow, { avg: "rpmAvg", abs: "rpmAbsAvg", ripple: "rpmRmsAvg" });
  applyMovingStats(samples, "outputRpm", motionSmoothingWindow, { avg: "outputRpmAvg" });
  applyMovingStats(samples, "speedErrorRpm", motionSmoothingWindow, { avg: "speedErrorRpmAvg", abs: "speedErrorRpmAbsAvg", ripple: "speedErrorRpmRmsAvg" });
  applyMovingStats(samples, "errorSteps", motionSmoothingWindow, { avg: "errorStepsAvg", abs: "errorStepsAbsAvg", ripple: "errorStepsRmsAvg" });
  applyMovingStats(samples, "loadAngleDeg", motionSmoothingWindow, { avg: "loadAngleDegAvg", abs: "loadAngleDegAbsAvg", ripple: "loadAngleDegRmsAvg" });
  applyMovingStats(samples, "currentMag", motionSmoothingWindow, { avg: "currentMagAvg", ripple: "currentMagRmsAvg" });
  applyMovingStats(samples, "currentErrorMag", motionSmoothingWindow, { avg: "currentErrorMagAvg", rms: "currentErrorMagRmsAvg" });
  applyMovingStats(samples, "torque", torqueSmoothingWindow, { avg: "torqueAvg", abs: "torqueAbsAvg", rms: "torqueRmsAvg" });
  applyMovingStats(samples, "outputTorque", torqueSmoothingWindow, { avg: "outputTorqueAvg", abs: "outputTorqueAbsAvg", rms: "outputTorqueRmsAvg" });
  applyMovingStats(samples, "requiredTorque", torqueSmoothingWindow, { avg: "requiredTorqueAvg", abs: "requiredTorqueAbsAvg", rms: "requiredTorqueRmsAvg" });
  applyMovingStats(samples, "requiredOutputTorque", torqueSmoothingWindow, { avg: "requiredOutputTorqueAvg", abs: "requiredOutputTorqueAbsAvg", rms: "requiredOutputTorqueRmsAvg" });
  if (torqueCurve) {
    applyMovingStats(samples, "torqueCurveLimit", Math.max(5, torqueSmoothingWindow), { avg: "torqueCurveLimitAvg" });
  }

  const final = samples[samples.length - 1] || {
    t: 0,
    rpm: 0,
    rpmAvg: 0,
    rpmAbsAvg: 0,
    rpmRmsAvg: 0,
    outputRpm: 0,
    outputRpmAvg: 0,
    speedErrorRpm: 0,
    speedErrorRpmAvg: 0,
    speedErrorRpmAbsAvg: 0,
    speedErrorRpmRmsAvg: 0,
    errorSteps: 0,
    errorStepsAvg: 0,
    errorStepsAbsAvg: 0,
    errorStepsRmsAvg: 0,
    loadAngleDeg: 0,
    loadAngleDegAvg: 0,
    loadAngleDegAbsAvg: 0,
    loadAngleDegRmsAvg: 0,
    ia: 0,
    ib: 0,
    currentMag: 0,
    currentMagAvg: 0,
    currentMagRmsAvg: 0,
    currentErrorMag: 0,
    currentErrorMagAvg: 0,
    currentErrorMagRmsAvg: 0,
    torque: 0,
    torqueAvg: 0,
    torqueAbsAvg: 0,
    torqueRmsAvg: 0,
    outputTorque: 0,
    outputTorqueAvg: 0,
    outputTorqueAbsAvg: 0,
    requiredTorque: 0,
    requiredTorqueAvg: 0,
    requiredTorqueAbsAvg: 0,
    requiredTorqueRmsAvg: 0,
    requiredOutputTorque: 0,
    requiredOutputTorqueAvg: 0,
  };
  const avgSignedTorque = torqueSignedSum / (loops + 1);
  const avgTorque = torqueAbsSum / (loops + 1);
  const torqueRms = Math.sqrt(torqueSqSum / (loops + 1));
  const avgRequiredTorqueSigned = requiredTorqueSignedSum / (loops + 1);
  const avgRequiredTorqueAbs = requiredTorqueAbsSum / (loops + 1);
  const fullStepPpsForAverage = Math.max(1e-9, Math.abs(values.pps) / microsteps);
  // 生波形の定常統計は積分全刻みのオンライン集計から取る（表示サンプル数に依存しない）。
  // 周期平均(*Avg)系列の定常統計は表示曲線の説明値なので、従来通りサンプルから計算する。
  const steadyTorqueStats = accStats(steadyAcc.torque);
  const steadyTorqueCycleStats = timeWeightedStats(samples, "torqueAvg", steadyStart, steadyEnd);
  const steadyRequiredStats = accStats(steadyAcc.requiredTorque);
  const steadyRequiredCycleStats = timeWeightedStats(samples, "requiredTorqueAvg", steadyStart, steadyEnd);
  const steadyOutputTorqueCycleStats = timeWeightedStats(samples, "outputTorqueAvg", steadyStart, steadyEnd);
  const steadyRpmStats = accStats(steadyAcc.rpm);
  // 定常区間の前半と後半でリップルRMSを比較する。整定振動が減衰しきっていない場合、
  // 前半のリップルが大きく出て「定常リップル」が計算時間依存になるため、検出して警告する。
  const steadyMid = (steadyStart + steadyEnd) / 2;
  const steadyFirstHalf = timeWeightedStats(samples, "rpm", steadyStart, steadyMid);
  const steadySecondHalf = timeWeightedStats(samples, "rpm", steadyMid, steadyEnd);
  const steadyStationary = !(Number.isFinite(steadyFirstHalf.rippleRms) && Number.isFinite(steadySecondHalf.rippleRms)
    && steadySecondHalf.rippleRms > 1e-9
    && steadyFirstHalf.rippleRms / steadySecondHalf.rippleRms > 1.35);
  const steadySpeedErrorStats = accStats(steadyAcc.speedErrorRpm);
  const steadyErrorStepStats = accStats(steadyAcc.errorSteps);
  const steadyLoadAngleStats = accStats(steadyAcc.loadAngleDeg);
  const steadyCurrentMagStats = accStats(steadyAcc.currentMag);
  const steadyCurrentErrorStats = accStats(steadyAcc.currentErrorMag);
  const steadyTorqueAvg = steadyTorqueCycleStats.mean;
  const steadyRequiredTorqueAvg = steadyRequiredCycleStats.mean;
  const avgSpeed = speedSum / (loops + 1);
  const currentRms = Math.sqrt(currentSqSum / ((loops + 1) * 2));
  const avgInputPower = inputPowerSum / (loops + 1);
  const copperLoss = currentRms * currentRms * resistance * 2;
  const driverLoss = currentRms * currentRms * driver.rdsTotal * 2;
  const junctionTemp = values.ambientTemp + driverLoss * driver.thermalRja;
  const targetFullStepsPerSecond = Math.abs(values.pps) / microsteps;
  const targetRpm = (targetFullStepsPerSecond / stepsPerRev) * 60;
  const requiredMotorTorque = Math.max(
    loadTorqueMotor + viscousMotor * Math.max(avgSpeed, Math.abs((targetRpm * TWO_PI) / 60)),
    Number.isFinite(steadyRequiredCycleStats.absMean) ? steadyRequiredCycleStats.absMean : 0,
    Number.isFinite(steadyRequiredCycleStats.rms) ? steadyRequiredCycleStats.rms : 0,
    avgRequiredTorqueAbs
  );
  // 正弦波マイクロステップ駆動で出せる低速トルクは T_hold/√2 × (I_limit/I_rated)。
  const availableLowSpeed = (values.holdingTorque / Math.SQRT2) * (currentLimit / Math.max(values.ratedCurrent, 0.1));
  const speedDerate = 1 / (1 + Math.pow(maxBemfRatio * 2.2, 2));
  const analyticAvailableTorque = availableLowSpeed * speedDerate;
  let availableSpeedTorque = analyticAvailableTorque;
  let availableTorqueSource = "概算（保持トルク/√2×電流比×BEMF減衰）";
  let torqueCurveTargetX = null;
  let torqueCurveTargetNm = null;
  let torqueCurveTargetExtrapolated = false;
  // 運転点の基準: 定常平均（成立時）か終端値（加速未完了・脱調時）か
  const operatingPointIsSteady = steadyReached && !missed
    && Number.isFinite(steadyRpmStats.mean) && Number.isFinite(steadyRequiredCycleStats.absMean);
  let torqueCurveCurrentX = null;
  let torqueCurveCurrentTorqueNm = null;
  let torqueCurveCurrentLimitNm = null;
  let torqueCurveCurrentExtrapolated = false;
  if (torqueCurve) {
    torqueCurveTargetX = getCurveTargetX(torqueCurve, values, { targetRpm });
    const targetLookup = lookupTorqueCurve(torqueCurve, torqueCurveTargetX);
    if (targetLookup && Number.isFinite(targetLookup.yNm)) {
      torqueCurveTargetNm = targetLookup.yNm;
      availableSpeedTorque = targetLookup.yNm;
      availableTorqueSource = `曲線@目標速度${targetLookup.extrapolated ? "（範囲外端点）" : ""}`;
      torqueCurveTargetExtrapolated = targetLookup.extrapolated;
      torqueCurveExtrapolated = torqueCurveExtrapolated || targetLookup.extrapolated;
    }

    // 運転点は最終時刻の瞬時状態ではなく、定常評価区間の平均で置く。
    // 終端瞬時値は計算時間の端数（リップル位相）で動くが、選定で見たいのは
    // 定常運転が曲線のどこに座るかであり、yはトルク余裕と同じ定常|必要トルク|平均を使う。
    // 加速未完了・脱調時は定常平均が運転点として意味を持たないため終端値へフォールバックする。
    if (operatingPointIsSteady) {
      const omegaSteady = (steadyRpmStats.mean * TWO_PI) / 60;
      torqueCurveCurrentX = getCurveRuntimeX(torqueCurve, omegaSteady, stepsPerRev, microsteps);
      torqueCurveCurrentTorqueNm = Math.abs(steadyRequiredCycleStats.absMean);
      const currentLookup = lookupTorqueCurve(torqueCurve, torqueCurveCurrentX);
      if (currentLookup && Number.isFinite(currentLookup.yNm)) {
        torqueCurveCurrentLimitNm = currentLookup.yNm;
        torqueCurveCurrentExtrapolated = currentLookup.extrapolated;
        torqueCurveExtrapolated = torqueCurveExtrapolated || currentLookup.extrapolated;
      }
    } else if (final && Number.isFinite(final.omega)) {
      torqueCurveCurrentX = getCurveRuntimeX(torqueCurve, final.omega, stepsPerRev, microsteps);
      torqueCurveCurrentTorqueNm = Math.abs((final.requiredTorqueAvg ?? final.torqueAvg ?? final.torque) || 0);
      const currentLookup = lookupTorqueCurve(torqueCurve, torqueCurveCurrentX);
      if (currentLookup && Number.isFinite(currentLookup.yNm)) {
        torqueCurveCurrentLimitNm = currentLookup.yNm;
        torqueCurveCurrentExtrapolated = currentLookup.extrapolated;
        torqueCurveExtrapolated = torqueCurveExtrapolated || currentLookup.extrapolated;
      }
    }
  }
  const torqueMargin = availableSpeedTorque / Math.max(0.001, requiredMotorTorque);
  const steadyTorqueMargin = availableSpeedTorque / Math.max(0.001, Math.max(
    Math.abs(steadyRequiredCycleStats.mean || 0),
    steadyRequiredCycleStats.absMean || 0,
    steadyRequiredStats.rms || 0
  ));

  return {
    values,
    driver,
    stepsPerRev,
    rotorTeeth,
    dt: actualDt,
    loops,
    samples,
    final,
    stats: {
      maxErrorSteps,
      maxLoadAngleDeg,
      maxCurrentError,
      maxBemfRatio,
      avgSignedTorque,
      avgTorque,
      torqueRms,
      avgRequiredTorqueSigned,
      avgRequiredTorqueAbs,
      steadyTorqueAvg,
      steadyRequiredTorqueAvg,
      steadyStartTime: steadyStart,
      steadyEndTime: steadyEnd,
      steadyReached,
      accelTimeToTarget,
      fullStepPpsForAverage,
      steadyMotorTorqueMean: steadyTorqueCycleStats.mean,
      steadyMotorTorqueAbsMean: steadyTorqueCycleStats.absMean,
      steadyMotorTorqueRms: steadyTorqueStats.rms,
      steadyMotorTorqueRippleRms: Math.sqrt(Math.max(0, steadyTorqueStats.rms * steadyTorqueStats.rms - steadyTorqueCycleStats.mean * steadyTorqueCycleStats.mean)),
      steadyRequiredTorqueMean: steadyRequiredCycleStats.mean,
      steadyRequiredTorqueAbsMean: steadyRequiredCycleStats.absMean,
      steadyRequiredTorqueRms: steadyRequiredStats.rms,
      steadyOutputTorqueMean: steadyOutputTorqueCycleStats.mean,
      steadyOutputTorqueAbsMean: steadyOutputTorqueCycleStats.absMean,
      torqueAverageWindowMs: torqueWindowSeconds * 1000,
      motionAverageWindowMs: motionWindowSeconds * 1000,
      speedAverageWindowMs: motionWindowSeconds * 1000,
      steadyRpmMean: steadyRpmStats.mean,
      steadyRpmAbsMean: steadyRpmStats.absMean,
      steadyRpmRms: steadyRpmStats.rippleRms,
      steadyRpmP2p: Number.isFinite(steadyRpmStats.max) && Number.isFinite(steadyRpmStats.min) ? steadyRpmStats.max - steadyRpmStats.min : NaN,
      steadySpeedErrorMean: steadySpeedErrorStats.mean,
      steadySpeedErrorAbsMean: steadySpeedErrorStats.absMean,
      steadySpeedErrorRms: steadySpeedErrorStats.rippleRms,
      steadySpeedErrorP2p: Number.isFinite(steadySpeedErrorStats.max) && Number.isFinite(steadySpeedErrorStats.min) ? steadySpeedErrorStats.max - steadySpeedErrorStats.min : NaN,
      steadyErrorStepsMean: steadyErrorStepStats.mean,
      steadyErrorStepsAbsMean: steadyErrorStepStats.absMean,
      steadyErrorStepsRms: steadyErrorStepStats.rippleRms,
      steadyErrorStepsP2p: Number.isFinite(steadyErrorStepStats.max) && Number.isFinite(steadyErrorStepStats.min) ? steadyErrorStepStats.max - steadyErrorStepStats.min : NaN,
      steadyLoadAngleMean: steadyLoadAngleStats.mean,
      steadyLoadAngleAbsMean: steadyLoadAngleStats.absMean,
      steadyLoadAngleRms: steadyLoadAngleStats.rippleRms,
      steadyLoadAngleP2p: Number.isFinite(steadyLoadAngleStats.max) && Number.isFinite(steadyLoadAngleStats.min) ? steadyLoadAngleStats.max - steadyLoadAngleStats.min : NaN,
      steadyCurrentMagMean: steadyCurrentMagStats.mean,
      steadyCurrentMagRms: steadyCurrentMagStats.rippleRms,
      steadyCurrentMagnitudeMean: steadyCurrentMagStats.mean,
      steadyCurrentMagnitudeRms: steadyCurrentMagStats.rippleRms,
      steadyCurrentErrorMean: steadyCurrentErrorStats.mean,
      steadyCurrentErrorAbsMean: steadyCurrentErrorStats.absMean,
      steadyCurrentErrorRms: steadyCurrentErrorStats.rms,
      torquePeak,
      currentRms,
      avgInputPower,
      copperLoss,
      driverLoss,
      junctionTemp,
      targetRpm,
      targetFullStepsPerSecond,
      requiredMotorTorque,
      availableLowSpeed,
      analyticAvailableTorque,
      availableSpeedTorque,
      speedDerate,
      torqueMargin,
      availableSpeedTorque,
      availableTorqueSource,
      steadyTorqueMargin,
      steadyMotorTorqueP2p: Number.isFinite(steadyTorqueStats.max) && Number.isFinite(steadyTorqueStats.min) ? steadyTorqueStats.max - steadyTorqueStats.min : NaN,
      steadyRequiredTorqueP2p: Number.isFinite(steadyRequiredStats.max) && Number.isFinite(steadyRequiredStats.min) ? steadyRequiredStats.max - steadyRequiredStats.min : NaN,
      totalInertia,
      reflectedInertia,
      missed,
      stepLoadRatio: requiredMotorTorque / Math.max(availableLowSpeed * speedDerate, 0.001),
      electricalTau,
      naturalOmega,
      solverProfile: solver.label,
      solverLimited,
      dtFloorApplied,
      requestedDt,
      rawDt,
      sampleTarget,
      sampleAutoRaised,
      samplesPerFullStep,
      smoothingWindow: fastDisplayWindow,
      motionSmoothingWindow,
      omegaClampCount,
      nonFiniteEvents,
      currentCap: iCap,
      torqueCurveUsed: Boolean(torqueCurve),
      torqueCurveClipApplied: Boolean(torqueCurve) && Boolean(state.clipTorqueWithCurve),
      torqueCurveLabel: torqueCurve?.label || "",
      torqueCurveTargetX,
      torqueCurveTargetNm,
      torqueCurveTargetExtrapolated,
      operatingPointIsSteady,
      steadyStationary,
      torqueCurveCurrentX,
      torqueCurveCurrentTorqueNm,
      torqueCurveCurrentLimitNm,
      torqueCurveCurrentExtrapolated,
      torqueCurveExtrapolated,
      torqueCurveRuntimeMinNm: Number.isFinite(torqueCurveRuntimeMinNm) ? torqueCurveRuntimeMinNm : null,
    },
  };
}

function averageSampleField(samples, key) {
  if (!samples?.length) return NaN;
  let sum = 0;
  let count = 0;
  samples.forEach((sample) => {
    const value = sample?.[key];
    if (Number.isFinite(value)) {
      sum += value;
      count += 1;
    }
  });
  return count ? sum / count : NaN;
}

function interpolateSampleValue(samples, key, t) {
  if (!samples?.length) return NaN;
  if (t <= samples[0].t) return samples[0][key];
  const last = samples[samples.length - 1];
  if (t >= last.t) return last[key];
  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1];
    const next = samples[i];
    if (t <= next.t) {
      const v0 = prev[key];
      const v1 = next[key];
      if (!Number.isFinite(v0) || !Number.isFinite(v1)) return Number.isFinite(v0) ? v0 : v1;
      const ratio = (t - prev.t) / Math.max(1e-12, next.t - prev.t);
      return v0 + (v1 - v0) * clamp(ratio, 0, 1);
    }
  }
  return last[key];
}

function timeWeightedStats(samples, key, start, end) {
  if (!samples?.length || !(end > start)) {
    return { mean: NaN, absMean: NaN, rms: NaN, rippleRms: NaN, min: NaN, max: NaN, duration: 0, count: 0 };
  }
  const firstT = samples[0].t;
  const lastT = samples[samples.length - 1].t;
  const t0 = Math.max(firstT, start);
  const t1 = Math.min(lastT, end);
  if (!(t1 > t0)) return { mean: NaN, absMean: NaN, rms: NaN, rippleRms: NaN, min: NaN, max: NaN, duration: 0, count: 0 };

  let signedArea = 0;
  let absArea = 0;
  let sqArea = 0;
  let min = Infinity;
  let max = -Infinity;
  let duration = 0;
  let count = 0;

  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1];
    const next = samples[i];
    const segStart = Math.max(prev.t, t0);
    const segEnd = Math.min(next.t, t1);
    if (!(segEnd > segStart)) continue;
    const vPrev = prev[key];
    const vNext = next[key];
    if (!Number.isFinite(vPrev) || !Number.isFinite(vNext)) continue;
    const denom = Math.max(1e-12, next.t - prev.t);
    const r0 = clamp((segStart - prev.t) / denom, 0, 1);
    const r1 = clamp((segEnd - prev.t) / denom, 0, 1);
    const va = vPrev + (vNext - vPrev) * r0;
    const vb = vPrev + (vNext - vPrev) * r1;
    const dt = segEnd - segStart;
    signedArea += ((va + vb) / 2) * dt;
    absArea += ((Math.abs(va) + Math.abs(vb)) / 2) * dt;
    sqArea += ((va * va + vb * vb) / 2) * dt;
    min = Math.min(min, va, vb);
    max = Math.max(max, va, vb);
    duration += dt;
    count += 1;
  }

  if (!(duration > 0) || !count) return { mean: NaN, absMean: NaN, rms: NaN, rippleRms: NaN, min: NaN, max: NaN, duration: 0, count: 0 };
  const mean = signedArea / duration;
  const meanSq = sqArea / duration;
  return {
    mean,
    absMean: absArea / duration,
    rms: Math.sqrt(Math.max(0, meanSq)),
    rippleRms: Math.sqrt(Math.max(0, meanSq - mean * mean)),
    min,
    max,
    duration,
    count,
  };
}

// 累積和(prefix sum)による移動統計。旧実装は各点で窓内を全走査する O(N·W) で、
// 10,000点 × 窓1,001点 × 26系列の条件で実測3秒超かかっていた。本実装は系列あたり O(N)。
// out で要求されたキーだけをサンプルへ書き込む:
//   avg: 移動平均 / abs: |x|の移動平均 / rms: 移動RMS(DC込み、熱等価用)
//   ripple: 移動リップルRMS = sqrt(mean(x²) − mean(x)²)。DC成分を除いた振動の大きさ。
function applyMovingStats(samples, sourceKey, windowSize, out) {
  const n = samples.length;
  if (!n) return;
  const half = Math.floor(Math.max(1, windowSize) / 2);
  const sum = new Float64Array(n + 1);
  const absSum = out.abs ? new Float64Array(n + 1) : null;
  const sqSum = (out.rms || out.ripple) ? new Float64Array(n + 1) : null;
  const cnt = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    const v = samples[i][sourceKey];
    const ok = Number.isFinite(v);
    sum[i + 1] = sum[i] + (ok ? v : 0);
    if (absSum) absSum[i + 1] = absSum[i] + (ok ? Math.abs(v) : 0);
    if (sqSum) sqSum[i + 1] = sqSum[i] + (ok ? v * v : 0);
    cnt[i + 1] = cnt[i] + (ok ? 1 : 0);
  }
  for (let i = 0; i < n; i += 1) {
    const a = Math.max(0, i - half);
    const b = Math.min(n - 1, i + half);
    const count = cnt[b + 1] - cnt[a];
    const fallback = Number.isFinite(samples[i][sourceKey]) ? samples[i][sourceKey] : NaN;
    if (!count) {
      if (out.avg) samples[i][out.avg] = fallback;
      if (out.abs) samples[i][out.abs] = Math.abs(fallback || 0);
      if (out.rms) samples[i][out.rms] = Math.abs(fallback || 0);
      if (out.ripple) samples[i][out.ripple] = 0;
      continue;
    }
    const mean = (sum[b + 1] - sum[a]) / count;
    if (out.avg) samples[i][out.avg] = mean;
    if (out.abs) samples[i][out.abs] = (absSum[b + 1] - absSum[a]) / count;
    if (out.rms || out.ripple) {
      const meanSq = (sqSum[b + 1] - sqSum[a]) / count;
      if (out.rms) samples[i][out.rms] = Math.sqrt(Math.max(0, meanSq));
      if (out.ripple) samples[i][out.ripple] = Math.sqrt(Math.max(0, meanSq - mean * mean));
    }
  }
}

function applyMovingAverage(samples, sourceKey, targetKey, windowSize) {
  applyMovingStats(samples, sourceKey, windowSize, { avg: targetKey });
}

function passiveLoadTorque(omega, driveTorque, loadTorque, fallbackSign) {
  if (!Number.isFinite(loadTorque) || loadTorque <= 0) return 0;
  const speedEps = 1e-5;
  if (Math.abs(omega) > speedEps) return loadTorque * Math.sign(omega);
  if (Math.abs(driveTorque) <= loadTorque) return driveTorque;
  const sign = Math.sign(driveTorque) || fallbackSign || 1;
  return loadTorque * sign;
}

function stepMechanical(theta, omega, torqueNoViscous, viscous, inertia, dt, omegaCap) {
  const safeInertia = Math.max(1e-12, inertia);
  const safeViscous = Math.max(0, viscous);
  let nextTheta = theta;
  let nextOmega = omega;

  if (safeViscous > 1e-12) {
    const beta = safeViscous / safeInertia;
    const betaDt = clamp(beta * dt, 0, 80);
    const expTerm = Math.exp(-betaDt);
    const omegaSteady = torqueNoViscous / safeViscous;
    nextOmega = omegaSteady + (omega - omegaSteady) * expTerm;
    nextTheta = theta + omegaSteady * dt + ((omega - omegaSteady) * (1 - expTerm)) / beta;
  } else {
    const alpha = torqueNoViscous / safeInertia;
    nextOmega = omega + alpha * dt;
    nextTheta = theta + omega * dt + 0.5 * alpha * dt * dt;
  }

  const unclampedOmega = nextOmega;
  nextOmega = clamp(finiteOr(nextOmega, 0), -omegaCap, omegaCap);
  if (!Number.isFinite(nextTheta)) nextTheta = theta + nextOmega * dt;
  if (nextOmega !== unclampedOmega) nextTheta = theta + nextOmega * dt;

  return {
    theta: nextTheta,
    omega: nextOmega,
    clamped: nextOmega !== unclampedOmega,
  };
}

function stepCurrent(i, target, bemf, resistance, inductance, values, driver, control, dt, iCap) {
  const error = target - i;
  const vDrop = Math.abs(i) * driver.rdsTotal;
  const bus = Math.max(0.2, values.supplyVoltage * control.voltageUtil - vDrop);
  const desiredDiDt = error * control.bandwidth;
  const maxRise = (bus - resistance * i - bemf) / inductance;
  const maxFall = (-bus * control.decayFactor - resistance * i - bemf) / inductance;
  const lower = Math.min(maxFall, maxRise);
  const upper = Math.max(maxFall, maxRise);
  let diDt = clamp(finiteOr(desiredDiDt, 0), finiteOr(lower, -1e6), finiteOr(upper, 1e6));

  if (/StealthChop/i.test(values.driverMode)) {
    const speedStress = Math.abs(bemf) / Math.max(1, values.supplyVoltage);
    diDt *= clamp(1 - speedStress * 0.35, 0.45, 1);
  }

  let next = i + diDt * dt;
  // チョッパ平均電流モデルなので、目標に向かう方向の数値オーバーシュートは目標値で止める。
  if (error * diDt > 0 && Math.abs(diDt * dt) > Math.abs(error)) {
    next = target;
  }

  // 実チョッパの電流制限を平均値モデルとして表現する。異常条件でも電流を有限範囲へ保持する。
  return clamp(finiteOr(next, target), -iCap, iCap);
}

function estimateInputPower(ia, ib, resistance, supplyVoltage, control, driver) {
  const phaseCopper = (ia * ia + ib * ib) * resistance;
  const bridgeLoss = (ia * ia + ib * ib) * driver.rdsTotal;
  const controlOverhead = supplyVoltage * (0.01 + 0.012 * control.driverQuality);
  return Math.max(0, phaseCopper + bridgeLoss + controlOverhead);
}

function parsePointNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  const parsed = parseUserNumber(value);
  return parsed.valid ? parsed.value : NaN;
}

function normalizeUnitText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[μµ]/g, "u")
    .replace(/[·･・]/g, "")
    .replace(/[\s_\-]/g, "")
    .replace(/⁻¹/g, "-1")
    .replace(/−/g, "-");
}

function inferCurveXKind(label, unit) {
  const text = normalizeUnitText(`${label || ""} ${unit || ""}`);
  if (/rpm|min-1|r\/min|rev\/min|回転数/.test(text)) return "rpm";
  if (/pps|pulse|pulses\/s|step\/s|steps\/s|hz|パルス|pulserate|kpulse/.test(text)) return "pps";
  return "pps";
}

function hasFullStepContext(text) {
  const value = String(text || "");
  return /フルステップ|full\s*-?\s*step|fullstep|2相励磁|2\s*-?\s*phase\s+excitation|exciting\s*mode\s*:?\s*2\s*phase/i.test(value);
}

function hasInputStepContext(text) {
  const value = String(text || "");
  return /micro\s*-?\s*step|マイクロステップ|STEP入力|input\s*step/i.test(value);
}

function inferCurveRateBasis(contextText, fallback = "full_step_pps") {
  if (hasInputStepContext(contextText)) return "input_step_pps";
  if (hasFullStepContext(contextText)) return "full_step_pps";
  return fallback;
}

function pulseRateUnitScale(unit) {
  const text = normalizeUnitText(unit);
  if (/kpulse\/s|kpulses\/s|kpps|khz|kilopulse/.test(text)) return 1000;
  if (/mpulse\/s|mpps|mhz|megapulse/.test(text)) return 1000000;
  return 1;
}

function rpmUnitScale(unit) {
  const text = normalizeUnitText(unit);
  if (/krpm|kmin-1/.test(text)) return 1000;
  return 1;
}

function torqueUnitScale(unit) {
  const text = normalizeUnitText(unit);
  if (/mnm|millinewton/.test(text)) return 0.001;
  if (/ncm|newtoncm/.test(text)) return 0.01;
  if (/kgfcm/.test(text)) return 0.0980665;
  if (/ozin|ozinch|ounceinch/.test(text)) return 0.00706155;
  return 1;
}

function getCurveRawPoints(curve) {
  if (Array.isArray(curve?.approx_points)) return curve.approx_points;
  if (Array.isArray(curve?.points)) return curve.points;
  if (Array.isArray(curve?.data)) return curve.data;
  return [];
}

function pickTorqueCurvesFirst(curves) {
  const scored = curves.map((curve, index) => {
    const label = String(curve.label || curve.legend_text || curve.id || "");
    const text = normalizeUnitText(label);
    let score = 0;
    if (/torque|トルク|脱出|pullout|pull-out|保持/.test(text)) score += 10;
    if (curve.visible === true) score += 3;
    if (curve.visible === false) score -= 2;
    if (getCurveRawPoints(curve).length >= 2) score += 2;
    return { curve, index, score };
  });
  return scored.sort((a, b) => b.score - a.score || a.index - b.index).map((item) => item.curve);
}

function makeTorqueCurve({
  id,
  label,
  xLabel,
  xUnit,
  yLabel,
  yUnit,
  points,
  source,
  confidence,
  warnings = [],
  xAxisScale = "linear",
  curveMeta = {},
  rateBasis = "full_step_pps",
  rateBasisNote = "",
}) {
  const sourceXUnit = xUnit || "pps";
  const sourceYUnit = yUnit || "N m";
  const xKind = inferCurveXKind(xLabel, sourceXUnit);
  const xScale = xKind === "rpm" ? rpmUnitScale(sourceXUnit) : pulseRateUnitScale(sourceXUnit);
  const yScale = torqueUnitScale(sourceYUnit);
  const clean = points
    .map((point) => ({
      x: parsePointNumber(point.x) * xScale,
      yNm: parsePointNumber(point.y) * yScale,
      sourceX: parsePointNumber(point.x),
      sourceY: parsePointNumber(point.y),
      confidence: Number.isFinite(Number(point.confidence)) ? Number(point.confidence) : confidence,
    }))
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.yNm) && point.x >= 0 && point.yNm >= 0)
    .sort((a, b) => a.x - b.x);

  const unique = [];
  clean.forEach((point) => {
    const last = unique[unique.length - 1];
    if (last && Math.abs(last.x - point.x) < Math.max(1e-12, Math.abs(point.x) * 1e-12)) {
      last.yNm = (last.yNm + point.yNm) / 2;
      last.confidence = Math.min(last.confidence ?? 1, point.confidence ?? 1);
    } else {
      unique.push(point);
    }
  });

  if (unique.length < 2) {
    throw new Error("曲線には少なくとも2点の有効なアンカーが必要です。");
  }

  const curveId = String(id || label || `curve_${Date.now()}`).replace(/\s+/g, "_");
  const localWarnings = [...warnings];
  if (!normalizeUnitText(xUnit)) localWarnings.push("x軸単位が空なのでPPS扱いにしました。");
  if (!normalizeUnitText(yUnit)) localWarnings.push("y軸単位が空なのでN m扱いにしました。");
  if (xScale !== 1) localWarnings.push(`${sourceXUnit}を内部計算用に${xKind === "rpm" ? "rpm" : "pps"}へ換算しました。`);
  if (source === "graph_workbench_csv" && normalizeUnitText(xUnit) === "kpulse/s") {
    localWarnings.push("Graph Workbench CSVは軸メタデータを含まないため、x列をkpulse/sとして扱っています。単位が違う場合はJSONプロジェクトを読み込むか、CSV列名をpps/rpmにしてください。");
  }
  const isLikelyTorque = /torque|トルク|脱出|pullout|pull-out|保持/.test(normalizeUnitText(`${label || ""} ${yLabel || ""}`));
  if (!isLikelyTorque) {
    localWarnings.push("曲線名からトルク曲線と断定できません。電流曲線などを選んでいないか確認してください。");
  }
  const cleanRateBasis = rateBasis === "input_step_pps" ? "input_step_pps" : "full_step_pps";
  if (xKind === "pps" && cleanRateBasis === "full_step_pps") {
    localWarnings.push(rateBasisNote || "この曲線はフルステップ相当PPSとして参照します。マイクロステップ時はPPS/microstepsで換算します。");
  }

  return {
    id: curveId,
    label: label || curveId,
    xLabel: xLabel || "Pulse rate",
    xUnit: xKind === "rpm" ? "rpm" : "pps",
    sourceXUnit,
    xDisplayUnit: sourceXUnit || (xKind === "rpm" ? "rpm" : "pps"),
    xDisplayDivisor: xScale || 1,
    yLabel: yLabel || "Torque",
    yUnit: "N m",
    sourceYUnit,
    xKind,
    rateBasis: cleanRateBasis,
    rateBasisNote,
    xAxisScale: /log/.test(String(xAxisScale || "")) ? "log10" : "linear",
    points: unique,
    source,
    confidence: Number.isFinite(Number(confidence)) ? Number(confidence) : null,
    warnings: Array.from(new Set(localWarnings.filter(Boolean))),
    meta: curveMeta,
  };
}

function getGraphWorkbenchPayload(data) {
  if (!data || typeof data !== "object") return null;
  if (Array.isArray(data.curves)) {
    return {
      graphMeta: data.graph || {},
      axes: data.axes || {},
      curves: data.curves,
      warnings: Array.isArray(data.warnings) ? data.warnings.map(String) : [],
      assumptions: data.extraction_assumptions || {},
      source: "json",
    };
  }
  if (data.graph && (Array.isArray(data.graph.curves) || Array.isArray(data.edited_curves))) {
    const projectGraph = data.graph || {};
    return {
      graphMeta: projectGraph.graph || data.graph || {},
      axes: projectGraph.axes || {},
      curves: Array.isArray(data.edited_curves) && data.edited_curves.length ? data.edited_curves : projectGraph.curves,
      warnings: [
        ...(Array.isArray(projectGraph.warnings) ? projectGraph.warnings.map(String) : []),
        ...(Array.isArray(data.warnings) ? data.warnings.map(String) : []),
      ],
      assumptions: projectGraph.extraction_assumptions || {},
      source: "graph_workbench_project",
    };
  }
  return null;
}

// 曲線の測定条件（電圧・電流）を、明示キーまたはタイトル/凡例/注記の文脈から拾う。
// 文脈からの抽出は推定フラグを立て、警告文の語調を変える。
function extractCurveConditions(explicit, contextText) {
  const out = { voltage: null, current: null, estimated: false };
  if (explicit && typeof explicit === "object") {
    if (Number.isFinite(Number(explicit.voltage_v))) out.voltage = Number(explicit.voltage_v);
    if (Number.isFinite(Number(explicit.current_a))) out.current = Number(explicit.current_a);
  }
  const text = String(contextText || "");
  if (out.voltage === null) {
    const m = text.match(/(\d{1,3}(?:\.\d)?)\s*V(?:DC)?\b/i);
    if (m) { out.voltage = Number(m[1]); out.estimated = true; }
  }
  if (out.current === null) {
    const m = text.match(/(\d(?:\.\d{1,2})?)\s*A(?:\/(?:phase|相))?\b/i);
    if (m) { out.current = Number(m[1]); out.estimated = true; }
  }
  return out;
}

function parseTorqueCurveJson(text) {
  const raw = typeof text === "string" ? JSON.parse(text) : text;
  const data = Array.isArray(raw) ? { curves: raw } : raw;
  const payload = getGraphWorkbenchPayload(data);
  if (!payload || !Array.isArray(payload.curves)) {
    throw new Error("JSON内に curves[] / graph.curves / edited_curves が見つかりません。");
  }
  const axes = payload.axes || {};
  const xAxis = axes.x || {};
  const warnings = payload.warnings || [];
  const assumptionWarnings = [];
  const assumptions = payload.assumptions || {};
  if (assumptions.source_is_log_x || assumptions.source_is_log_y || /log/.test(String(xAxis.scale || ""))) {
    assumptionWarnings.push("元グラフがlog軸のため、x方向はlog10補間で扱います。入力点そのものは実値です。");
  }
  if (assumptions.points_are_anchors_not_dense_data) {
    assumptionWarnings.push("入力点はアンカーとして扱い、曲線間で点を入れ替えません。");
  }

  const parseWarnings = [];
  const ordered = pickTorqueCurvesFirst(payload.curves);
  const curves = [];
  ordered.forEach((curve, index) => {
    const points = getCurveRawPoints(curve);
    if (!points.length) {
      parseWarnings.push(`${curve.label || curve.id || `curve_${index + 1}`} は点列が空なのでスキップしました。`);
      return;
    }
    const yAxis = curve.y_axis === "y2" ? axes.y2 || {} : axes.y || {};
    const contextText = [payload.graphMeta?.title, payload.graphMeta?.description, curve.label, curve.legend_text, curve.notes, curve.line_type, ...(warnings || [])].filter(Boolean).join(" ");
    const rateBasis = inferCurveRateBasis(contextText, "full_step_pps");
    const rateBasisNote = rateBasis === "full_step_pps"
      ? (hasFullStepContext(contextText)
        ? "JSON内のtitle/description/notesからフルステップ条件と判断しました。"
        : "PPS基準が明示されていないため、カタログ速度-トルク曲線としてフルステップ相当PPS扱いにしました。実測ログやマイクロステップSTEP入力PPSの曲線なら、PPS基準セレクトを変更してください。")
      : "JSON内の文脈から現在のSTEP入力PPSとして扱います。";
    try {
      const conditions = extractCurveConditions(curve.conditions || payload.conditions, contextText);
      curves.push(Object.assign(makeTorqueCurve({
        id: curve.id || `curve_${index + 1}`,
        label: curve.label || curve.legend_text || curve.id || `curve_${index + 1}`,
        xLabel: xAxis.label,
        xUnit: xAxis.unit,
        yLabel: yAxis.label,
        yUnit: yAxis.unit,
        points,
        source: payload.source,
        confidence: Number.isFinite(Number(curve.confidence)) ? Number(curve.confidence) : Number(payload.graphMeta?.confidence),
        warnings: [...warnings, ...assumptionWarnings, ...parseWarnings].filter(Boolean),
        xAxisScale: xAxis.scale || (assumptions.source_is_log_x ? "log10" : "linear"),
        curveMeta: { visible: curve.visible, lineType: curve.line_type, graphTitle: payload.graphMeta?.title },
        rateBasis,
        rateBasisNote,
      }), {
        measuredVoltage: conditions.voltage,
        measuredCurrent: conditions.current,
        conditionsEstimated: conditions.estimated,
      }));
    } catch (error) {
      parseWarnings.push(`${curve.label || curve.id || `curve_${index + 1}`} は読み込めませんでした: ${error.message || error}`);
    }
  });
  if (!curves.length) throw new Error(parseWarnings[0] || "有効な曲線点列が見つかりません。");
  curves.forEach((curve) => {
    curve.warnings = Array.from(new Set([...(curve.warnings || []), ...parseWarnings].filter(Boolean)));
  });
  return curves;
}

function detectDelimiter(line) {
  const candidates = [",", "\t", ";"];
  return candidates
    .map((delimiter) => ({ delimiter, count: (line.match(new RegExp(delimiter === "\t" ? "\\t" : delimiter, "g")) || []).length }))
    .sort((a, b) => b.count - a.count)[0].delimiter;
}

function splitDelimitedLine(line, delimiter) {
  const cells = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (ch === delimiter && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function findColumnIndex(headers, patterns, fallback) {
  const normalized = headers.map(normalizeUnitText);
  for (const pattern of patterns) {
    const index = normalized.findIndex((header) => header.includes(pattern));
    if (index >= 0) return index;
  }
  return fallback;
}

function parseTorqueCurveCsv(text) {
  const lines = String(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  if (lines.length < 2) throw new Error("CSVには2行以上のデータが必要です。");

  const delimiter = detectDelimiter(lines[0]);
  const first = splitDelimitedLine(lines[0], delimiter);
  const firstHasHeader = first.some((cell) => !parseUserNumber(cell).valid);
  const headers = firstHasHeader ? first : ["pps", "torque_nm", "label"];
  const normalizedHeaders = headers.map(normalizeUnitText);
  const isGraphWorkbenchCsv = normalizedHeaders.includes("curveid") || normalizedHeaders.includes("curve_id") || normalizedHeaders.includes("curvelabel") || normalizedHeaders.includes("curve_label");
  const rows = (firstHasHeader ? lines.slice(1) : lines).map((line) => splitDelimitedLine(line, delimiter));

  const exactHeader = (names) => {
    for (const name of names) {
      const index = normalizedHeaders.indexOf(name);
      if (index >= 0) return index;
    }
    return -1;
  };
  const xIndex = isGraphWorkbenchCsv
    ? (exactHeader(["x"]) >= 0 ? exactHeader(["x"]) : findColumnIndex(headers, ["pps", "pulserate", "pulse", "rpm"], 3))
    : findColumnIndex(headers, ["pps", "pulserate", "pulse", "steps", "step", "rpm", "speed", "hz", "x"], 0);
  const yIndex = isGraphWorkbenchCsv
    ? (exactHeader(["y"]) >= 0 ? exactHeader(["y"]) : findColumnIndex(headers, ["torquenm", "torque", "mnm", "ncm", "kgfcm", "ozin"], 4))
    : findColumnIndex(headers, ["torquenm", "torque", "mnm", "ncm", "kgfcm", "ozin", "y"], 1);
  const idIndex = exactHeader(["curveid", "curve_id", "id"]);
  const labelIndex = exactHeader(["curvelabel", "curve_label", "label", "legend", "name"]);
  const effectiveLabelIndex = labelIndex >= 0 ? labelIndex : (isGraphWorkbenchCsv ? 1 : 2);
  const yAxisIndex = exactHeader(["yaxis", "y_axis"]);
  const confidenceIndex = exactHeader(["confidence", "conf"]);

  const xHeader = headers[xIndex] || (isGraphWorkbenchCsv ? "x" : "pps");
  const yHeader = headers[yIndex] || (isGraphWorkbenchCsv ? "y" : "torque_nm");
  const xHeaderKind = inferCurveXKind(xHeader, xHeader);
  const graphWorkbenchDefaultKpulse = isGraphWorkbenchCsv && normalizeUnitText(xHeader) === "x";
  const xUnit = graphWorkbenchDefaultKpulse ? "kpulse/s" : xHeaderKind === "rpm" ? "rpm" : "pps";
  const yUnit = /mnm/i.test(yHeader) ? "mN m" : /ncm/i.test(yHeader) ? "N cm" : /kgfcm/i.test(yHeader) ? "kgf cm" : /oz/i.test(yHeader) ? "oz in" : "N m";

  const groups = new Map();
  rows.forEach((row) => {
    const id = idIndex >= 0 ? row[idIndex] : "";
    const label = row[effectiveLabelIndex] || id || "csv_curve";
    const key = id || label;
    if (!groups.has(key)) {
      groups.set(key, { id, label, yAxis: yAxisIndex >= 0 ? row[yAxisIndex] : "", points: [] });
    }
    const confidence = confidenceIndex >= 0 ? parsePointNumber(row[confidenceIndex]) : 0.7;
    groups.get(key).points.push({ x: row[xIndex], y: row[yIndex], confidence: Number.isFinite(confidence) ? confidence : 0.7 });
  });

  const curves = [];
  const warnings = [];
  Array.from(groups.values()).forEach((group, index) => {
    if (group.yAxis && !/^y\d*$/i.test(group.yAxis)) {
      warnings.push(`${group.label} のy_axis=${group.yAxis}は未確認です。`);
    }
    try {
      const csvContextText = `${xHeader} ${yHeader} ${group.label || ""} ${group.id || ""}`;
      const csvRateBasis = graphWorkbenchDefaultKpulse ? "full_step_pps" : inferCurveRateBasis(csvContextText, "full_step_pps");
      const csvRateBasisNote = graphWorkbenchDefaultKpulse
        ? "Graph Workbench CSVはカタログ速度-トルク曲線として、既定でフルステップ相当PPS扱いにしています。必要ならPPS基準セレクトで変更してください。"
        : csvRateBasis === "full_step_pps"
          ? (hasFullStepContext(csvContextText)
            ? "CSVヘッダ/ラベルからフルステップ条件と判断しました。"
            : "PPS基準が明示されていないため、カタログ速度-トルク曲線としてフルステップ相当PPS扱いにしました。実測ログやマイクロステップSTEP入力PPSの曲線なら、PPS基準セレクトを変更してください。")
          : "CSVヘッダ/ラベルから現在のSTEP入力PPSとして扱います。";
      curves.push(makeTorqueCurve({
        id: group.id || `${group.label || "csv_curve"}_${index + 1}`,
        label: group.label || `CSV curve ${index + 1}`,
        xLabel: graphWorkbenchDefaultKpulse ? "パルスレイト" : xHeader,
        xUnit,
        yLabel: /torque|トルク|脱出/i.test(group.label) ? "トルク" : yHeader,
        yUnit,
        points: group.points,
        source: isGraphWorkbenchCsv ? "graph_workbench_csv" : "csv",
        confidence: 0.7,
        warnings,
        xAxisScale: graphWorkbenchDefaultKpulse ? "log10" : "linear",
        rateBasis: csvRateBasis,
        rateBasisNote: csvRateBasisNote,
      }));
    } catch (error) {
      warnings.push(`${group.label || `CSV curve ${index + 1}`} は読み込めませんでした: ${error.message || error}`);
    }
  });
  const ordered = curves.sort((a, b) => {
    const at = /torque|トルク|脱出|pullout/.test(normalizeUnitText(a.label)) ? 0 : 1;
    const bt = /torque|トルク|脱出|pullout/.test(normalizeUnitText(b.label)) ? 0 : 1;
    return at - bt;
  });
  if (!ordered.length) throw new Error(warnings[0] || "CSVから有効な曲線を読み込めませんでした。");
  ordered.forEach((curve) => {
    curve.warnings = Array.from(new Set([...(curve.warnings || []), ...warnings].filter(Boolean)));
  });
  return ordered;
}

function parseTorqueCurveText(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) throw new Error("入力が空です。");
  return trimmed.startsWith("{") || trimmed.startsWith("[")
    ? parseTorqueCurveJson(trimmed)
    : parseTorqueCurveCsv(trimmed);
}

function parseNumberAndUnit(raw) {
  const text = String(raw ?? "").trim();
  const match = text.match(/[-+]?(?:\d[\d,]*(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/i);
  if (!match) return { valid: false, value: NaN, unit: text };
  const parsed = parseUserNumber(match[0]);
  if (!parsed.valid) return { valid: false, value: NaN, unit: text.replace(match[0], "").trim() };
  return { valid: true, value: parsed.value, unit: text.replace(match[0], "").trim() };
}

function inferManualPointXAxis(header, rawUnit) {
  const text = `${header || ""} ${rawUnit || ""}`;
  const normalized = normalizeUnitText(text);
  if (/rpm|min-1|r\/min|rev\/min|回転/.test(normalized)) {
    return { basis: "rpm", scale: rpmUnitScale(text), label: "rpm" };
  }
  if (hasInputStepContext(text) || /input[_\s-]*pps|input[_\s-]*kpps|step入力|stepin/.test(normalized)) {
    return { basis: "input_step_pps", scale: pulseRateUnitScale(text), label: "STEP入力PPS" };
  }
  if (hasFullStepContext(text) || /full[_\s-]*pps|full[_\s-]*kpps|fullstep|fspps|fsp/.test(normalized)) {
    return { basis: "full_step_pps", scale: pulseRateUnitScale(text), label: "フルステップ相当PPS" };
  }
  if (/kpps|kpulse|pps|pulse|pulses\/s|step\/s|steps\/s|hz|パルス/.test(normalized)) {
    return { basis: "full_step_pps", scale: pulseRateUnitScale(text), label: "フルステップ相当PPS" };
  }
  return { basis: "chart", scale: 1, label: "グラフ横軸" };
}

function parseManualOperatingPoints(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return { points: [], warnings: [] };
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  if (!lines.length) return { points: [], warnings: [] };

  const delimiter = detectDelimiter(lines[0]);
  const first = splitDelimitedLine(lines[0], delimiter);
  const firstX = parseNumberAndUnit(first[0]);
  const firstY = parseNumberAndUnit(first[1]);
  const firstHasHeader = !firstX.valid || !firstY.valid;
  const headers = firstHasHeader ? first : ["x", "torque_nm", "label"];
  const normalizedHeaders = headers.map(normalizeUnitText);
  const rows = (firstHasHeader ? lines.slice(1) : lines).map((line) => splitDelimitedLine(line, delimiter));

  const exactHeader = (names) => {
    for (const name of names) {
      const index = normalizedHeaders.indexOf(name);
      if (index >= 0) return index;
    }
    return -1;
  };
  const xIndex = findColumnIndex(headers, ["rpm", "kpps", "pps", "pulse", "step", "speed", "x"], 0);
  const yIndex = findColumnIndex(headers, ["torquenm", "torque", "mnm", "ncm", "kgfcm", "ozin", "y"], 1);
  const labelIndex = exactHeader(["label", "name", "memo", "note", "id"]);
  const points = [];
  const warnings = [];

  rows.forEach((row, index) => {
    const rawX = row[xIndex] ?? "";
    const rawY = row[yIndex] ?? "";
    const parsedX = parseNumberAndUnit(rawX);
    const parsedY = parseNumberAndUnit(rawY);
    if (!parsedX.valid || !parsedY.valid) {
      warnings.push(`${index + 1}行目の手動点を読めませんでした。`);
      return;
    }
    const xAxis = inferManualPointXAxis(headers[xIndex], parsedX.unit);
    const yUnitText = `${headers[yIndex] || ""} ${parsedY.unit || ""}`;
    const yNm = parsedY.value * torqueUnitScale(yUnitText);
    const x = parsedX.value * xAxis.scale;
    if (!Number.isFinite(x) || !Number.isFinite(yNm) || x < 0 || yNm < 0) {
      warnings.push(`${index + 1}行目の手動点は負値または不正値のためスキップしました。`);
      return;
    }
    const label = labelIndex >= 0 ? row[labelIndex] : row[2];
    points.push({
      x,
      yNm,
      label: String(label || `手動${points.length + 1}`).trim(),
      basis: xAxis.basis,
      basisLabel: xAxis.label,
      sourceX: parsedX.value,
      sourceY: parsedY.value,
    });
  });

  return { points, warnings };
}

function loadManualOperatingPointsFromText(text) {
  const parsed = parseManualOperatingPoints(text);
  state.manualOperatingPointsText = String(text || "");
  state.manualOperatingPoints = parsed.points;
  state.manualOperatingPointWarnings = parsed.warnings;
  renderManualOperatingPointStatus();
  renderTorqueCurveChart(state.lastResult);
}

function renderManualOperatingPointStatus() {
  if (!elements.manualOperatingPointStatus) return;
  const count = state.manualOperatingPoints.length;
  const warnings = state.manualOperatingPointWarnings || [];
  if (!state.manualOperatingPointsText.trim()) {
    elements.manualOperatingPointStatus.className = "curve-status";
    elements.manualOperatingPointStatus.innerHTML = `手動点は未入力です。x列は現在のグラフ横軸として扱います。<code>rpm</code>、<code>full_pps</code>、<code>input_pps</code>、<code>kpps</code> も使えます。`;
    return;
  }
  elements.manualOperatingPointStatus.className = warnings.length ? "curve-status warn" : "curve-status active";
  elements.manualOperatingPointStatus.innerHTML = [
    `<b>手動点: ${count}点</b>`,
    count ? `<span>${state.manualOperatingPoints.map((point) => `${escapeHtml(point.label)}: ${escapeHtml(point.basisLabel)}`).join(" / ")}</span>` : "",
    warnings.length ? `<span class="status-warning">注意: ${escapeHtml(warnings[0])}</span>` : "",
  ].filter(Boolean).join("");
}

function manualOperatingPointToChartPoint(point, curve, result) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.yNm) || !result?.values) return null;
  const values = result.values;
  const stepsPerRev = Number.isFinite(result.stepsPerRev) ? result.stepsPerRev : stepsPerRevFor(values);
  const microsteps = Math.max(1, Number(values.microsteps) || 1);
  let x;
  if (point.basis === "chart") {
    x = curve ? curveInternalXFromDisplay(curve, point.x) : point.x;
  } else {
    let fullStepPps;
    let motorRpm;
    if (point.basis === "rpm") {
      motorRpm = point.x;
      fullStepPps = (motorRpm / 60) * stepsPerRev;
    } else if (point.basis === "input_step_pps") {
      fullStepPps = point.x / microsteps;
      motorRpm = (fullStepPps / stepsPerRev) * 60;
    } else {
      fullStepPps = point.x;
      motorRpm = (fullStepPps / stepsPerRev) * 60;
    }
    if (curve?.xKind === "rpm") {
      x = motorRpm;
    } else if (curve) {
      x = getEffectiveCurveRateBasis(curve) === "full_step_pps" ? fullStepPps : fullStepPps * microsteps;
    } else {
      x = fullStepPps / 1000;
    }
  }
  if (!Number.isFinite(x) || !Number.isFinite(point.yNm)) return null;
  if (curve?.xAxisScale === "log10" && x <= 0) return null;
  return { x, y: point.yNm, label: point.label || "手動", source: point };
}

function buildManualTorquePoints(curve, result) {
  if (!state.manualOperatingPoints.length || !result) return [];
  return state.manualOperatingPoints
    .map((point) => manualOperatingPointToChartPoint(point, curve, result))
    .filter(Boolean);
}

function getSelectedTorqueCurve() {
  if (!state.selectedTorqueCurveId) return null;
  return state.torqueCurves.find((curve) => curve.id === state.selectedTorqueCurveId) || null;
}

function refreshTorqueCurveSelect() {
  if (!elements.torqueCurveSelect) return;
  const options = [["", "未使用"]].concat(
    state.torqueCurves.map((curve) => [curve.id, `${curve.label} (${curve.xUnit} → N·m, ${curve.points.length} pts)`])
  );
  fillOptions(elements.torqueCurveSelect, options);
  elements.torqueCurveSelect.value = state.selectedTorqueCurveId || "";
  elements.torqueCurveSelect.disabled = state.torqueCurves.length === 0;
}

function loadTorqueCurveFromText(text) {
  try {
    const curves = parseTorqueCurveText(text);
    state.torqueCurves = curves;
    state.selectedTorqueCurveId = curves[0]?.id || "";
    state.torqueCurveWarnings = curves.flatMap((curve) => curve.warnings || []);
    refreshTorqueCurveSelect();
    resetChartZoom();
    runAll();
  } catch (error) {
    state.torqueCurves = [];
    state.selectedTorqueCurveId = "";
    state.torqueCurveWarnings = [error.message || String(error)];
    refreshTorqueCurveSelect();
    renderTorqueCurveStatus();
    renderTorqueCurveChart();
  }
}

function lookupTorqueCurve(curve, x) {
  if (!curve || !curve.points?.length || !Number.isFinite(x)) return null;
  const points = curve.points;
  const value = Math.max(0, x);
  if (value <= points[0].x) return { yNm: points[0].yNm, extrapolated: value < points[0].x, x: value };
  const last = points[points.length - 1];
  if (value >= last.x) return { yNm: last.yNm, extrapolated: value > last.x, x: value };
  for (let i = 1; i < points.length; i += 1) {
    const lo = points[i - 1];
    const hi = points[i];
    if (value >= lo.x && value <= hi.x) {
      let ratio = (value - lo.x) / Math.max(1e-12, hi.x - lo.x);
      if (curve.xAxisScale === "log10" && value > 0 && lo.x > 0 && hi.x > 0) {
        ratio = (Math.log10(value) - Math.log10(lo.x)) / Math.max(1e-12, Math.log10(hi.x) - Math.log10(lo.x));
      }
      return { yNm: lo.yNm + (hi.yNm - lo.yNm) * ratio, extrapolated: false, x: value };
    }
  }
  return { yNm: last.yNm, extrapolated: true, x: value };
}

function getEffectiveCurveRateBasis(curve) {
  if (!curve || curve.xKind === "rpm") return "rpm";
  if (state.curveRateBasis === "full_step_pps" || state.curveRateBasis === "input_step_pps") return state.curveRateBasis;
  return curve.rateBasis || "full_step_pps";
}

function formatCurveRateBasis(curve) {
  const basis = getEffectiveCurveRateBasis(curve);
  if (basis === "rpm") return "rpm軸";
  if (basis === "full_step_pps") return "フルステップ相当PPS";
  return "現在のSTEP入力PPS";
}

function getCurveRuntimeX(curve, omega, stepsPerRev, microsteps) {
  const motorRpm = Math.abs((omega * 60) / TWO_PI);
  if (curve?.xKind === "rpm") return motorRpm;
  const fullStepPps = (motorRpm / 60) * stepsPerRev;
  if (getEffectiveCurveRateBasis(curve) === "full_step_pps") return fullStepPps;
  return fullStepPps * microsteps;
}

function getCurveTargetX(curve, values, stats) {
  if (curve?.xKind === "rpm") return Math.abs(stats.targetRpm);
  if (getEffectiveCurveRateBasis(curve) === "full_step_pps") return Math.abs(values.pps) / Math.max(1, values.microsteps);
  return Math.abs(values.pps);
}

function renderTorqueCurveStatus(result = state.lastResult) {
  renderTorqueCurveLegend(result);
  renderManualOperatingPointStatus();
  if (!elements.torqueCurveStatus) return;
  const curve = getSelectedTorqueCurve();
  if (state.torqueCurveWarnings.length && !curve) {
    elements.torqueCurveStatus.className = "curve-status warn";
    elements.torqueCurveStatus.innerHTML = `<b>読み込みエラー</b><span>${escapeHtml(state.torqueCurveWarnings[0])}</span>`;
    renderTorqueCurveChart(result);
    return;
  }
  if (!state.torqueCurves.length) {
    elements.torqueCurveStatus.className = "curve-status";
    elements.torqueCurveStatus.innerHTML = `<b>曲線未入力</b><span>下のグラフには、シミュレーション中の速度と必要トルクの軌跡だけを kpps × トルク平面に表示します。</span>`;
    renderTorqueCurveChart(result);
    return;
  }
  if (!curve) {
    elements.torqueCurveStatus.className = "curve-status";
    elements.torqueCurveStatus.innerHTML = `<b>曲線未選択</b><span>${state.torqueCurves.length}本の曲線を読み込み済みですが、計算には使っていません。</span>`;
    renderTorqueCurveChart(result);
    return;
  }
  const stats = result?.stats;
  const rows = [];
  rows.push(`<b>使用中: ${escapeHtml(curve.label)}</b>`);
  rows.push(`<span>${escapeHtml(curve.points.length)}点 / x=${escapeHtml(curve.xDisplayUnit || curve.xUnit)} / y=N·m / ${escapeHtml(formatCurveRateBasis(curve))}</span>`);
  const condParts = [];
  if (Number.isFinite(curve.measuredVoltage)) condParts.push(`${formatNumber(curve.measuredVoltage, 1)} V`);
  if (Number.isFinite(curve.measuredCurrent)) condParts.push(`${formatNumber(curve.measuredCurrent, 2)} A`);
  rows.push(`<span>測定条件: ${condParts.length ? `${condParts.join(" / ")}${curve.conditionsEstimated ? "（凡例から推定）" : ""}` : "不明"} — 曲線は取込時の電圧・電流・励磁条件に固定です。現在のVM/電流設定と異なる場合、余裕率は参考値になります。</span>`);
  if (Number.isFinite(stats?.torqueCurveTargetX)) {
    rows.push(`<span>指令速度必要点: ${escapeHtml(formatNumber(curveDisplayX(curve, stats.torqueCurveTargetX), 2))} ${escapeHtml(curve.xDisplayUnit || curve.xUnit)} → 必要 ${escapeHtml(formatNumber(stats.requiredMotorTorque, 3))} N·m</span>`);
  }
  if (Number.isFinite(stats?.torqueCurveTargetNm)) {
    rows.push(`<span>曲線上限@指令速度: ${escapeHtml(formatNumber(curveDisplayX(curve, stats.torqueCurveTargetX), 2))} ${escapeHtml(curve.xDisplayUnit || curve.xUnit)} → 上限 ${escapeHtml(formatNumber(stats.torqueCurveTargetNm, 3))} N·m</span>`);
  }
  if (Number.isFinite(stats?.torqueCurveCurrentTorqueNm)) {
    rows.push(`<span>${stats.operatingPointIsSteady ? "定常評価点" : "終端評価点"}: ${escapeHtml(formatNumber(curveDisplayX(curve, stats.torqueCurveCurrentX), 2))} ${escapeHtml(curve.xDisplayUnit || curve.xUnit)} → ${stats.operatingPointIsSteady ? "定常|必要トルク|平均" : "終端必要トルク"} ${escapeHtml(formatNumber(stats.torqueCurveCurrentTorqueNm, 3))} N·m</span>`);
  }
  const selection = resolveTorquePointSelection(curve, result);
  if (selection?.point) {
    rows.push(`<span>強調中: ${escapeHtml(selection.label)} / ${escapeHtml(formatTorquePointWithCurveLimit(selection, curve))}</span>`);
  }
  if (curve.warnings?.length) rows.push(`<span class="status-warning">注意: ${escapeHtml(curve.warnings[0])}</span>`);
  elements.torqueCurveStatus.className = curve.warnings?.length ? "curve-status warn" : "curve-status active";
  elements.torqueCurveStatus.innerHTML = rows.join("");
  renderTorqueCurveChart(result);
}

function curveDisplayX(curve, xInternal) {
  const divisor = Number(curve?.xDisplayDivisor) || 1;
  return xInternal / divisor;
}

function curveInternalXFromDisplay(curve, xDisplay) {
  const multiplier = Number(curve?.xDisplayDivisor) || 1;
  return xDisplay * multiplier;
}

function curveXToPlotRatio(curve, x, xMin, xMax) {
  if (curve?.xAxisScale === "log10" && xMin > 0 && xMax > xMin) {
    const lx = Math.log10(Math.max(x, xMin));
    const lmin = Math.log10(xMin);
    const lmax = Math.log10(xMax);
    return (lx - lmin) / Math.max(1e-12, lmax - lmin);
  }
  return (x - xMin) / Math.max(1e-12, xMax - xMin);
}

function makeLegendSwatch(color, options = {}) {
  const klass = options.dot ? "legend-swatch dot" : options.dashed ? "legend-swatch dashed" : "legend-swatch";
  return `<i class="${klass}" style="color:${escapeHtml(color)}"></i>`;
}

function renderTorqueCurveLegend(result = state.lastResult) {
  if (!elements.torqueCurveLegend) return;
  const curve = getSelectedTorqueCurve();
  const items = [];

  if (curve) {
    items.push({
      color: "#2563eb",
      title: "入力された速度-トルク曲線",
      body: `${curve.label} / x=${curve.xDisplayUnit || curve.xUnit} / y=${curve.sourceYUnit || curve.yUnit} / ${formatCurveRateBasis(curve)}`,
    });
  } else {
    items.push({
      color: "#9aa7a1",
      title: "限界曲線なし",
      body: "曲線未入力。背景の軌跡だけで、限界余裕は表示しません。",
      dashed: true,
    });
  }

  items.push(
    {
      color: "#8b6f38",
      title: "過渡運転軌跡",
      body: curve ? "シミュレーション中の速度と必要トルクを、曲線と同じ速度軸へ投影。" : "シミュレーション中の速度と必要トルクを、フルステップ相当kppsへ投影。",
    },
    {
      color: "#0f766e",
      title: result?.stats?.operatingPointIsSteady ? "定常評価点" : "終端評価点（過渡）",
      body: result?.stats?.operatingPointIsSteady
        ? "定常評価区間の平均速度と定常|必要トルク|平均。"
        : "最終時刻の速度と必要トルク。加速未完了または脱調のため定常点は表示しない。",
      dot: true,
    },
    {
      color: "#b42318",
      title: curve ? "指令速度必要点" : "指令速度必要点",
      body: curve ? "入力した指令速度と必要トルクを組み合わせた要求点。縦軸は曲線上限ではなく必要トルク。" : "指令フルステップkppsと必要トルクの要求点。",
      dot: true,
    }
  );

  if (curve) {
    items.push({
      color: "#d97706",
      title: "曲線上限@指令速度",
      body: "指令速度で速度-トルク曲線から読んだ上限トルク。必要点ではなく、トルク余裕の分子に使います。",
      dashed: true,
    });
  }

  const selection = resolveTorquePointSelection(curve, result);
  if (selection?.point) {
    items.push({
      color: "#111827",
      title: `選択中: ${selection.label}`,
      body: `${formatTorquePointWithCurveLimit(selection, curve)}${selection.fallback ? " / 指定点が使えないためフォールバック" : ""}`,
      dot: true,
    });
  }

  if (state.torqueCurves.length > 1) {
    items.push({
      color: "#66716d",
      title: `読み込み済み ${state.torqueCurves.length}本`,
      body: state.torqueCurves.map((c) => c.id === state.selectedTorqueCurveId ? `● ${c.label}` : c.label).join(" / "),
      dashed: true,
    });
  }

  if (state.manualOperatingPoints.length) {
    items.push({
      color: "#7c3aed",
      title: `手動運転点 ${state.manualOperatingPoints.length}点`,
      body: "入力した任意点。x列はグラフ横軸、またはrpm/full_pps/input_ppsの明示単位から換算して重ねます。",
      dot: true,
    });
  }

  elements.torqueCurveLegend.innerHTML = items.map((item) => `
    <div class="curve-legend-item">
      ${makeLegendSwatch(item.color, item)}
      <div class="legend-text">
        <b>${escapeHtml(item.title)}</b>
        <span>${escapeHtml(item.body)}</span>
      </div>
    </div>`).join("");
}

function renderTorqueCurveChart(result = state.lastResult) {
  renderTorqueCurveLegend(result);
  renderTorquePointSelectionStatus(result);
  const canvas = elements.torqueCurveCanvas;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(420, rect.width || 920);
  const height = Math.max(280, rect.height || 420);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#fbfcfb";
  ctx.fillRect(0, 0, width, height);

  const area = { left: 64, right: width - 24, top: 28, bottom: height - 52 };
  area.width = area.right - area.left;
  area.height = area.bottom - area.top;

  ctx.strokeStyle = "#dfe5e1";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const y = area.top + (area.height * i) / 4;
    ctx.beginPath();
    ctx.moveTo(area.left, y);
    ctx.lineTo(area.right, y);
    ctx.stroke();
  }
  for (let i = 0; i <= 6; i += 1) {
    const x = area.left + (area.width * i) / 6;
    ctx.beginPath();
    ctx.moveTo(x, area.top);
    ctx.lineTo(x, area.bottom);
    ctx.stroke();
  }

  const curve = getSelectedTorqueCurve();
  const chartModel = buildTorqueCurveChartModel(curve, result);
  if (!chartModel) {
    ctx.fillStyle = "#66716d";
    ctx.font = "13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("再計算すると、フルステップ相当kpps vs 実トルク軌跡を表示します", width / 2, height / 2);
    if (elements.torqueCurveBasisReadout) elements.torqueCurveBasisReadout.textContent = "full-step kpps";
    return;
  }

  if (elements.torqueCurveBasisReadout) elements.torqueCurveBasisReadout.textContent = chartModel.basisReadout;

  const { xMin, xMax, yMin, yMax } = chartModel.range;
  const xToPx = (x) => area.left + clamp(chartModel.xRatio(x, xMin, xMax), 0, 1) * area.width;
  const yToPx = (y) => area.bottom - ((y - yMin) / Math.max(1e-12, yMax - yMin)) * area.height;

  ctx.fillStyle = "#66716d";
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 4; i += 1) {
    const yVal = yMax - ((yMax - yMin) * i) / 4;
    ctx.fillText(formatNumber(yVal, 2), area.left - 7, yToPx(yVal));
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let i = 0; i <= 5; i += 1) {
    const ratio = i / 5;
    const xVal = chartModel.xAtRatio(ratio, xMin, xMax);
    ctx.fillText(formatNumber(chartModel.displayX(xVal), 2), xToPx(xVal), area.bottom + 8);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(area.left, area.top, area.width, area.height);
  ctx.clip();

  if (chartModel.operatingPath.length >= 2) {
    ctx.strokeStyle = "#8b6f38";
    ctx.lineWidth = 1.7;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    chartModel.operatingPath.forEach((point, index) => {
      const x = xToPx(point.x);
      const y = yToPx(point.y);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (chartModel.curvePoints.length >= 2) {
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    let started = false;
    chartModel.curvePoints.forEach((point) => {
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
      const x = xToPx(point.x);
      const y = yToPx(point.y);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();

    const markerStride = Math.max(1, Math.ceil(chartModel.curvePoints.length / 40));
    chartModel.curvePoints.forEach((point, index) => {
      if (index % markerStride !== 0 && index !== chartModel.curvePoints.length - 1) return;
      ctx.fillStyle = "#2563eb";
      ctx.beginPath();
      ctx.arc(xToPx(point.x), yToPx(point.y), 2, 0, TWO_PI);
      ctx.fill();
    });
  }

  const targetGuideX = chartModel.targetPoint?.x ?? chartModel.targetLimitPoint?.x;
  if (Number.isFinite(targetGuideX)) {
    const x = xToPx(targetGuideX);
    ctx.strokeStyle = "#b42318";
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(x, area.top);
    ctx.lineTo(x, area.bottom);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (chartModel.targetLimitPoint) {
    const x = xToPx(chartModel.targetLimitPoint.x);
    const y = yToPx(chartModel.targetLimitPoint.y);
    ctx.fillStyle = "#d97706";
    ctx.beginPath();
    ctx.moveTo(x, y - 5.5);
    ctx.lineTo(x + 5.5, y);
    ctx.lineTo(x, y + 5.5);
    ctx.lineTo(x - 5.5, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#d97706";
    drawCurveLabel(ctx, x, y, "上限@目標", area, "left");
  }

  if (chartModel.targetPoint) {
    const x = xToPx(chartModel.targetPoint.x);
    const y = yToPx(chartModel.targetPoint.y);
    ctx.fillStyle = "#b42318";
    drawCurvePoint(ctx, x, y, chartModel.targetLabel, area, 4.5, "right");
  }

  if (chartModel.currentPoint) {
    const x = xToPx(chartModel.currentPoint.x);
    const y = yToPx(chartModel.currentPoint.y);
    ctx.fillStyle = "#0f766e";
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#0f766e";
    drawCurvePoint(ctx, x, y, result?.stats?.operatingPointIsSteady ? "定常" : "終端", area, 5, "left");
  }

  if (chartModel.selection?.point) {
    drawSelectedTorquePoint(ctx, chartModel.selection.point, chartModel.selection.shortLabel, area, xToPx, yToPx);
  }

  if (chartModel.manualPoints.length) {
    chartModel.manualPoints.forEach((point, index) => {
      const x = xToPx(point.x);
      const y = yToPx(point.y);
      ctx.fillStyle = "#7c3aed";
      ctx.beginPath();
      ctx.rect(x - 4.2, y - 4.2, 8.4, 8.4);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = "#7c3aed";
      drawCurveLabel(ctx, x, y, point.label || `手動${index + 1}`, area, index % 2 ? "right" : "left");
    });
  }
  ctx.restore();

  ctx.strokeStyle = "#9aa7a1";
  ctx.strokeRect(area.left, area.top, area.width, area.height);
  ctx.fillStyle = "#33413c";
  ctx.font = "12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(shortenCanvasText(ctx, chartModel.title, area.width - 70), area.left, 6);
  ctx.textAlign = "right";
  ctx.fillText(chartModel.xScaleLabel, area.right, 6);
  ctx.textAlign = "center";
  ctx.fillText(chartModel.xAxisLabel, area.left + area.width / 2, height - 22);
  ctx.save();
  ctx.translate(17, area.top + area.height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.fillText("モータ軸トルク [N·m]", 0, 0);
  ctx.restore();
}

function buildTorqueCurveChartModel(curve, result) {
  const operatingPath = curve ? buildTorqueOperatingPath(curve, result) : buildDefaultTorqueOperatingPath(result);
  const currentPoint = curve ? buildCurrentTorquePoint(curve, result) : buildDefaultCurrentTorquePoint(result);
  const targetPoint = curve ? buildTargetRequiredTorquePoint(curve, result) : buildDefaultTargetTorquePoint(result);
  const targetLimitPoint = curve ? buildTargetCurveLimitPoint(curve, result) : null;
  const steadyPoint = buildSteadyRequiredTorquePoint(curve, result);
  const finalPoint = buildFinalRequiredTorquePoint(curve, result);
  const selection = resolveTorquePointSelection(curve, result, { currentPoint, targetPoint, targetLimitPoint, steadyPoint, finalPoint });
  const manualPoints = buildManualTorquePoints(curve, result);
  const curvePoints = curve
    ? (curve.points || [])
        .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.yNm) && !(curve.xAxisScale === "log10" && point.x <= 0))
        .map((point) => ({ x: point.x, y: point.yNm }))
    : [];

  if (!curve && !operatingPath.length && !currentPoint && !targetPoint && !manualPoints.length) return null;

  const xValues = [
    ...curvePoints.map((point) => point.x),
    ...operatingPath.map((point) => point.x),
    currentPoint?.x,
    targetPoint?.x,
    targetLimitPoint?.x,
    steadyPoint?.x,
    finalPoint?.x,
    selection?.point?.x,
    ...manualPoints.map((point) => point.x),
  ].filter(Number.isFinite);
  const yValues = [
    ...curvePoints.map((point) => point.y),
    ...operatingPath.map((point) => point.y),
    currentPoint?.y,
    targetPoint?.y,
    targetLimitPoint?.y,
    steadyPoint?.y,
    finalPoint?.y,
    selection?.point?.y,
    ...manualPoints.map((point) => point.y),
  ].filter(Number.isFinite);

  let xMin = xValues.length ? Math.min(...xValues) : 0;
  let xMax = xValues.length ? Math.max(...xValues) : 1;
  let yMin = 0;
  let yMax = yValues.length ? Math.max(...yValues) : 1;

  const useLog = curve?.xAxisScale === "log10";
  if (useLog) {
    const positiveX = xValues.filter((x) => x > 0);
    if (!positiveX.length) return null;
    xMin = Math.max(Math.min(...positiveX), 1e-9);
  } else {
    xMin = Math.max(0, xMin - Math.max(0.02, Math.abs(xMin) * 0.05));
  }
  if (Math.abs(xMax - xMin) < 1e-12) xMax = xMin + (useLog ? Math.max(xMin, 1) : 1);
  if (yMax <= 0) yMax = 1;
  yMax *= 1.16;

  return {
    curve,
    curvePoints,
    operatingPath,
    currentPoint,
    targetPoint,
    targetLimitPoint,
    steadyPoint,
    finalPoint,
    selection,
    manualPoints,
    targetLabel: curve ? "指令必要" : "指令",
    title: curve
      ? `${curve.label} / ${curve.xDisplayUnit || curve.xUnit} → N·m / ${formatCurveRateBasis(curve)}`
      : "曲線未入力: 過渡運転軌跡のみ / full-step kpps → N·m",
    xAxisLabel: curve ? `${curve.xDisplayUnit || curve.xUnit}` : "フルステップ相当 kpps",
    xScaleLabel: useLog ? "log x" : "linear x",
    basisReadout: curve ? formatCurveRateBasis(curve) : "full-step kpps",
    range: { xMin, xMax, yMin, yMax },
    displayX: (x) => curve ? curveDisplayX(curve, x) : x,
    xRatio: (x, lo, hi) => curve ? curveXToPlotRatio(curve, x, lo, hi) : (x - lo) / Math.max(1e-12, hi - lo),
    xAtRatio: (ratio, lo, hi) => {
      if (useLog && lo > 0) return 10 ** (Math.log10(lo) + (Math.log10(hi) - Math.log10(lo)) * ratio);
      return lo + (hi - lo) * ratio;
    },
  };
}

function buildTorqueOperatingPath(curve, result) {
  if (!curve || !result?.samples?.length || !result?.values || !Number.isFinite(result.stepsPerRev)) return [];
  const microsteps = Math.max(1, result.values.microsteps || 1);
  const stride = Math.max(1, Math.ceil(result.samples.length / 320));
  const path = [];
  for (let i = 0; i < result.samples.length; i += stride) {
    const sample = result.samples[i];
    const x = getCurveRuntimeX(curve, sample.omega, result.stepsPerRev, microsteps);
    const y = Math.abs((sample.requiredTorqueAvg ?? sample.torqueAvg ?? sample.torque) || 0);
    if (Number.isFinite(x) && Number.isFinite(y) && !(curve.xAxisScale === "log10" && x <= 0)) {
      path.push({ x, y });
    }
  }
  const last = result.samples[result.samples.length - 1];
  if (last) {
    const x = getCurveRuntimeX(curve, last.omega, result.stepsPerRev, microsteps);
    // 軌跡本体と同じ平均系トルクを使う。瞬時値を使うと最終点だけ跳ねて見える。
    const y = Math.abs((last.requiredTorqueAvg ?? last.torqueAvg ?? last.torque) || 0);
    if (Number.isFinite(x) && Number.isFinite(y) && !(curve.xAxisScale === "log10" && x <= 0)) {
      path.push({ x, y });
    }
  }
  return path;
}

function buildDefaultTorqueOperatingPath(result) {
  if (!result?.samples?.length || !Number.isFinite(result.stepsPerRev)) return [];
  const stride = Math.max(1, Math.ceil(result.samples.length / 320));
  const path = [];
  for (let i = 0; i < result.samples.length; i += stride) {
    const point = defaultTorquePointFromSample(result.samples[i], result);
    if (point) path.push(point);
  }
  const lastPoint = defaultTorquePointFromSample(result.samples[result.samples.length - 1], result);
  if (lastPoint) path.push(lastPoint);
  return path;
}

function defaultTorquePointFromSample(sample, result) {
  if (!sample || !Number.isFinite(sample.omega) || !Number.isFinite(result?.stepsPerRev)) return null;
  const motorRpm = Math.abs((sample.omega * 60) / TWO_PI);
  const fullStepKpps = (motorRpm / 60) * result.stepsPerRev / 1000;
  const y = Math.abs((sample.requiredTorqueAvg ?? sample.torqueAvg ?? sample.torque) || 0);
  return Number.isFinite(fullStepKpps) && Number.isFinite(y) ? { x: fullStepKpps, y } : null;
}

function buildCurrentTorquePoint(curve, result) {
  const stats = result?.stats;
  if (!Number.isFinite(stats?.torqueCurveCurrentX) || !Number.isFinite(stats?.torqueCurveCurrentTorqueNm)) return null;
  if (curve?.xAxisScale === "log10" && stats.torqueCurveCurrentX <= 0) return null;
  return { x: stats.torqueCurveCurrentX, y: stats.torqueCurveCurrentTorqueNm };
}

function buildDefaultCurrentTorquePoint(result) {
  const stats = result?.stats;
  if (stats?.operatingPointIsSteady && Number.isFinite(stats.steadyRpmMean) && Number.isFinite(stats.steadyRequiredTorqueAbsMean)) {
    const fullStepKpps = (Math.abs(stats.steadyRpmMean) / 60) * result.stepsPerRev / 1000;
    const y = Math.abs(stats.steadyRequiredTorqueAbsMean);
    if (Number.isFinite(fullStepKpps) && Number.isFinite(y)) return { x: fullStepKpps, y };
  }
  return defaultTorquePointFromSample(result?.samples?.[result.samples.length - 1], result);
}

function buildTargetRequiredTorquePoint(curve, result) {
  const stats = result?.stats;
  if (!Number.isFinite(stats?.torqueCurveTargetX) || !Number.isFinite(stats?.requiredMotorTorque)) return null;
  if (curve?.xAxisScale === "log10" && stats.torqueCurveTargetX <= 0) return null;
  return { x: stats.torqueCurveTargetX, y: Math.max(0, stats.requiredMotorTorque) };
}

function buildTargetCurveLimitPoint(curve, result) {
  const stats = result?.stats;
  if (!Number.isFinite(stats?.torqueCurveTargetX) || !Number.isFinite(stats?.torqueCurveTargetNm)) return null;
  if (curve?.xAxisScale === "log10" && stats.torqueCurveTargetX <= 0) return null;
  return { x: stats.torqueCurveTargetX, y: stats.torqueCurveTargetNm };
}

function buildDefaultTargetTorquePoint(result) {
  if (!result?.values || !result?.stats) return null;
  const microsteps = Math.max(1, result.values.microsteps || 1);
  const x = Math.abs(result.values.pps) / microsteps / 1000;
  const y = Math.max(0, result.stats.requiredMotorTorque || 0);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y, key: "commanded_required", label: "指令速度必要点" } : null;
}

function chartXFromRpm(curve, result, rpm) {
  if (!Number.isFinite(rpm) || !Number.isFinite(result?.stepsPerRev)) return null;
  if (curve) {
    const omega = (rpm * TWO_PI) / 60;
    const microsteps = Math.max(1, result.values?.microsteps || 1);
    return getCurveRuntimeX(curve, omega, result.stepsPerRev, microsteps);
  }
  return (Math.abs(rpm) / 60) * result.stepsPerRev / 1000;
}

function makeTorqueChartPointFromRpm(curve, result, rpm, torqueNm, key, label) {
  const x = chartXFromRpm(curve, result, rpm);
  const y = Math.max(0, Math.abs(Number(torqueNm)) || 0);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (curve?.xAxisScale === "log10" && x <= 0) return null;
  return { x, y, key, label };
}

function buildSteadyRequiredTorquePoint(curve, result) {
  const stats = result?.stats;
  if (!stats?.operatingPointIsSteady) return null;
  if (!Number.isFinite(stats.steadyRpmMean) || !Number.isFinite(stats.steadyRequiredTorqueAbsMean)) return null;
  return makeTorqueChartPointFromRpm(curve, result, stats.steadyRpmMean, stats.steadyRequiredTorqueAbsMean, "steady_required", "定常評価点");
}

function buildFinalRequiredTorquePoint(curve, result) {
  const final = result?.final;
  if (!final) return null;
  const rpm = Number.isFinite(final.rpmAvg) ? final.rpmAvg : final.rpm;
  const torque = final.requiredTorqueAvg ?? final.requiredTorqueAbsAvg ?? final.requiredTorque ?? final.torqueAvg ?? final.torque;
  return makeTorqueChartPointFromRpm(curve, result, rpm, torque, "final_required", "終端評価点");
}

function pointIsFinite(point) {
  return point && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function resolveTorquePointSelection(curve, result, supplied = {}) {
  const currentPoint = supplied.currentPoint ?? (curve ? buildCurrentTorquePoint(curve, result) : buildDefaultCurrentTorquePoint(result));
  const targetPoint = supplied.targetPoint ?? (curve ? buildTargetRequiredTorquePoint(curve, result) : buildDefaultTargetTorquePoint(result));
  const targetLimitPoint = supplied.targetLimitPoint ?? (curve ? buildTargetCurveLimitPoint(curve, result) : null);
  const steadyPoint = supplied.steadyPoint ?? buildSteadyRequiredTorquePoint(curve, result);
  const finalPoint = supplied.finalPoint ?? buildFinalRequiredTorquePoint(curve, result);
  const autoKey = result?.stats?.operatingPointIsSteady ? "steady_required" : "final_required";
  const requestedKey = state.torquePointMode || "auto";
  const wantedKey = requestedKey === "auto" ? autoKey : requestedKey;
  const candidates = {
    commanded_required: targetPoint,
    steady_required: steadyPoint,
    final_required: finalPoint,
    commanded_limit: targetLimitPoint,
  };

  let key = wantedKey;
  let point = candidates[key];
  let fallback = false;
  if (!pointIsFinite(point)) {
    fallback = requestedKey !== "auto";
    const fallbackKeys = [autoKey, "steady_required", "final_required", "commanded_required"];
    key = fallbackKeys.find((candidateKey) => pointIsFinite(candidates[candidateKey])) || "commanded_required";
    point = candidates[key] || currentPoint;
  }
  const mode = getTorquePointModeInfo(key);
  const requestedMode = getTorquePointModeInfo(requestedKey);
  return {
    requestedKey,
    key,
    point,
    label: mode.label,
    shortLabel: mode.shortLabel,
    requestedLabel: requestedMode.label,
    description: mode.description,
    fallback,
  };
}

function formatTorquePoint(point, curve) {
  if (!pointIsFinite(point)) return "表示できる点がありません";
  const unit = curve ? (curve.xDisplayUnit || curve.xUnit || "x") : "full-step kpps";
  const x = curve ? curveDisplayX(curve, point.x) : point.x;
  return `${formatNumber(x, 2)} ${unit} × ${formatNumber(point.y, 3)} N·m`;
}

function formatTorquePointWithCurveLimit(selection, curve) {
  if (!selection?.point) return "表示できる点がありません";
  const base = formatTorquePoint(selection.point, curve);
  if (!curve || selection.key === "commanded_limit") return base;
  const lookup = lookupTorqueCurve(curve, selection.point.x);
  if (!lookup || !Number.isFinite(lookup.yNm)) return base;
  const margin = lookup.yNm / Math.max(0.001, selection.point.y);
  return `${base} / 同速度上限 ${formatNumber(lookup.yNm, 3)} N·m / 点余裕 ${formatNumber(margin, 2)}x`;
}

function renderTorquePointSelectionStatus(result = state.lastResult) {
  if (!elements.torquePointSelectionStatus) return;
  if (elements.torquePointMode && elements.torquePointMode.value !== (state.torquePointMode || "auto")) {
    elements.torquePointMode.value = state.torquePointMode || "auto";
  }
  const curve = getSelectedTorqueCurve();
  const selection = resolveTorquePointSelection(curve, result || state.lastResult);
  const pointText = formatTorquePointWithCurveLimit(selection, curve);
  const suffix = selection.fallback
    ? ` / ${selection.requestedLabel}はこの条件では表示できないため自動フォールバック`
    : "";
  elements.torquePointSelectionStatus.textContent = `選択中: ${selection.label} / ${pointText}${suffix}`;
}

function drawSelectedTorquePoint(ctx, point, label, area, xToPx, yToPx) {
  if (!pointIsFinite(point)) return;
  const x = xToPx(point.x);
  const y = yToPx(point.y);
  ctx.save();
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 2.2;
  ctx.setLineDash([2, 2]);
  ctx.beginPath();
  ctx.arc(x, y, 8.5, 0, TWO_PI);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x - 11, y);
  ctx.lineTo(x + 11, y);
  ctx.moveTo(x, y - 11);
  ctx.lineTo(x, y + 11);
  ctx.stroke();
  ctx.fillStyle = "#111827";
  drawCurveLabel(ctx, x, y - 14, `選択: ${label}`, area, "left");
  ctx.restore();
}

function drawCurveLabel(ctx, x, y, label, area, align = "left") {
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = align === "right" ? "right" : "left";
  ctx.textBaseline = "bottom";
  const offset = align === "right" ? -7 : 7;
  const tx = clamp(x + offset, area.left + 4, area.right - 4);
  const ty = clamp(y - 5, area.top + 13, area.bottom - 2);
  ctx.fillText(label, tx, ty);
}

function drawCurvePoint(ctx, x, y, label, area, radius = 4, align = "left") {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TWO_PI);
  ctx.fill();
  drawCurveLabel(ctx, x, y, label, area, align);
}

function drawTorqueCurveMiniLegend(ctx, area, height, hasCurve, pointLabel = "定常") {
  const items = [
    ...(hasCurve ? [{ color: "#2563eb", label: "入力曲線" }] : []),
    { color: "#8b6f38", label: "運転軌跡" },
    { color: "#0f766e", label: pointLabel },
    { color: "#b42318", label: "目標" },
  ];
  drawCanvasLegend(ctx, items, area.left, height - 22, area.width, { font: "10.5px system-ui, sans-serif" });
}

function shortenCanvasText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let next = text;
  while (next.length > 8 && ctx.measureText(`${next}…`).width > maxWidth) {
    next = next.slice(0, -1);
  }
  return `${next}…`;
}

function buildWarnings(result) {
  const warnings = [];
  const { values, driver, stats } = result;
  const motorPreset = MOTOR_PRESETS[values.motorPreset];
  const pwmRatios = getPwmRatios(values);

  if (motorPreset?.estimated) {
    warnings.push({
      level: "warn",
      text: `${motorPreset.name}: 推定/代表項目=${formatMotorEstimateSummary(motorPreset)}。${motorPreset.estimateBasis || motorPreset.note || "一部パラメータに推定値を使っています。"}`,
    });
  }

  const activeCurve = getSelectedTorqueCurve();
  if (activeCurve) {
    const mismatches = [];
    if (Number.isFinite(activeCurve.measuredVoltage) && Math.abs(values.supplyVoltage - activeCurve.measuredVoltage) / activeCurve.measuredVoltage > 0.2) {
      mismatches.push(`電圧（曲線 ${formatNumber(activeCurve.measuredVoltage, 1)} V vs 現在VM ${formatNumber(values.supplyVoltage, 1)} V）`);
    }
    if (Number.isFinite(activeCurve.measuredCurrent) && Math.abs(values.currentLimit - activeCurve.measuredCurrent) / activeCurve.measuredCurrent > 0.2) {
      mismatches.push(`電流（曲線 ${formatNumber(activeCurve.measuredCurrent, 2)} A vs 現在制限 ${formatNumber(values.currentLimit, 2)} A）`);
    }
    if (mismatches.length) {
      warnings.push({
        level: "warn",
        text: `速度-トルク曲線の測定条件${activeCurve.conditionsEstimated ? "（凡例から推定）" : ""}と現在の設定が大きく異なります: ${mismatches.join("、")}。曲線は測定条件の包絡なので、この条件差では余裕率・運転点の曲線比較は参考値として見てください。`,
      });
    }
  }

  if (values.loadTorque < 1e-4 && values.viscousFriction < 1e-6 && values.damping < 2e-5
      && (stats.missed || stats.maxErrorSteps > 0.8)) {
    warnings.push({
      level: "info",
      text: "ほぼゼロ摩擦・低減衰・無負荷の理想化条件です。このモデルでは減衰の小ささから共振的な振動や脱調表示が出ることがありますが、実機では摩擦、負荷、機械ダンピング、ドライバの電流制御設定で大きく変わります。意図した条件でなければ、負荷トルクか粘性に小さな値を入れてください。",
    });
  }

  if (stats.steadyStationary === false) {
    warnings.push({
      level: "info",
      text: "定常評価区間の前半で振動がまだ減衰中です（整定未完了）。定常平均は信頼できますが、リップルRMS・p-p値は計算時間を延ばすと小さくなる可能性があります。",
    });
  }

  if (state.reflectGearNotice) {
    warnings.push({
      level: "info",
      text: `負荷計算の反映により減速比を ${formatNumber(state.reflectGearNotice.from, 2)} → ${formatNumber(state.reflectGearNotice.to, 2)} に更新しました（ワークシート側の値を使用）。手動で減速比を編集するとこの通知は消えます。`,
    });
  }

  if (state.worksheetReflected && values.loadTorque > 0) {
    const wr = state.worksheetReflected;
    warnings.push({
      level: "warn",
      text: `負荷計算から反映した負荷トルクには重力成分 約${formatNumber(wr.gravityTorqueMotor, 3)} N·m（傾斜 ${formatNumber(wr.slopeDeg, 0)}°）が含まれます。シミュレータの負荷は運動方向に逆らう受動摩擦モデルのため、この計算は上昇方向の評価としてのみ有効です。下降（重力アシスト/回生）、無励磁保持、ブレーキ要否は表現できません。`,
    });
  }

  if (stats.sampleAutoRaised) {
    warnings.push({
      level: "info",
      text: `表示サンプル数をフルステップ周期あたり約8点確保するため、設定値より増やして ${stats.sampleTarget.toLocaleString()} 点にしました。`,
    });
  }
  if (Number.isFinite(stats.samplesPerFullStep) && stats.samplesPerFullStep < 4) {
    warnings.push({
      level: "warn",
      text: `表示サンプルがフルステップ周期あたり約${formatNumber(stats.samplesPerFullStep, 1)}点しか取れていません（上限 ${CHART_SAMPLE_MAX.toLocaleString()} 点）。グラフ上のリップル・p-p表示はエイリアシングで実際と異なる見え方になる可能性があります。定常統計の数値は内部の全積分刻みから計算しているため影響を受けません。計算時間を短くするか速度を下げると改善します。`,
    });
  }

  if (values.phaseKind !== "2") {
    warnings.push({
      level: "danger",
      text: "現版の動的ソルバは2相bipolarを対象にしています。5相はIC適合と入力保持だけで、運動方程式には反映していません。",
    });
  }
  if (values.supplyVoltage < driver.voltageMin || values.supplyVoltage > driver.voltageMax) {
    warnings.push({
      level: "danger",
      text: `${driver.name}のVM範囲外です。設定 ${formatNumber(values.supplyVoltage, 1)} V、範囲 ${driver.voltageMin}-${driver.voltageMax} V。`,
    });
  }
  if (values.currentLimit > driver.currentMax) {
    warnings.push({
      level: "danger",
      text: `${driver.name}の電流上限を超えています。設定 ${formatNumber(values.currentLimit, 2)} A、IC目安 ${driver.currentMax} A。`,
    });
  } else if (values.currentLimit > driver.practicalCurrent) {
    warnings.push({
      level: "warn",
      text: `${driver.name}は放熱設計が支配的です。${formatNumber(values.currentLimit, 2)} A/相では基板熱抵抗と冷却を別途確認してください。`,
    });
  }
  const driverPwm = getDriverPwmProfile(driver, values);
  if (driverPwm) {
    let outOfPwmRange = false;
    if (Number.isFinite(driverPwm.minKhz) && Number.isFinite(driverPwm.maxKhz)) {
      if (driverPwm.minKhz === driverPwm.maxKhz && Number.isFinite(driverPwm.typKhz)) {
        outOfPwmRange = Math.abs(values.chopperKhz - driverPwm.typKhz) / driverPwm.typKhz > 0.2;
      } else {
        outOfPwmRange = values.chopperKhz < driverPwm.minKhz || values.chopperKhz > driverPwm.maxKhz;
      }
    }
    if (outOfPwmRange) {
      warnings.push({
        level: "warn",
        text: `${driver.name}のPWM/チョッパ目安 ${formatPwmRange(driverPwm)} に対して、設定は ${formatNumber(values.chopperKhz, 1)} kHz です。${driverPwm.kind}型なので実機設定を確認してください。`,
      });
    }
    if (values.chopperAuto) {
      warnings.push({
        level: "info",
        text: `チョッパ周波数はIC/モード推奨値として ${formatNumber(values.chopperKhz, 1)} kHz を自動設定しています。実基板の外付けROSC/TOFF/SPI設定が分かる場合は自動をOFFにして実値を入れてください。`,
      });
    }
  }
  if (pwmRatios.perStepPulse < 2) {
    warnings.push({
      level: "danger",
      text: `PWM/PPS比が ${formatNumber(pwmRatios.perStepPulse, 2)}x です。1 STEP pulseあたりのチョッパ周期が少なすぎ、電流指令の更新に追従しにくい限界域です。`,
    });
  } else if (pwmRatios.perStepPulse < 8) {
    warnings.push({
      level: "warn",
      text: `PWM/PPS比が ${formatNumber(pwmRatios.perStepPulse, 2)}x です。高速microstepでは相電流が目標正弦波に遅れやすくなります。`,
    });
  }
  if (!driver.microsteps.includes(Number(values.microsteps))) {
    warnings.push({
      level: "danger",
      text: `${driver.name}は1/${values.microsteps}を直接サポートしません。`,
    });
  }
  if (stats.torqueCurveUsed) {
    const selectedCurve = getSelectedTorqueCurve();
    const targetXDisplay = selectedCurve ? curveDisplayX(selectedCurve, stats.torqueCurveTargetX) : stats.torqueCurveTargetX;
    const targetXUnit = selectedCurve?.xDisplayUnit || selectedCurve?.xUnit || "";
    warnings.push({
      level: stats.torqueCurveExtrapolated ? "warn" : "ok",
      text: `速度-トルク曲線「${stats.torqueCurveLabel}」を上限包絡として使用中です。指令速度 ${formatNumber(targetXDisplay, 2)} ${targetXUnit} で読んだ曲線上限 ${formatNumber(stats.torqueCurveTargetNm, 3)} N·m を余裕計算に使います。曲線グラフには、指令速度必要点、曲線上限@指令速度、定常評価点/終端評価点を分けて表示します。`,
    });
    if (stats.torqueCurveExtrapolated) {
      warnings.push({
        level: "warn",
        text: "速度-トルク曲線の入力範囲外を参照しました。範囲外は端点値で保持しているため、高速側の安全率は強めに見てください。",
      });
    }
  }
  if (stats.solverLimited) {
    warnings.push({
      level: "warn",
      text: `計算が最大ループ数に達したため、刻みは ${formatNumber(result.dt * 1e6, 1)} us です。PPSが高い場合は計算時間を短くするか、検証用プロファイルで確認してください。`,
    });
  }
  if (stats.dtFloorApplied) {
    warnings.push({
      level: "warn",
      text: "PPS、巻線時定数、機械固有振動から見た推奨刻みがソルバ下限より細かい条件です。高速域の詳細波形は余裕を見てください。",
    });
  }
  if (stats.nonFiniteEvents > 0) {
    warnings.push({
      level: "danger",
      text: `数値保護が ${stats.nonFiniteEvents} 回入りました。入力条件が極端なため、この時間応答は参考外です。`,
    });
  }
  if (stats.omegaClampCount > 0) {
    warnings.push({
      level: "warn",
      text: `角速度上限の保護が ${stats.omegaClampCount} step で入りました。同期外れ後の軌道は定性的な表示として見てください。`,
    });
  }
  if (stats.maxLoadAngleDeg > 120) {
    warnings.push({
      level: "danger",
      text: `負荷角が最大 ${formatNumber(stats.maxLoadAngleDeg, 1)} deg electrical です。同期トルクの安定域を外れやすい条件です。`,
    });
  } else if (stats.maxLoadAngleDeg > 70) {
    warnings.push({
      level: "warn",
      text: `負荷角が最大 ${formatNumber(stats.maxLoadAngleDeg, 1)} deg electrical です。加速・負荷変動に対する余裕が小さい条件です。`,
    });
  }
  if (stats.maxErrorSteps > 2.2) {
    warnings.push({
      level: "danger",
      text: `追従誤差が ${formatNumber(stats.maxErrorSteps, 2)} full-step まで増えています。同期外れ相当の条件です。脱調判定以降の波形・統計は定性的な参考値として見てください。`,
    });
  } else if (stats.maxErrorSteps > 0.8) {
    warnings.push({
      level: "warn",
      text: `追従誤差が ${formatNumber(stats.maxErrorSteps, 2)} full-step あります。加速度、PPS、負荷トルク、電源電圧の余裕を見直してください。`,
    });
  }
  if (stats.maxCurrentError > Math.max(0.12, values.currentLimit * 0.35)) {
    warnings.push({
      level: "warn",
      text: `相電流追従誤差が最大 ${formatNumber(stats.maxCurrentError, 2)} A です。巻線L/Rと逆起電力に対してVMまたはdecayが不足気味です。`,
    });
  }
  if (stats.maxBemfRatio > 0.65) {
    warnings.push({
      level: "warn",
      text: `逆起電力がVMの ${formatNumber(stats.maxBemfRatio * 100, 1)}% に達しています。高速側トルクの低下が大きい条件です。`,
    });
  }
  if (stats.junctionTemp > 145) {
    warnings.push({
      level: "danger",
      text: `簡易熱モデルのジャンクション温度が ${formatNumber(stats.junctionTemp, 1)} degC です。IC単体では成立しにくい設定です。`,
    });
  } else if (stats.junctionTemp > 110) {
    warnings.push({
      level: "warn",
      text: `簡易熱モデルのジャンクション温度が ${formatNumber(stats.junctionTemp, 1)} degC です。放熱条件を強めに見てください。`,
    });
  }
  if (stats.torqueMargin < 1.2) {
    warnings.push({
      level: "warn",
      text: `トルク余裕が ${formatNumber(stats.torqueMargin, 2)}x です。実機では摩擦、共振、個体差の分だけ不足しやすい領域です。`,
    });
  }

  if (warnings.length === 0) {
    warnings.push({
      level: "ok",
      text: "数値モデル上は大きな注意点なしです。これは実機合否ではなく、速度トルク曲線・温度上昇・共振の確認は別途必要です。",
    });
  }
  return warnings;
}

function runAll() {
  syncDynamicOptions();
  applyRecommendedChopperFrequency();
  writeControls({ skipFocused: true });
  const result = simulate();
  state.lastResult = result;
  const comparison = compareDrivers();
  render(result, comparison);
}

function compareDrivers() {
  return Object.keys(DRIVERS).map((key) => {
    const driver = DRIVERS[key];
    const microsteps = nearestSupported(Number(state.values.microsteps), driver.microsteps);
    const mode = driver.modes.includes(state.values.driverMode) ? state.values.driverMode : driver.modes[0];
    const decay = driver.decays.includes(state.values.decayMode) ? state.values.decayMode : driver.decays[0];
    const chopperKhz = state.values.chopperAuto
      ? recommendedChopperKhz(driver, { ...state.values, driver: key, driverMode: mode, decayMode: decay })
      : Number(state.values.chopperKhz);
    const result = simulate(
      {
        driver: key,
        microsteps,
        driverMode: mode,
        decayMode: decay,
        chopperKhz,
        currentLimit: Math.min(Number(state.values.currentLimit), driver.currentMax),
      },
      true // 比較は粗い刻みで回す。スコア用途なので本体精度は不要
    );
    const voltageOk =
      result.values.supplyVoltage >= driver.voltageMin && result.values.supplyVoltage <= driver.voltageMax;
    const score = clamp(
      100 *
        (voltageOk ? 1 : 0.45) *
        Math.min(1.35, result.stats.torqueMargin) /
        1.35 *
        (result.stats.maxErrorSteps < 2.2 ? 1 : 0.45) *
        (result.stats.junctionTemp < 125 ? 1 : 0.55) *
        driver.quality,
      0,
      100
    );
    return { key, driver, result, score, voltageOk };
  });
}

// いまどのモデルで計算が走っているかを1行で示すチップ列。
// 「数字は出るが、どの近似の数字か分からない」状態を避けるための常時表示。
function renderModelSummary(result) {
  if (!elements.modelSummary) return;
  const { values, stats } = result;
  const curve = getSelectedTorqueCurve();
  const gear = Math.max(1e-9, values.gearRatio);
  const hasGear = Math.abs(gear - 1) > 1e-9;
  const basisMech = values.speedBasis === "mech";
  const chips = [
    ["駆動", `2相正弦波 1/${values.microsteps}μstep / VM ${formatNumber(values.supplyVoltage, 0)}V / I_pk ${formatNumber(values.currentLimit, 2)}A`],
    ["電気", `RL+逆起電力の平均電流（チョッパ${formatNumber(values.chopperKhz, 0)}kHz帯域近似、PWMリップルは解かない）`],
    ["トルク", `T=Kt·Iq、Kt=T_h/(√2·I_rated)${values.detentTorque > 0 ? " + ディテント" : ""} + 簡易飽和`],
    ["負荷", `受動摩擦 ${formatNumber(values.loadTorque, 3)}N·m + J（機構軸）${hasGear ? ` / ギア i=${formatNumber(gear, 2)}·η${formatNumber(values.gearEfficiency, 2)}` : " / 直結"}${basisMech ? " / 機構軸基準" : ""}`],
    ["曲線", curve ? (stats.torqueCurveClipApplied ? `${curve.label}: 余裕参照 + 積分中クリップON` : `${curve.label}: 余裕・運転点参照のみ（クリップなし）`) : "未使用（概算ディレーティング）"],
    ["ソルバ", `${stats.solverProfile} dt=${formatNumber(result.dt * 1e6, 1)}µs 区分定トルク厳密ステップ（粘性=指数解）/ 定常統計=全積分刻み`],
  ];
  elements.modelSummary.innerHTML = chips
    .map(([k, v]) => `<span class="model-chip"><b>${escapeHtml(k)}</b>${escapeHtml(v)}</span>`)
    .join("");
}

function render(result, comparison) {
  renderModelSummary(result);
  renderMetrics(result);
  renderWarnings(result);
  renderDriverCards(comparison);
  renderReferenceTables(result);
  renderTorqueCurveStatus(result);
  renderTorqueCurveChart(result);
  renderChart(result);
  renderVector(result);
  renderSamples(result);
  renderLoadWorksheet(result);

  const presetName =
    state.values.motorPreset === "custom"
      ? "Custom motor"
      : MOTOR_PRESETS[state.values.motorPreset]?.name || "Motor";
  elements.modelStatus.textContent = `${presetName} / ${result.driver.name}`;
  elements.compareMode.textContent = `比較指数 / VM ${formatNumber(result.values.supplyVoltage, 1)} V`;
}

function renderMetrics(result) {
  const { stats, final, values } = result;
  const pwmRatios = getPwmRatios(values);
  const metrics = [
    {
      key: "finalSpeed",
      label: stats.operatingPointIsSteady ? "定常速度" : "最終速度",
      value: `${formatNumber(stats.operatingPointIsSteady ? stats.steadyRpmMean : (final.rpmAvg ?? final.rpm), 1)} rpm`,
      sub: stats.operatingPointIsSteady
        ? `target ${formatNumber(stats.targetRpm, 1)} rpm / 終端 ${formatNumber(final.rpmAvg ?? final.rpm, 1)} rpm / 機構軸 ${formatNumber(stats.steadyRpmMean / Math.max(1e-9, values.gearRatio), 1)} rpm`
        : `target ${formatNumber(stats.targetRpm, 1)} rpm / 機構軸 ${formatNumber(final.outputRpmAvg ?? final.outputRpm, 1)} rpm（加速未完了/脱調のため終端値）`,
      level: Math.abs((stats.operatingPointIsSteady ? stats.steadyRpmMean : (final.rpmAvg ?? final.rpm)) - stats.targetRpm) > Math.max(5, stats.targetRpm * 0.12) ? "warn" : "",
    },
    {
      key: "maxErrorSteps",
      label: "最大追従誤差",
      value: `${formatNumber(stats.maxErrorSteps, 2)} step`,
      sub: `${formatNumber(stats.maxErrorSteps * values.stepAngleDeg, 2)} deg mechanical`,
      level: stats.maxErrorSteps > 2.2 ? "danger" : stats.maxErrorSteps > 0.8 ? "warn" : "",
    },
    {
      key: "maxLoadAngle",
      label: "最大負荷角",
      value: `${formatNumber(stats.maxLoadAngleDeg, 1)} deg`,
      sub: "electrical phase lag, bounded",
      level: stats.maxLoadAngleDeg > 120 ? "danger" : stats.maxLoadAngleDeg > 70 ? "warn" : "",
    },
    {
      key: "torqueMargin",
      label: "トルク余裕",
      value: `${formatNumber(stats.torqueMargin, 2)}x`,
      sub: `可能 ${formatNumber(stats.availableSpeedTorque, 3)} N·m（${stats.availableTorqueSource}）÷ 必要 ${formatNumber(stats.requiredMotorTorque, 3)} N·m / steady ${formatNumber(stats.steadyTorqueMargin, 2)}x`,
      level: stats.torqueMargin < 1 ? "danger" : stats.torqueMargin < 1.4 ? "warn" : "",
    },
    {
      key: "currentRms",
      label: "相電流RMS",
      value: `${formatNumber(stats.currentRms, 2)} A`,
      sub: `limit ${formatNumber(values.currentLimit, 2)} A / err ${formatNumber(stats.maxCurrentError, 2)} A`,
      level: stats.maxCurrentError > Math.max(0.12, values.currentLimit * 0.35) ? "warn" : "",
    },
    {
      key: "pwmPps",
      label: "PWM/PPS",
      value: `${formatNumber(pwmRatios.perStepPulse, 1)}x`,
      sub: `${formatNumber(values.chopperKhz, 1)} kHz / full-step ${formatNumber(pwmRatios.perFullStep, 0)}x`,
      level: pwmRatios.perStepPulse < 2 ? "danger" : pwmRatios.perStepPulse < 8 ? "warn" : "",
    },
    {
      key: "steadyRequiredTorque",
      label: "定常必要トルク",
      value: `${formatNumber(stats.steadyRequiredTorqueAbsMean ?? final.requiredTorqueAvg ?? stats.avgRequiredTorqueSigned, 3)} N·m`,
      sub: `motor mean ${formatNumber(stats.steadyMotorTorqueMean ?? final.torqueAvg ?? final.torque, 3)} / p-p ${formatNumber(stats.steadyMotorTorqueP2p, 3)} N·m`,
      level: "",
    },
    {
      key: "bemfMargin",
      label: "逆起電力余裕",
      value: `${formatNumber(Math.max(0, 1 - stats.maxBemfRatio) * 100, 1)}%`,
      sub: `max BEMF/VM ${formatNumber(stats.maxBemfRatio * 100, 1)}%`,
      level: stats.maxBemfRatio > 0.8 ? "danger" : stats.maxBemfRatio > 0.6 ? "warn" : "",
    },
    {
      key: "thermal",
      label: "簡易熱",
      value: `${formatNumber(stats.junctionTemp, 1)} °C`,
      sub: `driver loss ${formatNumber(stats.driverLoss, 2)} W / ドライバ目安・基板θ依存`,
      level: stats.junctionTemp > 145 ? "danger" : stats.junctionTemp > 110 ? "warn" : "",
    },
    {
      key: "solverStep",
      label: "計算刻み",
      value: `${formatNumber(result.dt * 1e6, 1)} us`,
      sub: `${result.loops.toLocaleString()} steps / ${result.samples.length.toLocaleString()} pts / ${stats.solverProfile}`,
      level: stats.solverLimited || stats.dtFloorApplied ? "warn" : "",
    },
  ];

  elements.metrics.innerHTML = metrics
    .map(
      (metric) => `
      <article class="metric-card ${metric.level}">
        <div class="metric-label-row">
          <div class="label">${metric.label}</div>
          <button class="help-dot" type="button" data-metric-help="${metric.key}" aria-label="${metric.label}の説明">?</button>
        </div>
        <div class="value">${metric.value}</div>
        <div class="sub">${metric.sub}</div>
      </article>`
    )
    .join("");
}

function renderWarnings(result) {
  const warnings = buildWarnings(result);
  const worst = warnings.some((w) => w.level === "danger")
    ? "danger"
    : warnings.some((w) => w.level === "warn")
      ? "warn"
      : "ok";
  elements.riskBadge.className = `risk-badge ${worst}`;
  elements.riskBadge.textContent = worst === "danger" ? "LIMIT" : worst === "warn" ? "CHECK" : "INFO";
  elements.warnings.innerHTML = warnings
    .map((warning) => `<div class="warning-item ${warning.level}">${warning.text}</div>`)
    .join("");
}

function renderDriverCards(comparison) {
  elements.driverCards.innerHTML = comparison
    .sort((a, b) => b.score - a.score)
    .map(({ key, driver, result, score }) => {
      const selected = key === state.values.driver ? "selected" : "";
      const temp = result.stats.junctionTemp;
      const error = result.stats.maxErrorSteps;
      const margin = result.stats.torqueMargin;
      return `
        <article class="driver-card ${selected}">
          <h3>
            <span>${driver.name}</span>
            <span class="small-chip">${driver.released ? `${escapeHtml(driver.released)}年頃 / ` : ""}${formatNumber(score, 0)} pts</span>
          </h3>
          <dl>
            <dt>VM</dt><dd>${driver.voltageMin}-${driver.voltageMax} V</dd>
            <dt>I max</dt><dd>${formatNumber(driver.currentMax, 1)} A</dd>
            <dt>microstep</dt><dd>1/${Math.max(...driver.microsteps)}</dd>
            <dt>PWM</dt><dd>${formatPwmRange(getDriverPwmProfile(driver, result.values))}</dd>
            <dt>margin</dt><dd>${formatNumber(margin, 2)}x</dd>
            <dt>err</dt><dd>${formatNumber(error, 2)} step</dd>
            <dt>Tj model</dt><dd>${formatNumber(temp, 0)} degC</dd>
          </dl>
          <div class="score-bar"><div class="score-fill" style="width:${score}%"></div></div>
        </article>`;
    })
    .join("");
}

function getMotorEstimatedFieldKeys(motor, visibleOnly = true) {
  const keys = Object.keys(motor?.estimateDetails || {});
  return visibleOnly ? keys.filter((key) => MOTOR_REFERENCE_VISIBLE_FIELDS.has(key)) : keys;
}

function formatMotorEstimateSummary(motor) {
  const keys = getMotorEstimatedFieldKeys(motor, true);
  if (!keys.length) return "なし";
  return keys.map((key) => MOTOR_FIELD_LABELS[key] || key).join(", ");
}

function formatMotorEstimateDetail(motor) {
  const details = motor?.estimateDetails || {};
  const keys = Object.keys(details);
  if (!keys.length) return motor?.estimateBasis || "公開仕様または既定の代表値を使用。";
  const visible = keys
    .map((key) => `${MOTOR_FIELD_LABELS[key] || key}: ${details[key]}`)
    .join(" / ");
  return motor?.estimateBasis ? `${visible} / ${motor.estimateBasis}` : visible;
}

function referenceCellClass(motor, key) {
  return motor?.estimateDetails?.[key] ? "estimated-cell" : "";
}

function referenceCellTitle(motor, key) {
  const detail = motor?.estimateDetails?.[key];
  return detail ? ` title="${escapeHtml(detail)}"` : "";
}

function formatDriverApproxSummary(driver) {
  const items = ["実用電流", "PWM/chopper", "θJA"];
  if (driver.pwm?.note?.includes("no single public") || driver.pwm?.note?.includes("Approximate")) {
    items.push("chopper周波数の代表化");
  }
  return items.join(", ");
}

function formatDriverApproxDetail(driver) {
  const notes = [
    `実用電流: データシート最大値ではなく、一般的な基板放熱を想定した目安`,
    `PWM/chopper: ${driver.pwm?.note || "方式や設定から置いた代表値"}`,
    `θJA: パッケージ/評価基板条件に強く依存するため、比較用の目安`,
  ];
  return notes.join(" / ");
}

function referenceSortValue(type, key, entry) {
  const [id, item] = entry;
  if (type === "drivers") {
    const getters = {
      maker: () => item.maker,
      name: () => item.name,
      vm: () => item.voltageMax,
      currentMax: () => item.currentMax,
      practicalCurrent: () => item.practicalCurrent,
      microsteps: () => Math.max(...item.microsteps),
      pwm: () => getDriverPwmProfile(item)?.typKhz ?? getDriverPwmProfile(item)?.maxKhz ?? 0,
      rdsTotal: () => item.rdsTotal,
      thermalRja: () => item.thermalRja,
      quality: () => item.quality,
      released: () => item.released || "",
      source: () => item.source,
    };
    return (getters[key] || (() => item[key] ?? id))();
  }
  const getters = {
    name: () => item.name,
    stepAngleDeg: () => item.stepAngleDeg,
    ratedCurrent: () => item.ratedCurrent,
    resistance: () => item.resistance,
    inductanceMh: () => item.inductanceMh,
    holdingTorque: () => item.holdingTorque,
    rotorInertiaE4: () => item.rotorInertiaE4,
    detentTorque: () => item.detentTorque,
    dataStatus: () => item.dataStatus || "",
    source: () => formatMotorEstimateDetail(item),
  };
  return (getters[key] || (() => item[key] ?? id))();
}

function sortReferenceEntries(entries, type) {
  const sort = state.referenceSort?.[type] || { key: type === "drivers" ? "maker" : "holdingTorque", dir: 1 };
  const dir = sort.dir === -1 ? -1 : 1;
  return [...entries].sort((a, b) => {
    const va = referenceSortValue(type, sort.key, a);
    const vb = referenceSortValue(type, sort.key, b);
    const na = Number(va);
    const nb = Number(vb);
    if (Number.isFinite(na) && Number.isFinite(nb)) return (na - nb) * dir;
    return String(va ?? "").localeCompare(String(vb ?? ""), "ja") * dir;
  });
}

function updateReferenceSortIndicators() {
  document.querySelectorAll("[data-reference-sort]").forEach((el) => {
    const type = el.dataset.referenceTable;
    const key = el.dataset.referenceSort;
    const sort = state.referenceSort?.[type];
    const active = sort && sort.key === key;
    el.classList.toggle("sorted", Boolean(active));
    el.classList.toggle("desc", Boolean(active && sort.dir === -1));
    el.setAttribute("aria-sort", active ? (sort.dir === -1 ? "descending" : "ascending") : "none");
  });
}

function setReferenceSort(type, key) {
  if (!type || !key) return;
  const current = state.referenceSort[type] || { key, dir: 1 };
  state.referenceSort[type] = current.key === key ? { key, dir: current.dir === -1 ? 1 : -1 } : { key, dir: 1 };
  renderReferenceTables(state.lastResult || { values: state.values });
}

function renderReferenceTables(result) {
  if (elements.driverReferenceRows) {
    elements.driverReferenceRows.innerHTML = sortReferenceEntries(Object.entries(DRIVERS), "drivers")
      .map(([key, driver]) => {
        const selected = key === state.values.driver ? "selected-row" : "";
        return `
          <tr class="${selected}">
            <td class="text">${escapeHtml(driver.maker)}</td>
            <td class="text">${escapeHtml(driver.name)}</td>
            <td class="estimated-cell" title="発表・量産開始の目安年（データシート初版や製品発表から）。正確なライフサイクルはメーカーページで確認してください。">${driver.released ? escapeHtml(driver.released) : "—"}</td>
            <td>${driver.voltageMin}-${driver.voltageMax}</td>
            <td>${formatNumber(driver.currentMax, 1)}</td>
            <td class="estimated-cell" title="基板放熱込みの実用目安。データシート絶対最大値ではありません。">${formatNumber(driver.practicalCurrent, 1)}</td>
            <td>1/${Math.max(...driver.microsteps)}</td>
            <td class="text estimated-cell" title="${escapeHtml(driver.pwm?.note || "設定条件に依存する代表値です。")}">${formatPwmRange(driver.pwm)}</td>
            <td>${formatNumber(driver.rdsTotal, 2)}</td>
            <td class="estimated-cell" title="実装基板・銅箔面積・放熱条件で変わる比較用目安です。">${formatNumber(driver.thermalRja, 0)}</td>
            <td class="text">${escapeHtml(formatDriverApproxSummary(driver))}</td>
            <td class="text source-detail" title="${escapeHtml(formatDriverApproxDetail(driver))}">${escapeHtml(driver.source)}</td>
          </tr>`;
      })
      .join("");
  }

  if (elements.motorReferenceRows) {
    elements.motorReferenceRows.innerHTML = sortReferenceEntries(Object.entries(MOTOR_PRESETS), "motors")
      .map(([key, motor]) => {
        const selected = key === result.values.motorPreset ? "selected-row" : "";
        return `
          <tr class="${selected}">
            <td class="text">${escapeHtml(motor.name)}</td>
            <td class="${referenceCellClass(motor, "stepAngleDeg")}"${referenceCellTitle(motor, "stepAngleDeg")}>${formatNumber(motor.stepAngleDeg, 1)}</td>
            <td class="${referenceCellClass(motor, "ratedCurrent")}"${referenceCellTitle(motor, "ratedCurrent")}>${formatNumber(motor.ratedCurrent, 2)}</td>
            <td class="${referenceCellClass(motor, "resistance")}"${referenceCellTitle(motor, "resistance")}>${formatNumber(motor.resistance, 2)}</td>
            <td class="${referenceCellClass(motor, "inductanceMh")}"${referenceCellTitle(motor, "inductanceMh")}>${formatNumber(motor.inductanceMh, 1)}</td>
            <td class="${referenceCellClass(motor, "holdingTorque")}"${referenceCellTitle(motor, "holdingTorque")}>${formatNumber(motor.holdingTorque, 3)}</td>
            <td class="${referenceCellClass(motor, "rotorInertiaE4")}"${referenceCellTitle(motor, "rotorInertiaE4")}>${formatNumber(motor.rotorInertiaE4, 3)}</td>
            <td class="${referenceCellClass(motor, "detentTorque")}"${referenceCellTitle(motor, "detentTorque")}>${formatNumber(motor.detentTorque, 3)}</td>
            <td class="text">${escapeHtml(motor.dataStatus || (motor.estimated ? "推定含む" : "公開値/代表値"))}</td>
            <td class="text">${escapeHtml(formatMotorEstimateSummary(motor))}</td>
            <td class="text source-detail" title="${escapeHtml(formatMotorEstimateDetail(motor))}">${escapeHtml(formatMotorEstimateDetail(motor))}</td>
          </tr>`;
      })
      .join("");
  }
  updateReferenceSortIndicators();
}

const CHART_LEGENDS = {
  speed: [
    { key: "rpm", label: "motor rpm raw", jp: "実回転数 瞬時", unit: "rpm", color: "#9ca3af", width: 1.1, alpha: 0.45, defaultVisible: false, desc: "ロータ角速度から計算した瞬時rpm。振動確認用。" },
    { key: "rpmAvg", label: "motor rpm moving mean", jp: "実回転数 移動平均", unit: "rpm", color: "#0f766e", width: 2.6, desc: "数フルステップ分で平滑化したrpm。速度評価の主表示。" },
    { key: "rpmRmsAvg", label: "motor rpm ripple RMS", jp: "実回転数 リップルRMS", unit: "rpm", color: "#0891b2", dashed: true, defaultVisible: false, desc: "移動窓内で平均成分を除いた振動のRMS。低速振動の大きさを直接見る線。" },
    { key: "commandRpm", label: "cmd ramp", jp: "指令rpm", unit: "rpm", color: "#b7791f", dashed: true, desc: "加速度設定で立ち上げた指令回転数。" },
    { key: "speedErrorRpmAvg", label: "moving mean speed error", jp: "速度誤差 移動平均", unit: "rpm", color: "#b42318", dashed: true, defaultVisible: false, desc: "実rpm − 指令rpmの移動平均。追従遅れを見る線。" },
    { key: "speedErrorRpmRmsAvg", label: "speed error ripple RMS", jp: "速度誤差 リップルRMS", unit: "rpm", color: "#f97316", dashed: true, defaultVisible: false, desc: "速度誤差から平均成分を除いた振動のRMS。" },
    { id: "steadyRpmMean", label: "steady rpm mean", jp: "定常平均rpm", unit: "rpm", color: "#047857", dashed: true, defaultVisible: false, get: (sample, result) => sample.t >= (result?.stats?.steadyStartTime ?? Infinity) ? result?.stats?.steadyRpmMean : NaN, desc: "定常評価区間だけで平均したrpm。" },
  ],
  error: [
    { key: "errorSteps", label: "error raw", jp: "追従誤差 瞬時", unit: "full-step", color: "#9ca3af", width: 1.1, alpha: 0.45, defaultVisible: false, desc: "指令位置とロータ位置の差。瞬時値。" },
    { key: "errorStepsAvg", label: "error moving mean", jp: "追従誤差 移動平均", unit: "full-step", color: "#b42318", width: 2.4, desc: "追従誤差を移動平均した主表示。" },
    { key: "errorStepsAbsAvg", label: "moving mean |error|", jp: "|追従誤差|移動平均", unit: "full-step", color: "#ef4444", dashed: true, defaultVisible: false, desc: "正負で相殺しない追従誤差。" },
    { key: "errorStepsRmsAvg", label: "error ripple RMS", jp: "追従誤差 リップルRMS", unit: "full-step", color: "#f97316", dashed: true, defaultVisible: false, desc: "追従誤差から平均成分を除いた振動のRMS。" },
    { id: "loadAngleStepsAvg", label: "load angle moving mean", jp: "負荷角 移動平均", unit: "full-step換算", color: "#2454a6", dashed: true, defaultVisible: false, get: (sample) => Number.isFinite(sample.loadAngleDegAvg) ? sample.loadAngleDegAvg / 90 : NaN, desc: "電気角90°=1フルステップとして換算した負荷角。追従誤差と同じ軸単位で比較できる。1.0で同期限界。" },
    { id: "loadAngleStepsRipple", label: "load angle ripple RMS", jp: "負荷角 リップルRMS", unit: "full-step換算", color: "#7c3aed", dashed: true, defaultVisible: false, get: (sample) => Number.isFinite(sample.loadAngleDegRmsAvg) ? sample.loadAngleDegRmsAvg / 90 : NaN, desc: "負荷角の振動成分のRMS（フルステップ換算）。同期余裕の補助指標。" },
    { id: "steadyErrorAbs", label: "steady |error| mean", jp: "定常|追従誤差|平均", unit: "full-step", color: "#dc2626", dashed: true, defaultVisible: false, get: (sample, result) => sample.t >= (result?.stats?.steadyStartTime ?? Infinity) ? result?.stats?.steadyErrorStepsAbsMean : NaN, desc: "定常評価区間の絶対値平均。" },
  ],
  current: [
    { key: "ia", label: "Ia", jp: "A相実電流", unit: "A", color: "#2454a6", desc: "巻線R/Lと逆起電力を含めた平均電流。" },
    { key: "ib", label: "Ib", jp: "B相実電流", unit: "A", color: "#0f766e", desc: "B相の平均電流。" },
    { key: "targetA", label: "Ia target", jp: "A相目標", unit: "A", color: "#7a8bca", dashed: true, defaultVisible: false, desc: "マイクロステップ指令が要求する理想正弦電流。" },
    { key: "targetB", label: "Ib target", jp: "B相目標", unit: "A", color: "#79b7ad", dashed: true, defaultVisible: false, desc: "B相の理想目標電流。" },
    { key: "currentMagAvg", label: "current vector mean", jp: "電流ベクトル 移動平均", unit: "A", color: "#b7791f", width: 2.2, defaultVisible: false, desc: "sqrt(Ia²+Ib²) の移動平均。相電流の大きさを見る表示。" },
    { key: "currentMagRmsAvg", label: "current vector ripple RMS", jp: "電流ベクトル リップルRMS", unit: "A", color: "#f97316", dashed: true, defaultVisible: false, desc: "電流ベクトル振幅の振れのRMS。発熱評価は相電流RMSの指標を使う。" },
    { key: "currentErrorMagAvg", label: "current error mean", jp: "電流追従誤差 移動平均", unit: "A", color: "#b42318", dashed: true, defaultVisible: false, desc: "目標電流ベクトルと実電流ベクトルの差。" },
    { key: "currentErrorMagRmsAvg", label: "current error RMS", jp: "電流追従誤差 RMS", unit: "A", color: "#ef4444", dashed: true, defaultVisible: false, desc: "電流追従誤差のRMS。高速域の電流遅れ確認用。" },
    { id: "steadyCurrentError", label: "steady current error", jp: "定常電流誤差平均", unit: "A", color: "#dc2626", dashed: true, defaultVisible: false, get: (sample, result) => sample.t >= (result?.stats?.steadyStartTime ?? Infinity) ? result?.stats?.steadyCurrentErrorAbsMean : NaN, desc: "定常評価区間の電流追従誤差。" },
  ],
  torque: [
    { key: "torque", label: "instant motor torque", jp: "瞬時モータ軸トルク", unit: "N·m", color: "#9ca3af", width: 1.1, alpha: 0.42, defaultVisible: false, desc: "q軸電流とディテントを含む瞬時値。振動確認用。" },
    { key: "torqueAvg", label: "moving mean motor torque", jp: "モータトルク移動平均", unit: "N·m", color: "#0f766e", width: 2.8, desc: "数フルステップ分の時間窓で平滑化した符号付き平均。" },
    { key: "torqueAbsAvg", label: "moving mean |motor torque|", jp: "|モータトルク|移動平均", unit: "N·m", color: "#14b8a6", dashed: true, width: 2.1, defaultVisible: false, desc: "符号で打ち消さず、発生トルクの大きさを見る表示。" },
    { key: "torqueRmsAvg", label: "moving RMS motor torque", jp: "モータトルクRMS", unit: "N·m", color: "#0891b2", dashed: true, width: 2.0, defaultVisible: false, desc: "移動窓内のRMS。発熱やリップルの目安。" },
    { key: "requiredTorqueAvg", label: "moving mean required", jp: "必要トルク移動平均", unit: "N·m", color: "#b42318", dashed: true, width: 2.4, desc: "負荷・粘性・加速に必要なモータ側トルクの符号付き平均。" },
    { key: "requiredTorqueAbsAvg", label: "moving mean |required|", jp: "|必要トルク|移動平均", unit: "N·m", color: "#ef4444", width: 2.2, desc: "正逆の揺れで打ち消さない要求トルク。余裕を見る主値。" },
    { key: "requiredTorqueRmsAvg", label: "moving RMS required", jp: "必要トルクRMS", unit: "N·m", color: "#f97316", dashed: true, width: 1.9, defaultVisible: false, desc: "要求トルクのRMS。加減速振動の大きさを見る補助値。" },
    { id: "steadyMotorMean", label: "steady motor mean", jp: "定常平均モータトルク", unit: "N·m", color: "#047857", dashed: true, width: 2.1, get: (sample, result) => sample.t >= (result?.stats?.steadyStartTime ?? Infinity) ? result?.stats?.steadyMotorTorqueMean : NaN, desc: "加速後の評価区間だけで時間平均した値。定常区間に表示。" },
    { id: "steadyRequiredAbs", label: "steady |required| mean", jp: "定常|必要トルク|平均", unit: "N·m", color: "#dc2626", dashed: true, width: 2.1, get: (sample, result) => sample.t >= (result?.stats?.steadyStartTime ?? Infinity) ? result?.stats?.steadyRequiredTorqueAbsMean : NaN, desc: "定常評価区間の絶対値平均。余裕を見るための水平線。" },
    { key: "outputTorqueAvg", label: "avg output converted", jp: "機構軸換算平均", unit: "N·m", color: "#b7791f", defaultVisible: false, desc: "平均モータトルクを減速比と効率で機構軸へ換算した値。" },
    { key: "torqueCurveLimitAvg", label: "pull-out ref", jp: "脱出トルク参考上限", unit: "N·m", color: "#7c3aed", dashed: true, optional: "torqueCurve", desc: "速度-トルク曲線を現在速度で引いた参考上限。状態量ではないため破線表示。" },
  ],
};

function chartSeriesId(item) {
  return item.id || item.key || item.label;
}

function isChartSeriesVisible(item) {
  const chartVisibility = state.seriesVisibility[state.chart] || {};
  const id = chartSeriesId(item);
  if (Object.prototype.hasOwnProperty.call(chartVisibility, id)) return Boolean(chartVisibility[id]);
  return item.defaultVisible !== false;
}

function setChartSeriesVisible(item, visible) {
  const id = chartSeriesId(item);
  state.seriesVisibility[state.chart] = { ...(state.seriesVisibility[state.chart] || {}), [id]: Boolean(visible) };
}

function getChartLegendItems(result = state.lastResult, opts = {}) {
  const includeHidden = Boolean(opts.includeHidden);
  return (CHART_LEGENDS[state.chart] || []).filter((item) => {
    if (item.optional === "torqueCurve" && !Boolean(result?.stats?.torqueCurveUsed && state.showTorqueLimitInTime)) return false;
    if (!includeHidden && !isChartSeriesVisible(item)) return false;
    return true;
  });
}

function renderChartLegend(result = state.lastResult) {
  if (!elements.chartLegend) return;
  const items = getChartLegendItems(result, { includeHidden: true });
  elements.chartLegend.innerHTML = items.map((item) => {
    const checked = isChartSeriesVisible(item) ? "checked" : "";
    const muted = checked ? "" : " muted";
    return `
    <label class="legend-item-detail legend-toggle${muted}">
      <input type="checkbox" data-series-key="${escapeHtml(chartSeriesId(item))}" ${checked} />
      ${makeLegendSwatch(item.color, item)}
      <div class="legend-text">
        <b>${escapeHtml(item.jp)}</b>
        <span>${escapeHtml(item.label)} / ${escapeHtml(item.unit)}</span>
        <p>${escapeHtml(item.desc)}</p>
      </div>
    </label>`;
  }).join("");
  elements.chartLegend.querySelectorAll("input[data-series-key]").forEach((input) => {
    input.addEventListener("change", () => {
      const item = items.find((next) => chartSeriesId(next) === input.dataset.seriesKey);
      if (!item) return;
      setChartSeriesVisible(item, input.checked);
      renderChart(result);
    });
  });
}

function renderTorqueAveragePanel(result = state.lastResult) {
  if (!elements.torqueAveragePanel) return;
  if (!result) {
    elements.torqueAveragePanel.innerHTML = "";
    return;
  }
  const s = result.stats;
  const rangeText = `${formatNumber((s.steadyStartTime ?? 0) * 1000, 1)}-${formatNumber((s.steadyEndTime ?? result.final?.t ?? 0) * 1000, 1)} ms`;
  const status = s.steadyReached ? "加速後の後半区間" : "加速完了が短く、終端側で評価";
  let cards = [];
  if (state.chart === "speed") {
    cards = [
      ["移動平均窓", `${formatNumber(s.motionAverageWindowMs, 1)} ms`, "速度・誤差・電流の表示平滑化"],
      ["定常評価区間", rangeText, status],
      ["定常rpm", `${formatNumber(s.steadyRpmMean, 2)} rpm`, `リップルRMS ${formatNumber(s.steadyRpmRms, 2)} rpm`],
      ["速度誤差", `${formatNumber(s.steadySpeedErrorMean, 2)} rpm`, `|平均| ${formatNumber(s.steadySpeedErrorAbsMean, 2)} / リップルRMS ${formatNumber(s.steadySpeedErrorRms, 2)}`],
    ];
  } else if (state.chart === "error") {
    cards = [
      ["移動平均窓", `${formatNumber(s.motionAverageWindowMs, 1)} ms`, "追従誤差と負荷角の平滑化"],
      ["定常評価区間", rangeText, status],
      ["追従誤差", `${formatNumber(s.steadyErrorStepsMean, 4)} step`, `|平均| ${formatNumber(s.steadyErrorStepsAbsMean, 4)} / リップルRMS ${formatNumber(s.steadyErrorStepsRms, 4)}`],
      ["負荷角", `${formatNumber(s.steadyLoadAngleMean, 2)} deg`, `|平均| ${formatNumber(s.steadyLoadAngleAbsMean, 2)} / リップルRMS ${formatNumber(s.steadyLoadAngleRms, 2)}`],
    ];
  } else if (state.chart === "current") {
    cards = [
      ["移動平均窓", `${formatNumber(s.motionAverageWindowMs, 1)} ms`, "電流ベクトルと電流誤差の平滑化"],
      ["定常評価区間", rangeText, status],
      ["電流ベクトル", `${formatNumber(s.steadyCurrentMagnitudeMean, 3)} A`, `リップルRMS ${formatNumber(s.steadyCurrentMagnitudeRms, 3)} A`],
      ["電流追従誤差", `${formatNumber(s.steadyCurrentErrorMean, 3)} A`, `|平均| ${formatNumber(s.steadyCurrentErrorAbsMean, 3)} / RMS ${formatNumber(s.steadyCurrentErrorRms, 3)}`],
    ];
  } else if (state.chart === "torque") {
    const steadyMargin = Number.isFinite(s.steadyTorqueMargin)
      ? s.steadyTorqueMargin
      : s.availableSpeedTorque / Math.max(1e-9, s.steadyRequiredTorqueAbsMean || s.requiredMotorTorque || 0);
    cards = [
      ["移動平均窓", `${formatNumber(s.torqueAverageWindowMs, 1)} ms`, "数フルステップ分の時間窓"],
      ["定常評価区間", rangeText, status],
      ["モータ平均", `${formatNumber(s.steadyMotorTorqueMean, 4)} N·m`, `|平均| ${formatNumber(s.steadyMotorTorqueAbsMean, 4)} / RMS ${formatNumber(s.steadyMotorTorqueRms, 4)}`],
      ["必要平均", `${formatNumber(s.steadyRequiredTorqueMean, 4)} N·m`, `|平均| ${formatNumber(s.steadyRequiredTorqueAbsMean, 4)} / RMS ${formatNumber(s.steadyRequiredTorqueRms, 4)}`],
      ["定常リップル", `${formatNumber(s.steadyMotorTorqueP2p, 4)} N·m p-p`, `RMS残差 ${formatNumber(s.steadyMotorTorqueRippleRms, 4)} N·m`],
      ["定常余裕", `${formatNumber(steadyMargin, 2)}x`, `available ${formatNumber(s.availableSpeedTorque, 4)} N·m`],
    ];
  }
  elements.torqueAveragePanel.innerHTML = cards.map(([label, value, sub]) => `
    <article class="torque-average-card">
      <span>${escapeHtml(label)}</span>
      <b>${escapeHtml(value)}</b>
      <p>${escapeHtml(sub)}</p>
    </article>`).join("");
}

function renderChart(result) {
  renderChartLegend(result);
  renderTorqueAveragePanel(result);
  const canvas = elements.chartCanvas;
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 20 || rect.height < 20) return;
  canvas.width = Math.max(400, Math.round(rect.width * dpr));
  canvas.height = Math.max(240, Math.round(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const width = rect.width;
  const height = rect.height;
  ctx.clearRect(0, 0, width, height);
  drawChartBackground(ctx, width, height);

  const samples = result.samples;
  if (state.showSteadyWindow && samples?.length) {
    drawSteadyWindow(ctx, width, height, result);
  }
  if (!samples.length) return;

  const timeRange = getActiveTimeRange(samples);
  const visibleSamples = filterSamplesByTimeRange(samples, timeRange);
  const chart = state.chart;
  const series = getChartLegendItems(result);
  if (series.length) {
    plotLines(ctx, width, height, visibleSamples, series, timeRange, result);
  }

  drawZoomSelection(ctx, width, height, samples);
  updateZoomReadout(samples, timeRange);
}

function getChartArea(width, height) {
  return {
    left: CHART_AREA.left,
    right: width - CHART_AREA.right,
    top: CHART_AREA.top,
    bottom: height - CHART_AREA.bottom,
    width: width - CHART_AREA.left - CHART_AREA.right,
    height: height - CHART_AREA.top - CHART_AREA.bottom,
  };
}

function drawChartBackground(ctx, width, height) {
  ctx.fillStyle = "#fbfcfb";
  ctx.fillRect(0, 0, width, height);
  const area = getChartArea(width, height);
  ctx.strokeStyle = "#dfe5e1";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 5; i += 1) {
    const y = area.top + (area.height * i) / 5;
    ctx.beginPath();
    ctx.moveTo(area.left, y);
    ctx.lineTo(area.right, y);
    ctx.stroke();
  }
  for (let i = 0; i <= 8; i += 1) {
    const x = area.left + (area.width * i) / 8;
    ctx.beginPath();
    ctx.moveTo(x, area.top);
    ctx.lineTo(x, area.bottom);
    ctx.stroke();
  }
}

function getFullTimeRange(samples) {
  const start = samples[0]?.t ?? 0;
  const end = samples[samples.length - 1]?.t ?? 1;
  return { start, end: end > start ? end : start + 1e-6 };
}

function getActiveTimeRange(samples) {
  const full = getFullTimeRange(samples);
  const start = Number(state.chartZoom.start);
  const end = Number(state.chartZoom.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || Math.abs(end - start) < 1e-9) return full;
  const lo = clamp(Math.min(start, end), full.start, full.end);
  const hi = clamp(Math.max(start, end), full.start, full.end);
  if (hi - lo < (full.end - full.start) / 100000) return full;
  return { start: lo, end: hi };
}

function filterSamplesByTimeRange(samples, range) {
  const visible = samples.filter((sample) => sample.t >= range.start && sample.t <= range.end);
  if (visible.length >= 2) return visible;
  const center = (range.start + range.end) / 2;
  let nearest = 0;
  let nearestDistance = Infinity;
  samples.forEach((sample, index) => {
    const distance = Math.abs(sample.t - center);
    if (distance < nearestDistance) {
      nearest = index;
      nearestDistance = distance;
    }
  });
  return samples.slice(Math.max(0, nearest - 1), Math.min(samples.length, nearest + 2));
}

function updateZoomReadout(samples, range) {
  if (!elements.chartZoomReadout) return;
  const full = getFullTimeRange(samples);
  const isFull = Math.abs(range.start - full.start) < 1e-9 && Math.abs(range.end - full.end) < 1e-9;
  elements.chartZoomReadout.textContent = isFull
    ? "全体"
    : `${formatNumber(range.start * 1000, 1)}-${formatNumber(range.end * 1000, 1)} ms`;
}

function plotLines(ctx, width, height, samples, series, timeRange = null, result = state.lastResult) {
  const area = getChartArea(width, height);
  const tMin = timeRange?.start ?? samples[0].t;
  const tMax = timeRange?.end ?? samples[samples.length - 1].t ?? 1;
  let yMin = Infinity;
  let yMax = -Infinity;

  series.forEach((line) => {
    samples.forEach((sample) => {
      const value = line.get ? line.get(sample, result) : sample[line.key];
      if (!Number.isFinite(value)) return;
      yMin = Math.min(yMin, value);
      yMax = Math.max(yMax, value);
    });
  });

  if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) return;
  if (Math.abs(yMax - yMin) < 1e-9) {
    yMax += 1;
    yMin -= 1;
  }
  const padding = (yMax - yMin) * 0.12;
  yMax += padding;
  yMin -= padding;

  ctx.fillStyle = "#66716d";
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 5; i += 1) {
    const value = yMax - ((yMax - yMin) * i) / 5;
    const y = area.top + (area.height * i) / 5;
    ctx.fillText(formatNumber(value, 2), area.left - 8, y);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let i = 0; i <= 4; i += 1) {
    const value = tMin + ((tMax - tMin) * i) / 4;
    const x = area.left + (area.width * i) / 4;
    ctx.fillText(`${formatNumber(value * 1000, 1)} ms`, x, area.bottom + 8);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(area.left, area.top, area.width, area.height);
  ctx.clip();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  series.forEach((line) => {
    ctx.strokeStyle = line.color;
    ctx.lineWidth = line.width || (line.optional ? 1.7 : 2.1);
    ctx.globalAlpha = line.alpha || (line.optional ? 0.72 : 1);
    ctx.setLineDash(line.dashed ? [7, 5] : []);
    ctx.beginPath();
    let started = false;
    samples.forEach((sample) => {
      const value = line.get ? line.get(sample, result) : sample[line.key];
      if (!Number.isFinite(value)) {
        started = false;
        return;
      }
      const x = area.left + ((sample.t - tMin) / Math.max(1e-12, tMax - tMin)) * area.width;
      const y = area.top + ((yMax - value) / Math.max(1e-12, yMax - yMin)) * area.height;
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  });
  ctx.restore();
}

function drawCanvasLegend(ctx, items, startX, startY, maxWidth, opts = {}) {
  ctx.save();
  ctx.font = opts.font || "11px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let x = startX;
  let y = startY;
  const rowHeight = opts.rowHeight || 17;
  items.forEach((item) => {
    const label = String(item.label || "");
    const itemWidth = Math.min(ctx.measureText(label).width + 36, maxWidth);
    if (x > startX && x + itemWidth > startX + maxWidth) {
      x = startX;
      y += rowHeight;
    }
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 3;
    ctx.setLineDash(item.dashed ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 16, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#33413c";
    ctx.fillText(shortenCanvasText(ctx, label, Math.max(24, maxWidth - (x - startX) - 24)), x + 22, y);
    x += itemWidth + 10;
  });
  ctx.restore();
}

function drawSteadyWindow(ctx, width, height, result) {
  const start = result?.stats?.steadyStartTime;
  const end = result?.stats?.steadyEndTime;
  if (!Number.isFinite(start) || !Number.isFinite(end) || !(end > start)) return;
  const area = getChartArea(width, height);
  const range = getActiveTimeRange(result.samples);
  const lo = Math.max(start, range.start);
  const hi = Math.min(end, range.end);
  if (!(hi > lo)) return;
  const x1 = area.left + ((lo - range.start) / Math.max(1e-12, range.end - range.start)) * area.width;
  const x2 = area.left + ((hi - range.start) / Math.max(1e-12, range.end - range.start)) * area.width;
  ctx.save();
  ctx.fillStyle = "rgba(15, 118, 110, 0.07)";
  ctx.fillRect(x1, area.top, x2 - x1, area.height);
  ctx.strokeStyle = "rgba(15, 118, 110, 0.35)";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(x1, area.top);
  ctx.lineTo(x1, area.bottom);
  ctx.moveTo(x2, area.top);
  ctx.lineTo(x2, area.bottom);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#0f766e";
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("定常評価", x1 + 6, area.top + 6);
  ctx.restore();
}

function drawZoomSelection(ctx, width, height) {
  if (!state.chartZoom.dragging) return;
  const area = getChartArea(width, height);
  const x1 = clamp(state.chartZoom.dragStartX, area.left, area.right);
  const x2 = clamp(state.chartZoom.dragCurrentX, area.left, area.right);
  const left = Math.min(x1, x2);
  const w = Math.abs(x2 - x1);
  if (w < 2) return;
  ctx.save();
  ctx.fillStyle = "rgba(15, 118, 110, 0.12)";
  ctx.strokeStyle = "rgba(15, 118, 110, 0.65)";
  ctx.lineWidth = 1;
  ctx.fillRect(left, area.top, w, area.height);
  ctx.strokeRect(left, area.top, w, area.height);
  ctx.restore();
}

function resetChartZoom(renderNow = false) {
  state.chartZoom.start = null;
  state.chartZoom.end = null;
  state.chartZoom.dragging = false;
  if (renderNow && state.lastResult) renderChart(state.lastResult);
}

function chartXToTime(x, samples, width, height) {
  const area = getChartArea(width, height);
  const range = getActiveTimeRange(samples);
  const ratio = clamp((x - area.left) / Math.max(1e-9, area.width), 0, 1);
  return range.start + ratio * (range.end - range.start);
}

function applyChartZoom(factor, centerTime = null) {
  if (!state.lastResult?.samples?.length) return;
  const samples = state.lastResult.samples;
  const full = getFullTimeRange(samples);
  const active = getActiveTimeRange(samples);
  const center = Number.isFinite(centerTime) ? centerTime : (active.start + active.end) / 2;
  const nextWidth = clamp((active.end - active.start) * factor, (full.end - full.start) / 1000, full.end - full.start);
  let start = center - nextWidth / 2;
  let end = center + nextWidth / 2;
  if (start < full.start) {
    end += full.start - start;
    start = full.start;
  }
  if (end > full.end) {
    start -= end - full.end;
    end = full.end;
  }
  state.chartZoom.start = clamp(start, full.start, full.end);
  state.chartZoom.end = clamp(end, full.start, full.end);
  renderChart(state.lastResult);
}

function renderVector(result) {
  const canvas = elements.vectorCanvas;
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 20 || rect.height < 20) return;
  canvas.width = Math.max(300, Math.round(rect.width * dpr));
  canvas.height = Math.max(220, Math.round(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const width = rect.width;
  const height = rect.height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#fbfcfb";
  ctx.fillRect(0, 0, width, height);

  const sample = result.samples[result.samples.length - 1];
  if (!sample) return;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.32;
  const rotorElec = normalizeAngle(sample.theta * result.rotorTeeth);
  const commandElec = normalizeAngle(sample.commandMechanical * result.rotorTeeth);
  const currentAngle = Math.atan2(sample.ib, sample.ia);
  const currentMag = Math.hypot(sample.ia, sample.ib) / Math.max(0.1, result.values.currentLimit);

  ctx.strokeStyle = "#dfe5e1";
  ctx.lineWidth = 1;
  for (let ring = 1; ring <= 3; ring += 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, (radius * ring) / 3, 0, TWO_PI);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i += 1) {
    const angle = (TWO_PI * i) / 8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.stroke();
  }

  drawArrow(ctx, cx, cy, rotorElec, radius * 0.86, "#1f2623", "rotor");
  drawArrow(ctx, cx, cy, commandElec, radius, "#b7791f", "cmd");
  drawArrow(ctx, cx, cy, currentAngle, radius * clamp(currentMag, 0, 1.25), "#0f766e", "I");

  ctx.fillStyle = "#33413c";
  ctx.font = "12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`Ia ${formatNumber(sample.ia, 2)} A`, 14, height - 54);
  ctx.fillText(`Ib ${formatNumber(sample.ib, 2)} A`, 14, height - 36);
  ctx.fillText(`err ${formatNumber(sample.errorSteps, 2)} step`, 14, height - 18);
  elements.timeReadout.textContent = `${formatNumber(sample.t, 3)} s`;
}

function drawArrow(ctx, cx, cy, angle, length, color, label) {
  const x = cx + Math.cos(angle) * length;
  const y = cy + Math.sin(angle) * length;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, TWO_PI);
  ctx.fill();
  ctx.font = "12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y - 10);
}

function renderSamples(result) {
  const samples = result.samples;
  const stride = Math.max(1, Math.floor(samples.length / 26));
  const selected = samples.filter((_, index) => index % stride === 0).slice(0, 28);
  elements.sampleCount.textContent = `${samples.length} samples`;
  elements.sampleRows.innerHTML = selected
    .map(
      (sample) => `
      <tr>
        <td>${formatNumber(sample.t * 1000, 1)}</td>
        <td>${sample.commandPulse}</td>
        <td>${formatNumber(sample.rpm, 1)}</td>
        <td>${formatNumber(sample.errorSteps, 3)}</td>
        <td>${formatNumber(sample.ia, 3)}</td>
        <td>${formatNumber(sample.ib, 3)}</td>
        <td>${formatNumber(sample.torqueAvg ?? sample.torque, 3)}</td>
      </tr>`
    )
    .join("");
}

function getCanvasLocalPoint(event) {
  const canvas = elements.chartCanvas;
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
    width: rect.width,
    height: rect.height,
  };
}

function isPointInChartArea(point) {
  const area = getChartArea(point.width, point.height);
  return point.x >= area.left && point.x <= area.right && point.y >= area.top && point.y <= area.bottom;
}

function handleChartPointerDown(event) {
  if (!state.lastResult?.samples?.length) return;
  const point = getCanvasLocalPoint(event);
  if (!isPointInChartArea(point)) return;
  state.chartZoom.dragging = true;
  state.chartZoom.dragStartX = point.x;
  state.chartZoom.dragCurrentX = point.x;
  elements.chartCanvas.setPointerCapture?.(event.pointerId);
}

function handleChartPointerMove(event) {
  if (!state.chartZoom.dragging || !state.lastResult) return;
  const point = getCanvasLocalPoint(event);
  state.chartZoom.dragCurrentX = clamp(point.x, CHART_AREA.left, point.width - CHART_AREA.right);
  renderChart(state.lastResult);
}

function handleChartPointerUp(event) {
  if (!state.chartZoom.dragging || !state.lastResult?.samples?.length) return;
  const point = getCanvasLocalPoint(event);
  const startX = state.chartZoom.dragStartX;
  const endX = clamp(point.x, CHART_AREA.left, point.width - CHART_AREA.right);
  state.chartZoom.dragging = false;
  elements.chartCanvas.releasePointerCapture?.(event.pointerId);

  if (Math.abs(endX - startX) > 8) {
    const t1 = chartXToTime(startX, state.lastResult.samples, point.width, point.height);
    const t2 = chartXToTime(endX, state.lastResult.samples, point.width, point.height);
    state.chartZoom.start = Math.min(t1, t2);
    state.chartZoom.end = Math.max(t1, t2);
  }
  renderChart(state.lastResult);
}


function getLoadFieldElements() {
  return Array.from(document.querySelectorAll("[data-load-field]"));
}

function readLoadWorksheetValues() {
  const values = { ...LOAD_WORKSHEET_DEFAULTS, ...state.loadWorksheet };
  getLoadFieldElements().forEach((field) => {
    const key = field.dataset.loadField;
    if (!key) return;
    if (field.tagName === "SELECT") {
      values[key] = field.value;
    } else {
      const parsed = parseUserNumber(field.value);
      values[key] = parsed.valid ? parsed.value : values[key];
    }
  });
  state.loadWorksheet = values;
  return values;
}

function writeLoadWorksheetValues(values = state.loadWorksheet) {
  getLoadFieldElements().forEach((field) => {
    const key = field.dataset.loadField;
    if (!key || values[key] === undefined) return;
    field.value = field.tagName === "SELECT" ? values[key] : formatInputNumber(values[key]);
  });
  state.loadWorksheet = { ...LOAD_WORKSHEET_DEFAULTS, ...values };
}

function worksheetCurveXFromFullStepPps(curve, fullStepPps, values = state.values) {
  if (!curve || !Number.isFinite(fullStepPps)) return NaN;
  if (curve.xKind === "rpm") return (fullStepPps / Math.max(1e-9, stepsPerRevFor(values))) * 60;
  if (getEffectiveCurveRateBasis(curve) === "full_step_pps") return fullStepPps;
  return fullStepPps * Math.max(1, Number(values.microsteps) || 1);
}

function getWorksheetAvailableTorque(fullStepPps, manualAvailableTorqueNm) {
  const manual = Number(manualAvailableTorqueNm);
  if (Number.isFinite(manual) && manual > 0) {
    return { value: manual, source: "入力した比較モータトルク" };
  }
  const curve = getSelectedTorqueCurve();
  if (curve) {
    const x = worksheetCurveXFromFullStepPps(curve, fullStepPps);
    const lookup = lookupTorqueCurve(curve, x);
    if (lookup && Number.isFinite(lookup.yNm)) {
      return { value: lookup.yNm, source: `速度-トルク曲線 ${curve.label}${lookup.extrapolated ? " / 範囲外端点" : ""}` };
    }
  }
  const available = (Math.max(0, state.values.holdingTorque) / Math.SQRT2) * Math.max(0, state.values.currentLimit) / Math.max(0.1, state.values.ratedCurrent);
  return { value: available, source: "保持トルク/√2×電流比の概算（正弦波駆動換算）" };
}

function calculateLoadWorksheet() {
  const values = readLoadWorksheetValues();
  const g = 9.807;
  const mechanism = values.mechanism || "belt_pulley";
  const massKg = Math.max(0, values.massKg);
  const externalForceN = finiteOr(values.externalForceN, 0);
  const slopeRad = (finiteOr(values.slopeDeg, 0) * Math.PI) / 180;
  const mu = Math.max(0, finiteOr(values.frictionCoef, 0));
  const pulleyDiameterM = Math.max(1e-6, finiteOr(values.pulleyDiameterMm, 1) / 1000);
  const screwLeadM = Math.max(1e-6, finiteOr(values.screwLeadMm, 1) / 1000);
  const radiusM = pulleyDiameterM / 2;
  const efficiency = clamp(finiteOr(values.efficiency, 0.9), 0.05, 1);
  // 減速比 i: モータ回転 / 機構入力軸回転（>1で減速）。ギア効率はη_Gとして機構効率ηと分離。
  const gearI = clamp(finiteOr(values.gearRatioI, 1), 0.05, 1000);
  const gearEff = clamp(finiteOr(values.gearEff, 1), 0.05, 1);
  const preloadForceN = Math.max(0, finiteOr(values.preloadForceN, 0));
  const preloadMu0 = Math.max(0, finiteOr(values.preloadFrictionCoef, 0));
  const speedMps = Math.max(0, finiteOr(values.speedMmS, 0) / 1000);
  const stepsPerRev = stepsPerRevFor(state.values);
  const stepRad = (state.values.stepAngleDeg * Math.PI) / 180;
  const rotorInertia = Math.max(0, state.values.rotorInertiaE4) * 1e-4;
  const extraInertia = Math.max(0, finiteOr(values.extraInertiaE6, 0)) * 1e-6;

  const directionForce = externalForceN + massKg * g * (Math.sin(slopeRad) + mu * Math.cos(slopeRad));
  // 方向固定(重力)成分。シミュレータの受動摩擦負荷モデルでは表現できないため、反映時の警告判定に使う。
  const gravityForceN = massKg * g * Math.sin(slopeRad);
  let outputLoadTorqueBeforeEfficiency = 0;
  let motorLoadTorque = 0;
  let linearInertia = 0;
  let revPerSec = 0;
  let loadTorqueFormula = "";
  let geometryLabel = "";
  let geometryValue = 0;

  let gravityTorqueMotor = 0;
  if (mechanism === "ball_screw") {
    gravityTorqueMotor = gravityForceN * screwLeadM / (2 * Math.PI * efficiency);
    outputLoadTorqueBeforeEfficiency = directionForce * screwLeadM / (2 * Math.PI);
    const preloadTorque = preloadMu0 * preloadForceN * screwLeadM / (2 * Math.PI);
    motorLoadTorque = outputLoadTorqueBeforeEfficiency / efficiency + preloadTorque;
    linearInertia = massKg * Math.pow(screwLeadM / (2 * Math.PI), 2);
    revPerSec = speedMps / Math.max(1e-12, screwLeadM);
    loadTorqueFormula = "TL = F·P_B/(2π·η) + μ0·F0·P_B/(2π)";
    geometryLabel = "ボールねじリード";
    geometryValue = values.screwLeadMm;
  } else {
    gravityTorqueMotor = gravityForceN * radiusM / efficiency;
    outputLoadTorqueBeforeEfficiency = directionForce * radiusM;
    motorLoadTorque = outputLoadTorqueBeforeEfficiency / efficiency;
    linearInertia = massKg * radiusM * radiusM;
    revPerSec = speedMps / Math.max(1e-12, Math.PI * pulleyDiameterM);
    loadTorqueFormula = "TL = F·D/(2η)";
    geometryLabel = mechanism === "timing_belt" ? "タイミングプーリ径" : "プーリ径";
    geometryValue = values.pulleyDiameterMm;
  }

  // ここまでの量は機構入力軸（プーリ/ねじ軸）基準。減速段を介してモータ軸へ換算する。
  const mechShaftTorque = motorLoadTorque;
  motorLoadTorque = mechShaftTorque / (gearI * gearEff);
  gravityTorqueMotor = gravityTorqueMotor / (gearI * gearEff);
  const rpmMech = revPerSec * 60;
  const revPerSecMotor = revPerSec * gearI;
  const rpm = revPerSecMotor * 60;
  const fullStepPps = revPerSecMotor * stepsPerRev;
  const inputStepPps = fullStepPps * Math.max(1, Number(state.values.microsteps) || 1);
  const loadInertiaMech = linearInertia + extraInertia;
  const loadInertia = loadInertiaMech / (gearI * gearI);
  const totalInertia = rotorInertia + loadInertia;
  let accelTimeS = Math.max(1e-6, values.accelTimeMs / 1000);
  let angularAcceleration;
  let accelNote;
  if (values.mode === "time") {
    // モータ軸の角加速度 = 機構軸角加速度 × i
    if (mechanism === "ball_screw") {
      angularAcceleration = ((2 * Math.PI * revPerSec) / accelTimeS) * gearI;
    } else {
      angularAcceleration = (speedMps / Math.max(1e-12, radiusM) / accelTimeS) * gearI;
    }
    accelNote = `加速時間 ${formatRounded(accelTimeS * 1000, 0)} ms${gearI !== 1 ? "、モータ軸換算" : ""}`;
  } else {
    // 自起動の加速トルク標準式 Ta = (J0+JL)·θs·f² (θs[rad], f[Hz])。
    // 旧版は /2 が入っており、必要加速トルクを標準式の半分(非保守側)に評価していた。
    angularAcceleration = stepRad * fullStepPps * fullStepPps;
    accelTimeS = fullStepPps > 0 ? 1 / fullStepPps : 0;
    accelNote = `自起動/f²式、等価加速時間 ${formatRounded(accelTimeS * 1000, 0)} ms`;
  }
  const accelTorque = totalInertia * angularAcceleration;
  const requiredTorque = motorLoadTorque + accelTorque;
  const targetSafety = Math.max(0, values.safetyFactorTarget);
  const requiredTorqueWithSafety = requiredTorque * targetSafety;
  const available = getWorksheetAvailableTorque(fullStepPps, values.availableTorqueNm);
  const margin = available.value / Math.max(1e-12, Math.abs(requiredTorque));
  const inertiaRatio = loadInertia / Math.max(1e-12, rotorInertia);

  return {
    values,
    mechanism,
    directionForce,
    gravityForceN,
    gravityTorqueMotor,
    outputLoadTorqueBeforeEfficiency,
    mechShaftTorque,
    gearI,
    gearEff,
    rpmMech,
    loadInertiaMech,
    motorLoadTorque,
    revPerSec,
    rpm,
    fullStepPps,
    inputStepPps,
    linearInertia,
    extraInertia,
    loadInertia,
    rotorInertia,
    totalInertia,
    angularAcceleration,
    accelTorque,
    requiredTorque,
    requiredTorqueWithSafety,
    availableTorque: available.value,
    availableSource: available.source,
    margin,
    targetSafety,
    inertiaRatio,
    accelNote,
    loadTorqueFormula,
    geometryLabel,
    geometryValue,
    screwLeadM,
    pulleyDiameterM,
    preloadForceN,
    preloadMu0,
    speedMps,
  };
}

function loadCalcRow(label, value, sub = "") {
  return `<tr><th class="text">${escapeHtml(label)}</th><td>${value}</td><td class="text">${escapeHtml(sub)}</td></tr>`;
}

function mathFrac(numerator, denominator) {
  return `<span class="frac"><span class="frac-num">${numerator}</span><span class="frac-den">${denominator}</span></span>`;
}

function fmtLoad(value, digits = 3) {
  if (!Number.isFinite(value)) return "n/a";
  const abs = Math.abs(value);
  if (abs === 0) return "0";
  if (abs < 0.001) return value.toExponential(2);
  if (abs < 0.01) return value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  if (abs < 1) return value.toFixed(digits).replace(/0+$/, "").replace(/\.$/, "");
  if (abs < 100) return value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return value.toFixed(0);
}

function mathFraction(top, bottom) {
  return `<span class="frac"><span>${top}</span><span>${bottom}</span></span>`;
}

function fractionHtml(numerator, denominator) {
  return `<span class="frac"><span class="frac-num">${numerator}</span><span class="frac-den">${denominator}</span></span>`;
}

function renderReadableEquations(c) {
  if (!elements.loadEquationCards) return;
  const frac = (top, bottom) => `<span class="frac"><span class="frac-num">${top}</span><span class="frac-den">${bottom}</span></span>`;
  const sq = (html) => `<span class="paren">(</span>${html}<span class="paren">)</span><sup>2</sup>`;
  const eqs = [];
  eqs.push({
    title: "運転方向荷重",
    eq: `<i>F</i> = <i>F</i><sub>A</sub> + <i>m</i><i>g</i>(sinθ + μ cosθ)`,
    tex: String.raw`F = F_A + mg(\sin\theta + \mu\cos\theta)`,
    note: "水平: θ=0°、垂直: θ=90°。",
  });
  if (c.mechanism === "ball_screw") {
    eqs.push({
      title: "負荷トルク",
      eq: `<i>T</i><sub>L</sub> = ${frac(`<i>F</i><i>P</i><sub>B</sub>`, `2πη`)} + ${frac(`μ<sub>0</sub><i>F</i><sub>0</sub><i>P</i><sub>B</sub>`, `2π`)}`,
      tex: String.raw`T_L = \frac{F P_B}{2\pi\eta} + \frac{\mu_0 F_0 P_B}{2\pi}`,
      note: "ねじ効率と予圧摩擦を含む。",
    });
    eqs.push({
      title: "直動質量の慣性換算",
      eq: `<i>J</i><sub>linear</sub> = <i>m</i>${sq(frac(`<i>P</i><sub>B</sub>`, `2π`))}`,
      tex: String.raw`J_{linear} = m\left(\frac{P_B}{2\pi}\right)^2`,
      note: "直動質量をモータ軸の慣性へ換算。",
    });
    eqs.push({
      title: "回転数換算",
      eq: `<i>n</i> = ${frac(`<i>v</i>`, `<i>P</i><sub>B</sub>`)}`,
      tex: String.raw`n = \frac{v}{P_B}`,
      note: "リード1回転分の移動量で割る。",
    });
  } else {
    eqs.push({
      title: "負荷トルク",
      eq: `<i>T</i><sub>L</sub> = ${frac(`<i>F</i><i>D</i>`, `2η`)}`,
      tex: String.raw`T_L = \frac{F D}{2\eta}`,
      note: "プーリ半径D/2と効率ηで換算。",
    });
    eqs.push({
      title: "直動質量の慣性換算",
      eq: `<i>J</i><sub>linear</sub> = <i>m</i>${sq(frac(`<i>D</i>`, `2`))}`,
      tex: String.raw`J_{linear} = m\left(\frac{D}{2}\right)^2`,
      note: "ベルト移動質量を回転慣性へ換算。",
    });
    eqs.push({
      title: "回転数換算",
      eq: `<i>n</i> = ${frac(`<i>v</i>`, `π<i>D</i>`)}`,
      tex: String.raw`n = \frac{v}{\pi D}`,
      note: "プーリ周長で割る。",
    });
  }
  eqs.push({
    title: "加速トルク",
    eq: c.values.mode === "time" ? `<i>T</i><sub>a</sub> = <i>J</i><sub>total</sub> α` : `<i>T</i><sub>a</sub> = <i>J</i><sub>total</sub> θ<sub>s</sub><i>f</i><sup>2</sup>`,
    tex: c.values.mode === "time" ? String.raw`T_a = J_{total}\,\alpha` : String.raw`T_a = J_{total}\,\theta_s f^2`,
    note: c.values.mode === "time" ? "加速時間からαを計算。" : "fはフルステップ相当PPS。",
  });
  eqs.push({
    title: "必要トルク",
    eq: `<i>T</i><sub>M</sub> = (<i>T</i><sub>L</sub> + <i>T</i><sub>a</sub>) <i>S</i><sub>f</sub>`,
    tex: String.raw`T_M = (T_L + T_a)\,S_f`,
    note: "安全率込みの必要トルク。",
  });
  elements.loadEquationCards.innerHTML = eqs.map((item) => `<article class="equation-card"><h4>${escapeHtml(item.title)}</h4><div class="equation-display${item.tex ? " math-upgrade" : ""}"${item.tex ? ` data-tex="${escapeHtml(item.tex)}"` : ""}>${item.eq}</div><p>${escapeHtml(item.note)}</p></article>`).join("");
  upgradeMathIn(elements.loadEquationCards);
}

function renderVariableLegend(c) {
  if (!elements.loadVariableLegend) return;
  const vars = [
    ["F<sub>A</sub>", "外力 [N]", "運動方向に加わる外力。"],
    ["m", "移動質量 [kg]", "テーブルとワークの総重量。"],
    ["θ", "傾斜角 [deg]", "水平0°、垂直90°。"],
    ["μ", "摺動摩擦係数 [-]", "ガイド、ベルト、ねじ周辺の摩擦係数。"],
    [c.mechanism === "ball_screw" ? "P<sub>B</sub>" : "D", c.mechanism === "ball_screw" ? "ボールねじリード [m/rev]" : "最終段プーリ径 [m]", c.mechanism === "ball_screw" ? "ねじ軸1回転あたりの直線移動量。" : "トルク換算に使う最終段の直径。"],
    ["η", "機構効率 [-]", "ねじ・ベルト等の機構の効率。ギア効率とは別。"],
    ["i", "減速比 [-]", "モータ回転/機構入力軸回転。>1で減速。速度×i、トルク÷(i·η_G)、慣性÷i²。"],
    ["η<sub>G</sub>", "ギア効率 [-]", "減速段の効率。直結なら1。"],
    ["F<sub>0</sub>", "予圧荷重 [N]", "ボールねじの予圧。不要なら0。"],
    ["μ<sub>0</sub>", "予圧摩擦係数 [-]", "予圧ナットの摩擦係数。"],
    ["J<sub>rotor</sub>", "ロータ慣性 [kg·m²]", "モータ単体の慣性。"],
    ["J<sub>load</sub>", "負荷慣性 [kg·m²]", "負荷をモータ軸へ換算した慣性。"],
    ["T<sub>L</sub>", "負荷トルク [N·m]", "定速運転に必要なトルク。"],
    ["T<sub>a</sub>", "加速トルク [N·m]", "加速に必要なトルク。"],
    ["S<sub>f</sub>", "安全率 [-]", "既定値は2.0。"],
  ];
  elements.loadVariableLegend.innerHTML = vars
    .map(([sym, unit, note]) => `<div class="var-item"><b>${sym}</b><span>${escapeHtml(unit)}</span><p>${escapeHtml(note)}</p></div>`)
    .join("");
}

function renderLoadExamples(c) {
  if (!elements.loadExamplesBox) return;
  const examples = [
    {
      title: "負荷トルク",
      text: `F=${formatRounded(c.directionForce, 2)} N、T_L=${formatRounded(c.motorLoadTorque, 4)} N·m`,
    },
    {
      title: "加速トルク",
      text: `J_total=${formatSig(c.totalInertia, 3)} kg·m²、α=${formatRounded(c.angularAcceleration, 0)} rad/s²、T_a=${formatRounded(c.accelTorque, 4)} N·m`,
    },
    {
      title: "必要トルク",
      text: `T_M=${formatRounded(c.requiredTorqueWithSafety, 4)} N·m、余裕率=${formatRounded(c.margin, 2)}×`,
    },
  ];
  elements.loadExamplesBox.innerHTML = examples.map((item) => `<article class="example-card"><h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.text)}</p></article>`).join("");
}

function setupCanvasForCssSize(canvas, minWidth = 300, minHeight = 220) {
  if (!canvas) return null;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(minWidth, Math.round(rect.width || canvas.width));
  const height = Math.max(minHeight, Math.round(rect.height || canvas.height));
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

function drawArrow2(ctx, x1, y1, x2, y2, color, label) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const a = 8;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - a * Math.cos(angle - 0.4), y2 - a * Math.sin(angle - 0.4));
  ctx.lineTo(x2 - a * Math.cos(angle + 0.4), y2 - a * Math.sin(angle + 0.4));
  ctx.closePath();
  ctx.fill();
  if (label) {
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillText(label, (x1 + x2) / 2, (y1 + y2) / 2 - 6);
  }
}

function renderMechanismDiagram(c) {
  // 傾斜が大きいほど縦の余白が必要になるため、キャンバスのCSS高さ自体を伸ばす。
  // （45°で「収まるが窮屈」になる根因は縦余白不足のため、軸長の自動フィットだけでは不十分）
  const preSlope = clamp(Math.abs(finiteOr(c.values.slopeDeg, 0)) / 90, 0, 1);
  const autoHeight = Math.round(250 + preSlope * 130);
  const cssHeight = Number.isFinite(state.mechanismHeightManual) ? clamp(state.mechanismHeightManual, 220, 520) : autoHeight;
  if (elements.mechanismCanvas) {
    elements.mechanismCanvas.style.height = `${cssHeight}px`;
  }
  const heightSlider = document.getElementById("mechanismHeight");
  if (heightSlider && document.activeElement !== heightSlider) heightSlider.value = String(cssHeight);
  const setup = setupCanvasForCssSize(elements.mechanismCanvas, 360, cssHeight);
  if (!setup) return;
  const { ctx, width, height } = setup;
  const userZoom = clamp(finiteOr(state.mechanismZoom, 1), 0.5, 1.6);
  const TEAL = "#0f766e", AMBER = "#b7791f", INK = "#33413c", BLUE = "#2454a6", LINE = "#cfd8d3", RED = "#b42318";
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#fbfcfb";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = LINE;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  ctx.font = "12px system-ui, sans-serif";

  const slopeDeg = clamp(finiteOr(c.values.slopeDeg, 0), -90, 90);
  const slopeRad = (slopeDeg * Math.PI) / 180;
  const hasGear = Math.abs(c.gearI - 1) > 1e-9 || Math.abs(c.gearEff - 1) > 1e-9;

  // 自動水平センタリング: 垂直に近い傾斜では描画が左に寄り右が空くため、
  // 推定描画幅からセンタリング量を求める。さらに手動パン（原点調整）を加算。
  const estPivotX = 122; // モータ+直結シャフトの概算（ギア有時は+80程度だが概算で十分）
  const estCos = Math.abs(Math.cos((clamp(finiteOr(c.values.slopeDeg, 0), -90, 90) * Math.PI) / 180));
  const estContentRight = estPivotX + estCos * (width - estPivotX - 32) * 0.6 + 140;
  const autoCenterX = clamp((width - estContentRight) / 2, 0, width * 0.35);
  const panX = clamp(finiteOr(state.mechanismPanX, 0), -300, 300);
  const panY = clamp(finiteOr(state.mechanismPanY, 0), -200, 200);
  ctx.save();
  ctx.translate(autoCenterX + panX, panY);
  const zoomCx = width * 0.5, zoomCy = height * 0.55;
  ctx.translate(zoomCx, zoomCy);
  ctx.scale(userZoom, userZoom);
  ctx.translate(-zoomCx, -zoomCy);

  // --- 駆動列（左）: モータ → ギア → 機構入力軸 ---
  // 傾斜時の自動フィット: 上り傾斜はピボットを下げて上方向の余白を確保し、
  // 下り傾斜は上げる。これでθ=90°（垂直ねじ）でもワークが画面外に出ない。
  const slopeFrac = clamp(Math.abs(slopeDeg) / 90, 0, 1);
  const trainY = slopeDeg > 5
    ? Math.min(height - 56, height * 0.62 + slopeFrac * height * 0.24)
    : slopeDeg < -5
      ? Math.max(72, height * 0.62 - slopeFrac * height * 0.28)
      : height * 0.62;
  const motorX = 16, motorW = 56, motorH = 44;
  ctx.fillStyle = "#eef4f2";
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 2;
  ctx.fillRect(motorX, trainY - motorH / 2, motorW, motorH);
  ctx.strokeRect(motorX, trainY - motorH / 2, motorW, motorH);
  ctx.fillStyle = TEAL;
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.fillText("M", motorX + 23, trainY + 5);
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillStyle = INK;
  if (trainY > height - 84) {
    ctx.fillText(`${formatNumber(c.rpm, 0)} rpm`, motorX, trainY - motorH / 2 - 8);
  } else {
    ctx.fillText(`${formatNumber(c.rpm, 0)} rpm`, motorX, trainY + motorH / 2 + 14);
  }

  let shaftX = motorX + motorW;
  const drawShaft = (x1, x2) => {
    ctx.strokeStyle = "#7f8b86";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x1, trainY);
    ctx.lineTo(x2, trainY);
    ctx.stroke();
  };
  if (hasGear) {
    drawShaft(shaftX, shaftX + 14);
    const gx = shaftX + 14, gw = 64, gh = 52;
    ctx.fillStyle = "#fdf6ea";
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 2;
    ctx.fillRect(gx, trainY - gh / 2, gw, gh);
    ctx.strokeRect(gx, trainY - gh / 2, gw, gh);
    ctx.fillStyle = AMBER;
    ctx.fillText(`i=${formatNumber(c.gearI, 2)}`, gx + 8, trainY - 4);
    ctx.fillText(`ηG=${formatNumber(c.gearEff, 2)}`, gx + 8, trainY + 14);
    shaftX = gx + gw;
    drawShaft(shaftX, shaftX + 14);
    shaftX += 14;
    ctx.fillStyle = INK;
    ctx.fillText(`${formatNumber(c.rpmMech, 0)} rpm`, shaftX - 44, trainY + gh / 2 + 14);
  } else {
    drawShaft(shaftX, shaftX + 26);
    shaftX += 26;
    ctx.fillStyle = "#8b948f";
    ctx.fillText("直結", shaftX - 24, trainY - 10);
  }

  // --- 機構部（右）: 傾斜角 θ だけ回転させた直動軸 ---
  const pivotX = shaftX, pivotY = trainY;
  // 軸長を水平・垂直の両方の余白に収まるよう決める。
  // 垂直方向はナット/搬送物と速度矢印のはみ出し分（約70px）を見込む。
  const horizAvail = width - pivotX - 32;
  const vertAvail = slopeDeg >= 0 ? pivotY - 30 : height - pivotY - 36;
  const absSin = Math.abs(Math.sin(slopeRad));
  const absCos = Math.abs(Math.cos(slopeRad));
  let axisLen = horizAvail;
  if (absSin > 0.02) {
    axisLen = Math.min(
      absCos > 0.1 ? horizAvail / absCos : Infinity,
      Math.max(60, (vertAvail - 70) / absSin)
    );
  }
  axisLen = clamp(axisLen, 60, horizAvail);
  if (Math.abs(slopeDeg) > 0.5) {
    // θ円弧
    ctx.strokeStyle = "#8b948f";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(pivotX + 70, pivotY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, 46, -slopeRad, 0, slopeRad < 0);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(`θ=${formatNumber(slopeDeg, 0)}°`, pivotX + 50, pivotY - 8 * Math.sign(slopeDeg || 1));
  }

  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(-slopeRad);
  const blockCenter = { local: axisLen * 0.55 };

  if (c.mechanism === "ball_screw") {
    // ねじ軸
    ctx.strokeStyle = "#7f8b86";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(axisLen, 0);
    ctx.stroke();
    ctx.strokeStyle = "#4a554f";
    ctx.lineWidth = 1.1;
    for (let x = 8; x < axisLen - 8; x += 13) {
      ctx.beginPath();
      ctx.moveTo(x, -7);
      ctx.lineTo(x + 7, 7);
      ctx.stroke();
    }
    // ナット+テーブル
    const bx = blockCenter.local;
    ctx.fillStyle = BLUE;
    ctx.fillRect(bx - 34, -24, 68, 22);
    ctx.fillStyle = "#fff";
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillText(`m=${formatNumber(c.values.massKg, 1)} kg`, bx - 28, -9);
    // リード矢印
    drawArrow2(ctx, axisLen * 0.1, 26, axisLen * 0.1 + 36, 26, AMBER, `P_B=${formatNumber(c.values.screwLeadMm, 1)}mm`);
  } else {
    // ベルト: 駆動プーリ（左）と従動プーリ（右）
    const r = 20;
    const p1 = r + 2, p2 = axisLen - r - 6;
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 3;
    [p1, p2].forEach((px) => {
      ctx.beginPath();
      ctx.arc(px, 0, r, 0, TWO_PI);
      ctx.stroke();
    });
    ctx.strokeStyle = "#7f8b86";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p1, -r);
    ctx.lineTo(p2, -r);
    ctx.moveTo(p1, r);
    ctx.lineTo(p2, r);
    ctx.stroke();
    // D矢印（駆動プーリ径）
    drawArrow2(ctx, p1 - r - 4, -r, p1 - r - 4, r, AMBER, "");
    ctx.fillStyle = AMBER;
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillText(`D=${formatNumber(c.values.pulleyDiameterMm, 1)}mm`, p1 - r, r + 16);
    // 搬送物
    const bx = blockCenter.local;
    ctx.fillStyle = BLUE;
    ctx.fillRect(bx - 30, -r - 26, 60, 24);
    ctx.fillStyle = "#fff";
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillText(`m=${formatNumber(c.values.massKg, 1)} kg`, bx - 25, -r - 10);
  }

  // 速度矢印（軸方向）
  const vy = c.mechanism === "ball_screw" ? -40 : -58;
  drawArrow2(ctx, blockCenter.local - 8, vy, blockCenter.local + 44, vy, TEAL, `v=${formatNumber(c.values.speedMmS, 0)}mm/s`);
  // 外力（軸方向逆向き）
  if (Math.abs(finiteOr(c.values.externalForceN, 0)) > 1e-9) {
    drawArrow2(ctx, blockCenter.local + 50, vy + 16, blockCenter.local + 6, vy + 16, RED, `F_A=${formatNumber(c.values.externalForceN, 1)}N`);
  }
  ctx.restore();

  // 重力矢印（グローバル鉛直、傾斜時のみ）
  if (Math.abs(slopeDeg) > 0.5 && c.values.massKg > 0) {
    const gx = pivotX + Math.cos(slopeRad) * blockCenter.local;
    const gy = pivotY - Math.sin(slopeRad) * blockCenter.local;
    drawArrow2(ctx, gx, gy + 6, gx, gy + 44, RED, "mg");
  }
  ctx.restore();

  // ヘッダ・脚注
  ctx.fillStyle = INK;
  ctx.font = "12.5px system-ui, sans-serif";
  const title = c.mechanism === "ball_screw" ? "ボールねじ直動" : c.mechanism === "timing_belt" ? "タイミングベルト搬送" : "ベルト / プーリ搬送";
  ctx.fillText(title, 14, 20);
  ctx.fillStyle = "#5d685f";
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillText(`μ=${formatNumber(c.values.frictionCoef, 2)} / η=${formatNumber(c.values.efficiency, 2)}${c.preloadForceN > 0 ? ` / F0=${formatNumber(c.preloadForceN, 0)}N` : ""}`, 14, height - 12);

  elements.mechanismCaption.textContent = c.mechanism === "ball_screw"
    ? `リード P_B でトルク・慣性を換算${c.preloadForceN > 0 ? "（予圧項を加算）" : ""}。${hasGear ? `減速段 i=${formatNumber(c.gearI, 2)} を介してモータ軸へ。` : "モータ直結。"}${Math.abs(slopeDeg) > 0.5 ? "傾斜の重力成分は上昇方向の計算にのみ有効。" : ""}`
    : `最終段プーリ径 D でトルク・慣性を換算。${hasGear ? `減速段 i=${formatNumber(c.gearI, 2)} を介してモータ軸へ。` : "モータ直結。"}${Math.abs(slopeDeg) > 0.5 ? "傾斜の重力成分は上昇方向の計算にのみ有効。" : ""}`;
}

function renderMotionPattern(c) {
  const setup = setupCanvasForCssSize(elements.motionPatternCanvas, 360, 250);
  if (!setup) return;
  const { ctx, width, height } = setup;
  const TEAL = "#0f766e", INK = "#33413c", BLUE = "#2454a6", GRID = "#e4e9e5", LINE = "#cfd8d3";
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#fbfcfb";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = LINE;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  const left = 56, right = width - 16, top = 30, bottom = height - 40;
  const vMax = Math.max(1e-6, c.values.speedMmS);
  const isTime = c.values.mode === "time";
  const t1 = isTime ? Math.max(0.001, c.values.accelTimeMs / 1000) : Math.max(0.001, c.accelTimeS || 0.001);
  const cruise = Math.max(t1 * 1.6, 0.08);
  const total = t1 + cruise;
  const xOf = (t) => left + (t / total) * (right - left);
  const yOf = (v) => bottom - (v / vMax) * (bottom - top);

  // グリッド
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1;
  for (let frac = 0.25; frac < 1.01; frac += 0.25) {
    ctx.beginPath();
    ctx.moveTo(left, yOf(vMax * frac));
    ctx.lineTo(right, yOf(vMax * frac));
    ctx.stroke();
  }
  // 軸
  ctx.strokeStyle = "#9aa7a1";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(left, top - 8);
  ctx.lineTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.stroke();

  // 加速区間のシェード
  ctx.fillStyle = "rgba(15, 118, 110, 0.08)";
  ctx.fillRect(xOf(0), top, xOf(t1) - xOf(0), bottom - top);

  // vmax 破線
  ctx.strokeStyle = "#b7791f";
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(left, yOf(vMax));
  ctx.lineTo(right, yOf(vMax));
  ctx.stroke();
  ctx.setLineDash([]);

  // 速度プロファイル
  ctx.strokeStyle = BLUE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (isTime) {
    ctx.moveTo(xOf(0), yOf(0));
    ctx.lineTo(xOf(t1), yOf(vMax));
    ctx.lineTo(xOf(total), yOf(vMax));
  } else {
    // 自起動: パルス速度fで即時起動（等価加速時間 1/f）
    ctx.moveTo(xOf(0), yOf(0));
    ctx.lineTo(xOf(t1), yOf(vMax));
    ctx.lineTo(xOf(total), yOf(vMax));
  }
  ctx.stroke();

  // ラベル群（背景付きで線との重なりを防ぎ、左上の密集を避けて配置を分散）
  const textWithBg = (text, x, y, color = INK, font = "11px system-ui, sans-serif") => {
    ctx.font = font;
    const w = ctx.measureText(text).width;
    ctx.fillStyle = "rgba(251, 252, 251, 0.88)";
    ctx.fillRect(x - 3, y - 11, w + 6, 15);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };
  textWithBg("速度 [mm/s]", left + 6, top - 14, INK, "12px system-ui, sans-serif");
  textWithBg("時間", right - 30, bottom + 16, INK, "12px system-ui, sans-serif");
  // vラベルは右端・破線の下（左上のα表記との衝突を回避）
  textWithBg(`v=${formatNumber(vMax, 1)} mm/s`, right - 118, yOf(vMax) + 16, "#b7791f");
  textWithBg(isTime ? `t_acc=${formatNumber(c.values.accelTimeMs, 0)} ms` : `等価 1/f=${formatNumber(t1 * 1000, 1)} ms`, Math.max(left + 4, xOf(t1 / 2) - 32), bottom + 16, TEAL);
  textWithBg(`α=${formatSig(c.angularAcceleration, 3)} rad/s²（モータ軸）`, left + 8, top + 10);
  const gearText = Math.abs(c.gearI - 1) > 1e-9 ? ` = 機構 ${formatNumber(c.rpmMech, 1)} rpm × i${formatNumber(c.gearI, 2)}` : "";
  // v到達時の行は加速線・軸と重ならないよう、プロット下端から1行分上げて背景付きで描く
  textWithBg(`v到達時: モータ ${formatNumber(c.rpm, 1)} rpm${gearText} / ${formatNumber(c.fullStepPps, 0)} full-step pps`, left + 8, bottom - 14);

  elements.motionPatternCaption.textContent = isTime
    ? "台形加速。シェード部が加速区間で、勾配からモータ軸角加速度 α を計算します。"
    : "自起動/f²式。パルス速度 f で即時起動する想定で、等価加速時間 1/f から α を概算します。実機の台形加速より厳しい評価です。";
}

function renderLoadWorksheet(result = state.lastResult) {
  if (!elements.loadCalcRows) return;
  const c = calculateLoadWorksheet();
  const inertiaWarn = c.inertiaRatio > 30;
  const level = c.margin < 1 ? "danger" : c.margin < c.targetSafety || inertiaWarn ? "warn" : "ok";
  const verdict = c.margin < 1 ? "不足" : c.margin < c.targetSafety ? "安全率不足" : "目標以上";
  const mechLabel = c.mechanism === "ball_screw" ? "ボールねじ" : c.mechanism === "timing_belt" ? "タイミングベルト" : "ベルト / プーリ";
  elements.loadCalcRows.innerHTML = [
    loadCalcRow("機構", mechLabel, c.loadTorqueFormula),
    loadCalcRow("運動方向荷重 F", `${formatRounded(c.directionForce, 3)} N`, "F = F_A + m g (sinθ + μ cosθ)"),
    loadCalcRow(c.geometryLabel, c.mechanism === "ball_screw" ? `${formatRounded(c.geometryValue, 1)} mm/rev` : `${formatRounded(c.geometryValue, 1)} mm`, c.mechanism === "ball_screw" ? "リード" : "最終段直径"),
    loadCalcRow("機構負荷トルク（効率前）", `${formatRounded(c.outputLoadTorqueBeforeEfficiency, 4)} N·m`, c.mechanism === "ball_screw" ? "F P_B / 2π" : "F D / 2"),
    loadCalcRow("機構軸負荷トルク", `${formatRounded(c.mechShaftTorque, 4)} N·m`, c.loadTorqueFormula),
    loadCalcRow("減速段", `i=${formatRounded(c.gearI, 2)} / η_G=${formatRounded(c.gearEff, 2)}`, "速度×i、トルク÷(i·η_G)、慣性÷i²"),
    loadCalcRow("負荷トルク モータ軸", `${formatRounded(c.motorLoadTorque, 4)} N·m`, "T_mech / (i·η_G)"),
    loadCalcRow("速度換算", `${formatRounded(c.rpm, 2)} rpm（モータ軸）`, `機構軸 ${formatRounded(c.rpmMech, 2)} rpm / full-step ${formatRounded(c.fullStepPps, 0)} pps / STEP入力 ${formatRounded(c.inputStepPps, 0)} pps`),
    loadCalcRow("負荷慣性 モータ軸", `${formatSig(c.loadInertia, 3)} kg·m²`, `機構側 (直動 ${formatSig(c.linearInertia, 3)} + 追加 ${formatSig(c.extraInertia, 3)}) ÷ i²`),
    loadCalcRow("総慣性", `${formatSig(c.totalInertia, 3)} kg·m²`, `ロータ ${formatSig(c.rotorInertia, 3)} + 負荷 ${formatSig(c.loadInertia, 3)}`),
    loadCalcRow("慣性比", `${formatRounded(c.inertiaRatio, 1)}×`, inertiaWarn ? "30×超。起動停止・整定に注意。" : "30×以下の目安内。"),
    loadCalcRow("角加速度", `${formatRounded(c.angularAcceleration, 0)} rad/s²`, c.accelNote),
    loadCalcRow("加速トルク", `${formatRounded(c.accelTorque, 4)} N·m`, "T_a = J_total × α"),
    loadCalcRow("必要トルク", `${formatRounded(c.requiredTorque, 4)} N·m`, "T_req = T_L + T_a"),
    loadCalcRow("必要トルク×安全率", `${formatRounded(c.requiredTorqueWithSafety, 4)} N·m`, `T_M = (T_L + T_a) × S_f、S_f=${formatRounded(c.targetSafety, 2)}`),
    loadCalcRow("比較モータトルク", `${formatRounded(c.availableTorque, 4)} N·m`, c.availableSource),
    loadCalcRow("余裕率", `${formatRounded(c.margin, 2)}×`, `${verdict} / 目標 ${formatRounded(c.targetSafety, 2)}×`),
  ].join("");

  if (elements.loadFormulaBox) {
    elements.loadFormulaBox.className = `load-result-card ${level}`;
    elements.loadFormulaBox.innerHTML = `
      <h3>結論メモ</h3>
      <p>${mechLabel}、速度 <b>${formatRounded(c.values.speedMmS, 1)} mm/s</b>。必要トルク <b>${formatRounded(c.requiredTorque, 4)} N·m</b>、安全率込み <b>${formatRounded(c.requiredTorqueWithSafety, 4)} N·m</b>、比較トルク <b>${formatRounded(c.availableTorque, 4)} N·m</b>、余裕率 <b>${formatRounded(c.margin, 2)}×</b>。</p>
      <p class="muted-line">反映時はRPMを基準にします。マイクロステップを変えた場合、速度を保つようPPSを再計算します${inertiaWarn ? "。慣性比が大きいため、立上がりと整定に注意。" : "。"}</p>
      ${Math.abs(finiteOr(c.values.slopeDeg, 0)) > 1 ? `<p class="muted-line">傾斜 ${formatRounded(c.values.slopeDeg, 0)}° の重力成分 約${formatRounded(c.gravityTorqueMotor, 4)} N·m はこの表の上昇方向計算にのみ有効です。シミュレータへ反映した場合も受動摩擦として扱われ、下降・無励磁保持・ブレーキ要否は評価できません。</p>` : ""}`;
  }
  renderReadableEquations(c);
  renderVariableLegend(c);
  renderLoadExamples(c);
  renderMechanismDiagram(c);
  renderMotionPattern(c);
}

function setLoadWorksheetPreset(key) {
  const preset = LOAD_WORKSHEET_PRESETS[key];
  if (!preset) return;
  // プリセットに無いキーはデフォルトへ戻す。さもないと前のプリセットの値が残留する。
  writeLoadWorksheetValues({ ...LOAD_WORKSHEET_DEFAULTS, ...preset.values });
  renderLoadWorksheet(state.lastResult);
}

function applyLoadWorksheetToSimulator() {
  const c = calculateLoadWorksheet();
  const microsteps = Math.max(1, Number(state.values.microsteps) || 1);
  let accelPps2;
  if (c.values.mode === "time") {
    accelPps2 = c.inputStepPps / Math.max(1e-6, c.values.accelTimeMs / 1000);
  } else {
    accelPps2 = c.fullStepPps * c.fullStepPps * microsteps;
  }
  // ワークシート経由は「搬送速度=機構側の要件」から入っているため、機構軸基準へ切り替える。
  state.values.speedBasis = "mech";
  state.values.targetRpm = Math.max(0.001, c.rpmMech);
  state.lastEditedRate = "rpm";
  state.values.accelPps2 = Math.max(100, accelPps2);
  // ワークシートの減速比をそのまま引き継ぐ。シミュレータ側は
  // Tmotor = loadTorque/(gearRatio×gearEfficiency)、Jmotor = loadInertia/gearRatio² なので、
  // loadTorqueには機構入力軸トルク（ねじ効率・予圧込み）、loadInertiaには機構側慣性を渡す。
  const prevGear = state.values.gearRatio;
  state.values.gearRatio = c.gearI;
  state.values.gearEfficiency = c.gearEff;
  state.values.loadTorque = c.mechShaftTorque;
  state.values.loadInertiaE6 = c.loadInertiaMech * 1e6;
  state.reflectGearNotice = Math.abs(prevGear - c.gearI) > 1e-9 ? { from: prevGear, to: c.gearI } : null;
  state.worksheetReflected = Math.abs(finiteOr(c.values.slopeDeg, 0)) > 1 && c.gravityTorqueMotor > 0
    ? { slopeDeg: c.values.slopeDeg, gravityTorqueMotor: c.gravityTorqueMotor, mechanism: c.mechanism }
    : null;
  syncRateFields("rpm", { forceWrite: true });
  updateSpeedAxisLabel();
  writeControls({ force: true });
  resetChartZoom();
  runAll();
  renderLoadWorksheet(state.lastResult);
}

const mechanismZoomInput = document.getElementById("mechanismZoom");
if (mechanismZoomInput) {
  mechanismZoomInput.addEventListener("input", () => {
    state.mechanismZoom = Number(mechanismZoomInput.value) || 1;
    const readout = document.getElementById("mechanismZoomReadout");
    if (readout) readout.textContent = `${Math.round(state.mechanismZoom * 100)}%`;
    renderMechanismDiagram(calculateLoadWorksheet());
  });
}

["mechanismPanX", "mechanismPanY"].forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener("input", () => {
    state[id] = Number(el.value) || 0;
    renderMechanismDiagram(calculateLoadWorksheet());
  });
});

const mechanismHeightInput = document.getElementById("mechanismHeight");
if (mechanismHeightInput) {
  mechanismHeightInput.addEventListener("input", () => {
    state.mechanismHeightManual = Number(mechanismHeightInput.value) || null;
    renderMechanismDiagram(calculateLoadWorksheet());
  });
}

const mechanismViewResetButton = document.getElementById("mechanismViewReset");
if (mechanismViewResetButton) {
  mechanismViewResetButton.addEventListener("click", () => {
    state.mechanismZoom = 1;
    state.mechanismPanX = 0;
    state.mechanismPanY = 0;
    state.mechanismHeightManual = null;
    const z = document.getElementById("mechanismZoom");
    if (z) z.value = "1";
    const zr = document.getElementById("mechanismZoomReadout");
    if (zr) zr.textContent = "100%";
    const px = document.getElementById("mechanismPanX");
    if (px) px.value = "0";
    const py = document.getElementById("mechanismPanY");
    if (py) py.value = "0";
    renderMechanismDiagram(calculateLoadWorksheet());
  });
}

document.getElementById("runButton").addEventListener("click", runAll);
document.getElementById("resetButton").addEventListener("click", () => {
  state.values = { ...DEFAULTS };
  state.worksheetReflected = null;
  state.reflectGearNotice = null;
  state.lastEditedRate = "rpm";
  updateSpeedAxisLabel();
  syncDynamicOptions();
  syncRateFields("rpm", { forceWrite: true });
  writeControls({ force: true });
  resetChartZoom();
  runAll();
});

document.querySelectorAll(".page-tab-button").forEach((button) => {
  button.addEventListener("click", () => {
    const page = button.dataset.pageTarget;
    document.querySelectorAll(".page-tab-button").forEach((next) => next.classList.remove("active"));
    document.querySelectorAll(".page-section").forEach((section) => section.classList.remove("active"));
    button.classList.add("active");
    document.getElementById(`page-${page}`)?.classList.add("active");
    if (state.lastResult) {
      renderReferenceTables(state.lastResult);
      renderTorqueCurveStatus(state.lastResult);
      if (page === "simulator") {
        renderTorqueCurveChart(state.lastResult);
        renderChart(state.lastResult);
        renderVector(state.lastResult);
      }
      if (page === "load") {
        renderLoadWorksheet(state.lastResult);
      }
    }
  });
});

document.querySelectorAll(".tab-button").forEach((button) => {
  button.addEventListener("click", () => {
    state.chart = button.dataset.chart;
    document.querySelectorAll(".tab-button").forEach((next) => next.classList.remove("active"));
    button.classList.add("active");
    if (state.lastResult) renderChart(state.lastResult);
  });
});

if (elements.zoomInButton) {
  elements.zoomInButton.addEventListener("click", () => applyChartZoom(0.5));
}
if (elements.zoomOutButton) {
  elements.zoomOutButton.addEventListener("click", () => applyChartZoom(2));
}
if (elements.zoomResetButton) {
  elements.zoomResetButton.addEventListener("click", () => resetChartZoom(true));
}

elements.chartCanvas.addEventListener("pointerdown", handleChartPointerDown);
elements.chartCanvas.addEventListener("pointermove", handleChartPointerMove);
elements.chartCanvas.addEventListener("pointerup", handleChartPointerUp);
elements.chartCanvas.addEventListener("pointercancel", handleChartPointerUp);
elements.chartCanvas.addEventListener("dblclick", () => resetChartZoom(true));
elements.chartCanvas.addEventListener(
  "wheel",
  (event) => {
    if (!state.lastResult?.samples?.length) return;
    event.preventDefault();
    const point = getCanvasLocalPoint(event);
    if (!isPointInChartArea(point)) return;
    const centerTime = chartXToTime(point.x, state.lastResult.samples, point.width, point.height);
    applyChartZoom(event.deltaY < 0 ? 0.8 : 1.25, centerTime);
  },
  { passive: false }
);

if (elements.clipTorqueWithCurve) {
  elements.clipTorqueWithCurve.checked = Boolean(state.clipTorqueWithCurve);
  elements.clipTorqueWithCurve.addEventListener("change", () => {
    state.clipTorqueWithCurve = Boolean(elements.clipTorqueWithCurve.checked);
    runAll();
  });
}

if (elements.showTorqueLimitInTime) {
  elements.showTorqueLimitInTime.addEventListener("change", () => {
    state.showTorqueLimitInTime = Boolean(elements.showTorqueLimitInTime.checked);
    if (state.lastResult) renderChart(state.lastResult);
  });
}
if (elements.showSteadyWindow) {
  elements.showSteadyWindow.addEventListener("change", () => {
    state.showSteadyWindow = Boolean(elements.showSteadyWindow.checked);
    if (state.lastResult) renderChart(state.lastResult);
  });
}


if (elements.torqueCurveBasis) {
  elements.torqueCurveBasis.value = state.curveRateBasis;
  elements.torqueCurveBasis.addEventListener("change", () => {
    state.curveRateBasis = elements.torqueCurveBasis.value || "auto";
    resetChartZoom();
    runAll();
  });
}

if (elements.torquePointMode) {
  elements.torquePointMode.value = state.torquePointMode;
  elements.torquePointMode.addEventListener("change", () => {
    state.torquePointMode = elements.torquePointMode.value || "auto";
    renderTorqueCurveChart(state.lastResult);
  });
}

if (elements.loadTorqueCurveButton) {
  elements.loadTorqueCurveButton.addEventListener("click", () => loadTorqueCurveFromText(elements.torqueCurveInput.value));
}
if (elements.exampleTorqueCurveButton) {
  elements.exampleTorqueCurveButton.addEventListener("click", () => {
    elements.torqueCurveInput.value = EXAMPLE_TORQUE_CURVE_JSON;
    loadTorqueCurveFromText(elements.torqueCurveInput.value);
  });
}
if (elements.clearTorqueCurveButton) {
  elements.clearTorqueCurveButton.addEventListener("click", () => {
    state.torqueCurves = [];
    state.selectedTorqueCurveId = "";
    state.torqueCurveWarnings = [];
    elements.torqueCurveInput.value = "";
    refreshTorqueCurveSelect();
    resetChartZoom();
    runAll();
  });
}
if (elements.torqueCurveSelect) {
  elements.torqueCurveSelect.addEventListener("change", () => {
    state.selectedTorqueCurveId = elements.torqueCurveSelect.value;
    resetChartZoom();
    runAll();
  });
}
if (elements.torqueCurveFile) {
  elements.torqueCurveFile.addEventListener("change", async () => {
    const file = elements.torqueCurveFile.files?.[0];
    if (!file) return;
    const text = await file.text();
    elements.torqueCurveInput.value = text;
    loadTorqueCurveFromText(text);
  });
}

if (elements.loadManualOperatingPointsButton) {
  elements.loadManualOperatingPointsButton.addEventListener("click", () => {
    loadManualOperatingPointsFromText(elements.manualOperatingPointsInput?.value || "");
  });
}
if (elements.exampleManualOperatingPointsButton) {
  elements.exampleManualOperatingPointsButton.addEventListener("click", () => {
    if (elements.manualOperatingPointsInput) elements.manualOperatingPointsInput.value = EXAMPLE_MANUAL_OPERATING_POINTS;
    loadManualOperatingPointsFromText(EXAMPLE_MANUAL_OPERATING_POINTS);
  });
}
if (elements.clearManualOperatingPointsButton) {
  elements.clearManualOperatingPointsButton.addEventListener("click", () => {
    state.manualOperatingPointsText = "";
    state.manualOperatingPoints = [];
    state.manualOperatingPointWarnings = [];
    if (elements.manualOperatingPointsInput) elements.manualOperatingPointsInput.value = "";
    renderManualOperatingPointStatus();
    renderTorqueCurveChart(state.lastResult);
  });
}
if (elements.manualOperatingPointsInput) {
  elements.manualOperatingPointsInput.addEventListener("change", () => {
    loadManualOperatingPointsFromText(elements.manualOperatingPointsInput.value);
  });
}


if (elements.loadWorksheet) {
  writeLoadWorksheetValues(state.loadWorksheet);
  getLoadFieldElements().forEach((field) => {
    field.addEventListener("input", () => renderLoadWorksheet(state.lastResult));
    field.addEventListener("change", () => renderLoadWorksheet(state.lastResult));
  });
}
if (elements.loadRepresentativeExampleButton) {
  elements.loadRepresentativeExampleButton.addEventListener("click", () => setLoadWorksheetPreset("representative_example"));
}
if (elements.loadLightBeltExampleButton) {
  elements.loadLightBeltExampleButton.addEventListener("click", () => setLoadWorksheetPreset("light_belt_transfer"));
}
if (elements.loadHeavyInertiaExampleButton) {
  elements.loadHeavyInertiaExampleButton.addEventListener("click", () => setLoadWorksheetPreset("heavy_inertia_transfer"));
}
if (elements.loadBallScrewExampleButton) {
  elements.loadBallScrewExampleButton.addEventListener("click", () => setLoadWorksheetPreset("vertical_ball_screw"));
}
if (elements.loadApplyButton) {
  elements.loadApplyButton.addEventListener("click", applyLoadWorksheetToSimulator);
}

document.addEventListener("click", (event) => {
  const closeButton = event.target.closest?.(".metric-popover-close");
  if (closeButton) {
    hideMetricHelp();
    return;
  }

  const metricButton = event.target.closest?.("[data-metric-help]");
  if (metricButton) {
    event.preventDefault();
    event.stopPropagation();
    toggleMetricHelp(metricButton, metricButton.dataset.metricHelp);
    return;
  }

  const sortHeader = event.target.closest?.("[data-reference-sort]");
  if (sortHeader) {
    event.preventDefault();
    setReferenceSort(sortHeader.dataset.referenceTable, sortHeader.dataset.referenceSort);
    return;
  }

  const popover = document.getElementById("metricHelpPopover");
  if (popover && !popover.hidden && !event.target.closest?.("#metricHelpPopover")) {
    hideMetricHelp();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    hideMetricHelp();
    return;
  }
  if (event.key === "Enter" || event.key === " ") {
    const sortHeader = event.target.closest?.("[data-reference-sort]");
    if (sortHeader) {
      event.preventDefault();
      setReferenceSort(sortHeader.dataset.referenceTable, sortHeader.dataset.referenceSort);
    }
  }
});

window.addEventListener("resize", () => {
  if (!state.lastResult) return;
  renderChart(state.lastResult);
  renderTorqueCurveChart(state.lastResult);
  renderVector(state.lastResult);
  renderLoadWorksheet(state.lastResult);
});

createControls();
refreshTorqueCurveSelect();
runAll();
