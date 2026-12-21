(function (root) {
  "use strict";

  const prefixes = [["n", 1e-9], ["μ", 1e-6], ["m", 1e-3], ["", 1], ["k", 1e3], ["M", 1e6], ["G", 1e9]];
  const quantityUnits = {};
  for (const [quantity, symbol] of [["resistance", "Ω"], ["voltage", "V"], ["current", "A"], ["power", "W"]]) {
    quantityUnits[quantity] = prefixes.map(([suffix, factor]) => ({ label: suffix + symbol, suffix, factor }));
  }
  const tolerances = [
    { percent: 20, series: "E6" }, { percent: 10, series: "E12" },
    { percent: 5, series: "E24" }, { percent: 2, series: "E48" },
    { percent: 1, series: "E96" }, { percent: 0.5, series: "E192" },
    { percent: 0.1, series: null }, { percent: 0.01, series: null },
    { percent: 0.001, series: null }
  ];
  const e24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
  const e192 = [
    100,101,102,104,105,106,107,109,110,111,113,114,115,117,118,120,
    121,123,124,126,127,129,130,132,133,135,137,138,140,142,143,145,
    147,149,150,152,154,156,158,160,162,164,165,167,169,172,174,176,
    178,180,182,184,187,189,191,193,196,198,200,203,205,208,210,213,
    215,218,221,223,226,229,232,234,237,240,243,246,249,252,255,258,
    261,264,267,271,274,277,280,284,287,291,294,298,301,305,309,312,
    316,320,324,328,332,336,340,344,348,352,357,361,365,370,374,379,
    383,388,392,397,402,407,412,417,422,427,432,437,442,448,453,459,
    464,470,475,481,487,493,499,505,511,517,523,530,536,542,549,556,
    562,569,576,583,590,597,604,612,619,626,634,642,649,657,665,673,
    681,690,698,706,715,723,732,741,750,759,768,777,787,796,806,816,
    825,835,845,856,866,876,887,898,909,920,931,942,953,965,976,988
  ];

  function positive(value, name) {
    if (!Number.isFinite(value) || value <= 0) throw new Error(name + " must be a finite number greater than zero.");
    return value;
  }

  function nonnegative(value, name) {
    if (!Number.isFinite(value) || value < 0) throw new Error(name + " must be a finite number of zero or greater.");
    return value;
  }

  function tolerance(value) {
    if (!Number.isFinite(value) || value < 0 || value >= 100) throw new Error("Tolerance must be between 0% and 100% (exclusive).");
    return value / 100;
  }

  function parseQuantity(text, unitIndex, quantity) {
    const options = quantityUnits[quantity];
    const symbol = options.find(unit => unit.factor === 1).label;
    const match = String(text).trim().match(new RegExp("^(\\d+(?:\\.\\d*)?|\\.\\d+)\\s*([nμumkMG]?)\\s*(" + symbol + (quantity === "resistance" ? "|R" : "") + ")?$"));
    if (!match) throw new Error("Enter a nonnegative decimal value with an optional supported unit suffix.");
    let index = Number(unitIndex);
    if (match[2]) index = options.findIndex(unit => unit.suffix === (match[2] === "u" ? "μ" : match[2]));
    else if (match[3]) index = options.findIndex(unit => unit.factor === 1);
    if (!Number.isInteger(index) || !options[index]) throw new Error("Choose a supported " + quantity + " unit.");
    const value = Number(match[1]) * options[index].factor;
    return { value: quantity === "resistance" ? positive(value, "Resistance") : nonnegative(value, quantity), unitIndex: index };
  }

  function formatNumber(value, digits = 7) {
    if (value === 0) return "0";
    return Number(value.toPrecision(digits)).toString();
  }

  function formatInput(value) {
    if (!Number.isFinite(value)) throw new Error("The result is outside the supported numeric range.");
    return value.toLocaleString("en-US", { useGrouping: false, maximumSignificantDigits: 10 });
  }

  function engineering(value, quantity = "resistance") {
    if (!Number.isFinite(value)) throw new Error("The result is outside the supported numeric range.");
    const options = quantityUnits[quantity];
    const unit = engineeringUnit(value, options);
    return formatNumber(value / unit.factor) + " " + unit.label;
  }

  function engineeringUnit(value, options) {
    if (!Number.isFinite(value)) throw new Error("The result is outside the supported numeric range.");
    if (value === 0) return options.find(candidate => candidate.factor === 1);
    let unit = options[0];
    for (const candidate of options) {
      if (Math.abs(value) >= candidate.factor) unit = candidate;
    }
    return unit;
  }

  function preferred(value, series) {
    positive(value, "Resistance");
    let base;
    if (series === "E6" || series === "E12" || series === "E24") {
      const step = series === "E6" ? 4 : series === "E12" ? 2 : 1;
      base = e24.filter((_, i) => i % step === 0).map(v => v / 10);
    } else {
      const step = series === "E48" ? 4 : series === "E96" ? 2 : 1;
      base = e192.filter((_, i) => i % step === 0).map(v => v / 100);
    }
    const decade = Math.floor(Math.log10(value));
    let best = null;
    for (let offset = -1; offset <= 1; offset++) {
      for (const mantissa of base) {
        const candidate = mantissa * Math.pow(10, decade + offset);
        if (candidate > 0 && Number.isFinite(candidate) && (best === null || Math.abs(candidate - value) < Math.abs(best - value))) best = candidate;
      }
    }
    return positive(best, "Preferred resistance");
  }

  function suggestions(value, percent) {
    const chosen = tolerances.find(t => t.percent === percent);
    if (!chosen) throw new Error("Choose a supported tolerance.");
    const nearest = { percent: 0.5, series: "E192", value: preferred(value, "E192") };
    const selected = chosen.series ? { ...chosen, value: preferred(value, chosen.series) } : null;
    return { selected, nearest };
  }

  function limits(value, percent) {
    positive(value, "Resistance");
    const fraction = tolerance(percent);
    return { min: positive(value * (1 - fraction), "Minimum resistance"), max: positive(value * (1 + fraction), "Maximum resistance") };
  }

  function equivalent(values, mode) {
    values.forEach(v => positive(v, "Resistance"));
    if (mode === "series") return positive(values.reduce((sum, v) => sum + v, 0), "Equivalent resistance");
    if (mode !== "parallel") throw new Error("Choose series or parallel.");
    const smallest = Math.min(...values);
    return positive(smallest / values.reduce((sum, v) => sum + smallest / v, 0), "Equivalent resistance");
  }

  function network({ mode, resistors, target, unknown }) {
    if (resistors.length < 2 || resistors.length > 6) throw new Error("Use between two and six resistors.");
    if (!Number.isInteger(unknown) || unknown < -1 || unknown >= resistors.length) throw new Error("Choose exactly one value to calculate.");
    const values = resistors.map((r, i) => i === unknown ? null : positive(r.value, "R" + (i + 1)));
    if (unknown >= 0) {
      positive(target, "Equivalent resistance");
      const known = values.filter((_, i) => i !== unknown);
      if (mode === "series") {
        values[unknown] = positive(target - equivalent(known, mode), "Missing resistance (target must exceed the known series sum)");
      } else {
        const knownEquivalent = equivalent(known, mode);
        if (target >= knownEquivalent) throw new Error("For a parallel network, the target must be less than the equivalent resistance of the known resistors.");
        values[unknown] = positive(target / (1 - target / knownEquivalent), "Missing resistance");
      }
    }
    const ranges = values.map((value, i) => limits(value, resistors[i].tolerance));
    const nominal = equivalent(values, mode);
    const min = equivalent(ranges.map(r => r.min), mode);
    const max = equivalent(ranges.map(r => r.max), mode);
    return { values, nominal, min, max, minusPercent: (nominal - min) / nominal * 100, plusPercent: (max - nominal) / nominal * 100 };
  }

  function ladder({ voltage, current, resistors, unknown }) {
    if (resistors.length < 2 || resistors.length > 6) throw new Error("Use between two and six resistors.");
    if (unknown !== null) throw new Error("The resistor ladder has no selectable calculated parameters.");
    const values = resistors.map((r, i) => positive(r.value, "R" + (i + 1)));
    nonnegative(voltage, "Supply voltage");
    const total = values.reduce((sum, value) => sum + value, 0);
    current = voltage / total;
    positive(total, "Total resistance");
    nonnegative(voltage, "Calculated supply voltage");
    nonnegative(current, "Calculated current");
    const power = nonnegative(voltage * current, "Total ladder power");
    const resistanceRanges = values.map((value, i) => limits(value, resistors[i].tolerance));
    const totalRange = {
      min: resistanceRanges.reduce((sum, range) => sum + range.min, 0),
      max: resistanceRanges.reduce((sum, range) => sum + range.max, 0)
    };
    const nodeVoltages = Array(values.length);
    let remainingResistance = 0;
    for (let index = values.length - 1; index >= 0; index--) {
      remainingResistance += values[index];
      nodeVoltages[index] = voltage * remainingResistance / total;
    }
    const nodeRanges = values.map((_, index) => {
      if (index === 0) return { min: voltage, max: voltage };
      const candidates = [];
      const cornerCount = Math.pow(2, values.length);
      for (let corner = 0; corner < cornerCount; corner++) {
        let cornerTotal = 0;
        let cornerRemaining = 0;
        for (let resistorIndex = 0; resistorIndex < values.length; resistorIndex++) {
          const range = resistanceRanges[resistorIndex];
          const value = corner & (1 << resistorIndex) ? range.max : range.min;
          cornerTotal += value;
          if (resistorIndex >= index) cornerRemaining += value;
        }
        candidates.push(voltage * cornerRemaining / cornerTotal);
      }
      return { min: Math.min(...candidates), max: Math.max(...candidates) };
    });
    const currentRange = { min: voltage / totalRange.max, max: voltage / totalRange.min };
    const powerRange = { min: voltage * voltage / totalRange.max, max: voltage * voltage / totalRange.min };
    for (const range of [currentRange, powerRange, ...nodeRanges]) {
      [range.min, range.max].forEach(value => nonnegative(value, "Calculated limit"));
    }
    return { values, voltage, current, power, total, nodeVoltages, nodeRanges, currentRange, powerRange };
  }

  function divider({ vin, vout, r1, r2, t1, t2, unknown }) {
    if (!["vin", "vout", "r1", "r2"].includes(unknown)) throw new Error("Choose exactly one value to calculate.");
    if (unknown !== "vin") nonnegative(vin, "Input voltage");
    if (unknown !== "vout") nonnegative(vout, "Output voltage");
    if (unknown !== "r1") positive(r1, "Upper resistance");
    if (unknown !== "r2") positive(r2, "Lower resistance");
    if (unknown === "vin" || unknown === "vout") positive(r1 + r2, "Total resistance");
    if (unknown === "vout") vout = vin * (r2 / (r1 + r2));
    if (unknown === "vin") vin = vout * (1 + r1 / r2);
    if (unknown === "r1" || unknown === "r2") {
      if (vout <= 0 || vout >= vin) throw new Error("To solve a resistor, output voltage must be greater than zero and less than input voltage.");
      if (unknown === "r1") r1 = r2 * (vin / vout - 1);
      else r2 = r1 * vout / (vin - vout);
    }
    positive(r1, "Upper resistance");
    positive(r2, "Lower resistance");
    positive(r1 + r2, "Total resistance");
    nonnegative(vin, "Calculated input voltage");
    nonnegative(vout, "Calculated output voltage");
    const current = nonnegative(vin / (r1 + r2), "Divider current");
    const power = nonnegative(vin * (vin / (r1 + r2)), "Network power");
    const a = limits(r1, t1);
    const b = limits(r2, t2);
    const ranges = {
      vin: { min: vout * (1 + a.min / b.max), max: vout * (1 + a.max / b.min) },
      vout: { min: vin * b.min / (a.max + b.min), max: vin * b.max / (a.min + b.max) },
      current: { min: vin / (a.max + b.max), max: vin / (a.min + b.min) }
    };
    let currentRange;
    if (unknown === "vin") {
      const currentCandidates = [];
      for (const r1Limit of [a.min, a.max]) {
        for (const r2Limit of [b.min, b.max]) {
          const vinLimit = vout * (1 + r1Limit / r2Limit);
          currentCandidates.push(vinLimit / (r1Limit + r2Limit));
        }
      }
      currentRange = { min: Math.min(...currentCandidates), max: Math.max(...currentCandidates) };
    } else {
      currentRange = { min: vin / (a.max + b.max), max: vin / (a.min + b.min) };
    }
    const powerRange = unknown === "vin"
      ? { min: vout * (vout / b.max) * (1 + a.min / b.max), max: vout * (vout / b.min) * (1 + a.max / b.min) }
      : { min: vin * (vin / (a.max + b.max)), max: vin * (vin / (a.min + b.min)) };
    for (const range of [...Object.values(ranges), currentRange, powerRange]) {
      [range.min, range.max].forEach(value => nonnegative(value, "Calculated limit"));
    }
    return { vin, vout, r1, r2, current, power, range: ranges[unknown] || null, ranges, currentRange, powerRange };
  }

  function led({ vin, vf, current, resistance, precision, unknown }) {
    if (!["vin", "vf", "current", "resistance"].includes(unknown)) throw new Error("Choose exactly one value to calculate.");
    if (unknown !== "vin") nonnegative(vin, "Supply voltage");
    if (unknown !== "vf") nonnegative(vf, "LED forward voltage");
    if (unknown !== "current") positive(current, "LED current");
    if (unknown !== "resistance") positive(resistance, "Limiting resistance");
    if (unknown === "vin") vin = vf + current * resistance;
    if (unknown === "vf") vf = vin - current * resistance;
    if (vin <= vf) throw new Error("Supply voltage must be greater than the LED forward voltage.");
    nonnegative(vf, "LED forward voltage");
    if (unknown === "current") current = (vin - vf) / resistance;
    if (unknown === "resistance") resistance = (vin - vf) / current;
    positive(resistance, "Limiting resistance");
    positive(current, "LED current");
    nonnegative(vin, "Supply voltage");
    const r = limits(resistance, precision);
    const drop = vin - vf;
    const power = positive(drop * current, "Resistor power");
    const ranges = {
      vin: { min: vf + current * r.min, max: vf + current * r.max },
      vf: { min: vin - current * r.max, max: vin - current * r.min },
      current: { min: drop / r.max, max: drop / r.min }
    };
    if (ranges.vf.min < 0) throw new Error("Resistor tolerance would require a negative LED forward voltage. Reduce current or resistance, or increase the supply voltage.");
    const powerRange = unknown === "vin" || unknown === "vf"
      ? { min: current * current * r.min, max: current * current * r.max }
      : { min: drop * (drop / r.max), max: drop * (drop / r.min) };
    [powerRange.min, powerRange.max].forEach(value => nonnegative(value, "Power limit"));
    for (const range of Object.values(ranges)) [range.min, range.max].forEach(value => nonnegative(value, "Calculated limit"));
    return { vin, vf, current, resistance, power, powerRange, range: ranges[unknown] || null, ranges };
  }

  function ohm({ current, voltage, resistance, precision, unknown }) {
    if (!["current", "voltage", "resistance"].includes(unknown)) throw new Error("Choose exactly one value to calculate.");
    if (unknown !== "current") nonnegative(current, "Current");
    if (unknown !== "voltage") nonnegative(voltage, "Voltage");
    if (unknown !== "resistance") positive(resistance, "Resistance");
    if (unknown === "current") current = voltage / resistance;
    if (unknown === "voltage") voltage = current * resistance;
    if (unknown === "resistance") resistance = positive(voltage / positive(current, "Current"), "Resistance (voltage must be greater than zero)");
    nonnegative(current, "Calculated current");
    nonnegative(voltage, "Calculated voltage");
    const r = limits(resistance, precision);
    const power = nonnegative(voltage * current, "Power");
    const ranges = {
      voltage: { min: current * r.min, max: current * r.max },
      current: { min: voltage / r.max, max: voltage / r.min }
    };
    const powerRange = unknown === "voltage"
      ? { min: current * current * r.min, max: current * current * r.max }
      : { min: voltage * (voltage / r.max), max: voltage * (voltage / r.min) };
    [powerRange.min, powerRange.max].forEach(value => nonnegative(value, "Power limit"));
    for (const range of Object.values(ranges)) [range.min, range.max].forEach(value => nonnegative(value, "Calculated limit"));
    return { current, voltage, resistance, power, powerRange, range: ranges[unknown] || null, ranges };
  }

  root.EEMath = { quantityUnits, tolerances, parseQuantity, formatNumber, formatInput, engineering, engineeringUnit, preferred, suggestions, limits, network, ladder, divider, led, ohm };
})(typeof globalThis !== "undefined" ? globalThis : this);
