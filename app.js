(function () {
  "use strict";

  const math = globalThis.EEMath;
  const $ = id => document.getElementById(id);
  const groups = {
    ohm: { unknown: "current", fields: [] },
    network: { unknown: "equivalent", fields: [], mode: "parallel", nextId: 3 },
    divider: { unknown: "vout", fields: [] },
    ladder: { unknown: null, fields: [], nextId: 3 },
    led: { unknown: "resistance", fields: [] }
  };
  const parameterSymbols = { vin: "V<sub>IN</sub>", vout: "V<sub>OUT</sub>", vf: "V<sub>F</sub>", voltage: "V", current: "I", resistance: "R", power: "P" };

  function optionMarkup(items, selected, getValue, getLabel) {
    return items.map(item => `<option value="${getValue(item)}"${getValue(item) === selected ? " selected" : ""}>${getLabel(item)}</option>`).join("");
  }

  function calculateMarkup(group, key, label, subtitle) {
    const parameterSymbol = parameterSymbols[key];
    const symbol = key === "equivalent" ? '<span class="equivalent-symbol">R<sub>EQ</sub></span>'
      : parameterSymbol ? `<span class="parameter-symbol">${parameterSymbol}</span>` : `<span>${label}</span>`;
    const description = subtitle || (parameterSymbol ? label : "");
    return `<td class="calculate-cell"><input class="calculate-choice" type="checkbox" id="${group}-${key}-calculate" aria-label="Calculate ${label}" title="Calculate ${label}"${groups[group].unknown === key ? " checked" : ""}></td><th scope="row"><label class="field-name" for="${group}-${key}-calculate">${symbol}${description ? `<small>${description}</small>` : ""}</label></th>`;
  }

  function boundsMarkup(group, key, labels = ["Min", "Max"]) {
    return labels.map(label => `<td><output class="table-output" id="${group}-${key}-${label.toLowerCase()}">—</output></td>`).join("");
  }

  function suggestionMarkup(group, key, label, choice, description) {
    return `<div class="suggestion-choice"><input id="${group}-${key}-${choice}" class="suggestion" type="text" readonly tabindex="-1" aria-label="${label} ${description}" placeholder="—"><button class="pick-suggestion" type="button" data-choice="${choice}" aria-label="Pick ${label} ${description}" title="Pick ${description}" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg></button></div>`;
  }

  function valueMarkup(group, key, label, initial, quantity, unitLabel) {
    const options = math.quantityUnits[quantity];
    const unitIndex = options.findIndex(unit => unit.label === unitLabel);
    return `<td><input id="${group}-${key}-value" class="value-input" type="text" inputmode="decimal" size="10" value="${initial}" aria-label="${label}${quantity === "resistance" ? " resistance" : ""}" autocomplete="off" spellcheck="false"></td><td><select id="${group}-${key}-unit" aria-label="${label} unit">${optionMarkup(options.map((unit, index) => ({ ...unit, index })), unitIndex, unit => unit.index, unit => unit.label)}</select></td>`;
  }

  function valueField(group, key, label, row, quantity) {
    return { key, label, row, quantity, input: $(group + "-" + key + "-value"), unit: $(group + "-" + key + "-unit"), choice: $(group + "-" + key + "-calculate") };
  }

  function addResistance(group, key, label, subtitle, initial, unit, percent, container, equivalent = false) {
    const row = document.createElement("tr");
    row.className = equivalent ? "equivalent-row" : "resistor-row";
    row.innerHTML = calculateMarkup(group, key, label, subtitle) +
      valueMarkup(group, key, label, initial, "resistance", unit) +
      (equivalent ? `<td><output class="table-output" id="${group}-${key}-tolerance">—</output></td><td></td>${boundsMarkup(group, key)}` : `<td><select id="${group}-${key}-tolerance" aria-label="${label} tolerance" title="Tolerances below 0.5% have no E-series class.">${optionMarkup(math.tolerances, percent, t => t.percent, t => t.percent + "%" + (t.series ? " (" + t.series + ")" : ""))}</select></td><td>${suggestionMarkup(group, key, label, "selected", "nearest in selected tolerance class")}</td>${boundsMarkup(group, key)}`) +
      `<td>${group === "network" && !equivalent ? `<button class="delete-resistor" type="button" aria-label="Delete ${label}" title="Delete ${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6H20 M9 6V3H15V6 M6 6L7 21H17L18 6 M10 10V17 M14 10V17"/></svg></button>` : ""}</td>`;
    $(container).append(row);
    const field = { ...valueField(group, key, label, row, "resistance"), resistor: true, equivalent, tolerance: equivalent ? null : $(group + "-" + key + "-tolerance") };
    groups[group].fields.push(field);
    bindField(group, field);
    if (group === "network" && !equivalent) row.querySelector(".delete-resistor").addEventListener("click", () => removeResistor(field));
    return field;
  }

  function addScalar(group, key, label, subtitle, initial, unit, container) {
    const row = document.createElement("tr");
    row.className = "scalar-row";
    const quantity = key === "current" ? "current" : "voltage";
    row.innerHTML = calculateMarkup(group, key, label, subtitle) +
      valueMarkup(group, key, label, initial, quantity, unit) + "<td></td><td></td>" +
      boundsMarkup(group, key) + "<td></td>";
    $(container).append(row);
    const field = { ...valueField(group, key, label, row, quantity), resistor: false };
    groups[group].fields.push(field);
    bindField(group, field);
    return field;
  }

  function ladderValueMarkup(group, key, label, initial, quantity, unitLabel) {
    const options = math.quantityUnits[quantity];
    const unitIndex = options.findIndex(unit => unit.label === unitLabel);
    return `<td><div class="value-unit-field"><input id="${group}-${key}-value" class="value-input" type="text" inputmode="decimal" size="10" value="${initial}" aria-label="${label}" autocomplete="off" spellcheck="false"><select id="${group}-${key}-unit" aria-label="${label} unit">${optionMarkup(options.map((unit, index) => ({ ...unit, index })), unitIndex, unit => unit.index, unit => unit.label)}</select></div></td>`;
  }

  function addLadderScalar(group, key, label, subtitle, initial, unit, quantity, container, showBounds = true) {
    const row = document.createElement("tr");
    row.className = "scalar-row";
    row.innerHTML = calculateMarkup(group, key, label, subtitle) +
      ladderValueMarkup(group, key, label, initial, quantity, unit) +
      `<td></td><td></td><td></td>${showBounds ? boundsMarkup(group, key) : "<td></td><td></td>"}<td></td>`;
    $(container).append(row);
    const field = { ...valueField(group, key, label, row, quantity), resistor: false, equivalent: false };
    if (group === "ladder") {
      field.fixedOutput = true;
      field.choice.checked = false;
      field.choice.disabled = true;
      field.choice.title = "Supply voltage is fixed";
    }
    groups[group].fields.push(field);
    bindField(group, field);
    return field;
  }

  function addLadderResistance(key, label, initial, percent, container) {
    const row = document.createElement("tr");
    row.className = "resistor-row";
    row.innerHTML = calculateMarkup("ladder", key, label, "") +
      ladderValueMarkup("ladder", key, label, initial, "resistance", "kΩ") +
      `<td><select id="ladder-${key}-tolerance" aria-label="${label} tolerance" title="Tolerances below 0.5% have no E-series class.">${optionMarkup(math.tolerances, percent, t => t.percent, t => t.percent + "%" + (t.series ? " (" + t.series + ")" : ""))}</select></td>` +
      `<td>${suggestionMarkup("ladder", key, label, "selected", "nearest in selected tolerance class")}</td>` +
      `<td><output class="table-output" id="ladder-${key}-voltage">—</output></td>` +
      (key === "r1" ? "<td></td><td></td>" : `<td><output class="table-output" id="ladder-${key}-min">—</output></td><td><output class="table-output" id="ladder-${key}-max">—</output></td>`) +
      `<td><button class="delete-resistor" type="button" aria-label="Delete ${label}" title="Delete ${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6H20 M9 6V3H15V6 M6 6L7 21H17L18 6 M10 10V17 M14 10V17"/></svg></button></td>`;
    $(container).append(row);
    const field = { ...valueField("ladder", key, label, row, "resistance"), resistor: true, equivalent: false, tolerance: $("ladder-" + key + "-tolerance") };
    field.fixedOutput = true;
    field.choice.disabled = true;
    field.choice.title = "Resistors are fixed";
    groups.ladder.fields.push(field);
    bindField("ladder", field);
    row.querySelector(".delete-resistor").addEventListener("click", () => removeResistor(field, "ladder"));
    return field;
  }

  function addLadderPower() {
    const choice = '<input class="calculate-choice" type="checkbox" checked disabled aria-label="Power is always calculated" title="Power is always calculated">';
    $("ladder-power").innerHTML = `<tr class="power-row"><td class="calculate-cell">${choice}</td><th scope="row"><span class="field-name"><span class="parameter-symbol">P</span><small>Power loss</small></span></th>${ladderValueMarkup("ladder", "power", "Power loss", "", "power", "W")}<td></td><td></td><td></td>${boundsMarkup("ladder", "power")}<td></td></tr>`;
    const row = $("ladder-power").firstElementChild;
    const field = valueField("ladder", "power", "Power loss", row, "power");
    field.fixedOutput = true;
    if (field.choice) field.choice.disabled = true;
    field.input.readOnly = true;
    field.input.tabIndex = -1;
    field.input.placeholder = "Calculate";
    bindUnits(field, () => {
      if (field.value !== null) writeField(field, field.value, false);
      writeLadderPowerBounds(field);
    });
    groups.ladder.powerField = field;
  }

  function addLadderCurrent() {
    const choice = '<input class="calculate-choice" type="checkbox" checked disabled aria-label="Current is always calculated" title="Current is always calculated">';
    $("ladder-current").innerHTML = `<tr class="power-row"><td class="calculate-cell">${choice}</td><th scope="row"><span class="field-name"><span class="parameter-symbol">I</span><small>Current</small></span></th>${ladderValueMarkup("ladder", "current", "Current", "", "current", "A")}<td></td><td></td><td></td><td></td><td></td><td></td></tr>`;
    const row = $("ladder-current").firstElementChild;
    const field = valueField("ladder", "current", "Current", row, "current");
    field.fixedOutput = true;
    if (field.choice) field.choice.disabled = true;
    field.input.readOnly = true;
    field.input.tabIndex = -1;
    field.input.placeholder = "Calculate";
    bindUnits(field, () => {
      if (field.value !== null) writeField(field, field.value, false);
    });
    groups.ladder.currentField = field;
  }

  function bindField(group, field) {
    field.choice.addEventListener("change", () => {
      if (!field.choice.checked) {
        field.choice.checked = true;
        return;
      }
      selectCalculation(group, field);
    });
    field.input.addEventListener("input", () => {
      validateField(field);
      updateSuggestions(group, field);
      updateResistanceBounds(group, field);
      markStale(group);
      calculate(group, false);
    });
    bindUnits(field, () => {
      validateField(field);
      updateSuggestions(group, field);
      updateResistanceBounds(group, field);
      markStale(group);
      calculate(group, false);
    });
    if (field.tolerance) field.tolerance.addEventListener("change", () => {
      updateSuggestions(group, field);
      updateResistanceBounds(group, field);
      markStale(group);
      calculate(group, false);
    });
    for (const button of field.row.querySelectorAll(".pick-suggestion")) {
      button.addEventListener("click", () => {
        const choice = field.suggestions[button.dataset.choice];
        writeField(field, choice.value);
        field.tolerance.value = String(choice.percent);
        if (group === "divider") {
          selectCalculation("divider", groups.divider.fields.find(candidate => candidate.key === "vout"));
          return;
        }
        if (groups[group].unknown === field.key) {
          if (group === "network") {
            selectCalculation("network", networkEquivalent);
            return;
          }
          if (group === "ladder") {
            groups.ladder.unknown = null;
            syncCalculate("ladder");
            markStale("ladder");
            calculate("ladder", false);
            return;
          }
          const currentField = groups[group].fields.find(candidate => candidate.key === "current");
          if (currentField) {
            selectCalculation(group, currentField);
            return;
          }
        }
        updateSuggestions(group, field);
        updateResistanceBounds(group, field);
        markStale(group);
        calculate(group, false);
      });
    }
    syncCalculate(group);
    updateSuggestions(group, field);
    updateResistanceBounds(group, field);
  }

  function bindUnits(field, onChange) {
    const options = math.quantityUnits[field.quantity];
    field.input.addEventListener("keydown", event => {
      if (field.unit.disabled || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const suffix = event.key === "u" ? "μ" : event.key;
      const symbol = event.key === "R" ? "Ω" : event.key;
      const index = options.findIndex(unit => unit.suffix === suffix || unit.factor === 1 && unit.label === symbol);
      if (index < 0) return;
      event.preventDefault();
      field.unit.value = String(index);
      field.unit.dispatchEvent(new Event("change"));
    });
    field.unit.addEventListener("change", () => {
      // An explicit unit choice supersedes a previously typed suffix.
      field.input.value = field.input.value.replace(/\s*[nμumkMG]?\s*[ΩRVAW]?\s*$/, "");
      onChange();
    });
  }

  function selectCalculation(group, field) {
    groups[group].unknown = field.key;
    field.input.value = "";
    for (const output of field.row.querySelectorAll("output")) output.textContent = "—";
    syncCalculate(group);
    updateSuggestions(group, field);
    markStale(group);
    calculate(group, false);
  }

  function syncCalculate(group) {
    for (const field of groups[group].fields) {
      if (field.fixedOutput) continue;
      const solving = groups[group].unknown === field.key;
      field.choice.checked = solving;
      field.input.readOnly = solving;
      field.input.tabIndex = solving ? -1 : 0;
      field.input.setAttribute("aria-readonly", String(solving));
      field.input.placeholder = solving ? "Calculate" : "Enter value";
      if (field.unit) field.unit.disabled = solving;
      if (solving) setInvalid(field, "");
      if (!field.resistor) {
        for (const bound of ["min", "max"]) {
          const output = $(group + "-" + field.key + "-" + bound);
          if (output) output.parentElement.hidden = !solving;
        }
      }
    }
  }

  function setInvalid(field, message) {
    field.input.classList.toggle("invalid", Boolean(message));
    field.input.setAttribute("aria-invalid", String(Boolean(message)));
    field.input.title = message;
  }

  function readField(field) {
    const parsed = math.parseQuantity(field.input.value, Number(field.unit.value), field.quantity);
    field.unit.value = String(parsed.unitIndex);
    return parsed.value;
  }

  function validateField(field) {
    try {
      const value = readField(field);
      setInvalid(field, "");
      return value;
    } catch (error) {
      setInvalid(field, error.message);
      return null;
    }
  }

  function updateSuggestions(group, field) {
    if (!field.resistor || field.equivalent) return;
    const value = field.input.value.trim() ? validateField(field) : null;
    field.suggestions = value === null ? null : math.suggestions(value, Number(field.tolerance.value));
    for (const button of field.row.querySelectorAll(".pick-suggestion")) {
      const input = $(group + "-" + field.key + "-" + button.dataset.choice);
      const choice = field.suggestions && field.suggestions[button.dataset.choice];
      button.disabled = !choice;
      if (!choice) {
        input.value = "";
        input.removeAttribute("title");
        continue;
      }
      input.value = math.engineering(choice.value);
      input.title = choice.percent + "% " + choice.series + " (nominal difference " + math.formatNumber(Math.abs(choice.value - value) / value * 100, 4) + "%)";
    }
  }

  function updateResistanceBounds(group, field) {
    if (group === "ladder" || !field.resistor || field.equivalent) return;
    const value = field.input.value.trim() ? validateField(field) : null;
    const bounds = value === null ? null : math.limits(value, Number(field.tolerance.value));
    for (const bound of ["min", "max"]) {
      $(group + "-" + field.key + "-" + bound).textContent = bounds ? math.engineering(bounds[bound]) : "—";
    }
  }

  function writeField(field, value, autoScale = true) {
    const options = math.quantityUnits[field.quantity];
    const unit = autoScale ? math.engineeringUnit(value, options) : options[field.unit.selectedIndex];
    field.unit.selectedIndex = options.indexOf(unit);
    field.input.value = math.formatInput(value / unit.factor);
    setInvalid(field, "");
  }

  function markStale(group) {
    const status = $(group + "-status");
    if (status.dataset.calculated === "true") {
      status.textContent = "Values changed — recalculate";
      status.classList.add("stale");
    }
    $(group + "-error").hidden = true;
  }

  function updatePower(group, power, range) {
    const description = "Power loss";
    const symbol = "P";
    const choice = '<input class="calculate-choice" type="checkbox" checked disabled aria-label="Power is always calculated" title="Power is always calculated">';
    if (!groups[group].powerField) {
      $(group + "-power").innerHTML = `<tr class="power-row"><td class="calculate-cell">${choice}</td><th scope="row"><span class="field-name"><span class="parameter-symbol">${symbol}</span><small>${description}</small></span></th>${valueMarkup(group, "power", description, "", "power", "W")}<td></td><td></td>${boundsMarkup(group, "power")}<td></td></tr>`;
      const row = $(group + "-power").firstElementChild;
      const field = valueField(group, "power", description, row, "power");
      field.input.readOnly = true;
      field.input.tabIndex = -1;
      field.input.placeholder = "Calculate";
      bindUnits(field, () => {
        writeField(field, field.value, false);
        writePowerBounds(group, field);
      });
      groups[group].powerField = field;
    }
    const field = groups[group].powerField;
    field.row.querySelector("th").title = description;
    field.value = power;
    field.range = range;
    field.unit.disabled = power === null;
    if (power !== null) writeField(field, power);
    writePowerBounds(group, field);
  }

  function writePowerBounds(group, field) {
    const unit = math.quantityUnits.power[field.unit.selectedIndex];
    for (const bound of ["min", "max"]) {
      $(group + "-power-" + bound).textContent = field.range ? math.formatNumber(field.range[bound] / unit.factor) + " " + unit.label : "—";
    }
  }

  function collect(group, focusInvalid) {
    const values = {};
    let firstInvalid = null;
    for (const field of groups[group].fields) {
      if (field.fixedOutput && group !== "ladder") continue;
      if (field.key === groups[group].unknown) continue;
      const value = validateField(field);
      if (value === null && !firstInvalid) firstInvalid = field;
      values[field.key] = value;
    }
    if (firstInvalid) {
      if (focusInvalid) firstInvalid.input.focus();
      throw new Error(firstInvalid.label + ": " + firstInvalid.input.title);
    }
    return values;
  }

  function calculate(group, focusInvalid = true) {
    updateSchematic(group);
    try {
      const state = groups[group];
      const values = collect(group, focusInvalid);
      const solved = state.fields.find(field => field.key === state.unknown);
      if (group === "ladder") {
        const resistors = state.fields.filter(field => field.resistor);
        const result = math.ladder({
          voltage: values.voltage,
          resistors: resistors.map(field => ({ value: values[field.key], tolerance: Number(field.tolerance.value) })),
          unknown: null
        });
        const currentField = groups.ladder.currentField;
        currentField.value = result.current;
        writeField(currentField, result.current);
        resistors.forEach((field, index) => {
          $("ladder-" + field.key + "-voltage").textContent = math.engineering(result.nodeVoltages[index], "voltage");
          if (index > 0) {
            $("ladder-" + field.key + "-min").textContent = math.engineering(result.nodeRanges[index].min, "voltage");
            $("ladder-" + field.key + "-max").textContent = math.engineering(result.nodeRanges[index].max, "voltage");
          }
        });
        const powerField = groups.ladder.powerField;
        powerField.value = result.power;
        powerField.range = result.powerRange;
        writeField(powerField, result.power);
        writeLadderPowerBounds(powerField);
      } else if (group === "network") {
        const resistors = state.fields.filter(field => !field.equivalent);
        const result = math.network({
          mode: state.mode,
          resistors: resistors.map(field => ({ value: values[field.key], tolerance: Number(field.tolerance.value) })),
          target: values.equivalent,
          unknown: state.unknown === "equivalent" ? -1 : resistors.findIndex(field => field.key === state.unknown)
        });
        const solvedValue = solved.equivalent ? result.nominal : result.values[resistors.indexOf(solved)];
        writeField(solved, solvedValue);
        updateSuggestions(group, solved);
        const minus = math.formatNumber(result.minusPercent, 4);
        const plus = math.formatNumber(result.plusPercent, 4);
        const symmetric = Math.abs(result.minusPercent - result.plusPercent) < 1e-8;
        const precision = symmetric ? "±" + plus + "%" : "−" + minus + " / +" + plus + "%";
        $("network-equivalent-min").textContent = math.engineering(result.min);
        $("network-equivalent-max").textContent = math.engineering(result.max);
        $("network-equivalent-tolerance").textContent = precision;
      } else {
        let result;
        let solvedValue;
        if (group === "divider") {
          result = math.divider({ ...values, unknown: state.unknown, t1: Number(state.fields.find(f => f.key === "r1").tolerance.value), t2: Number(state.fields.find(f => f.key === "r2").tolerance.value) });
          solvedValue = result[state.unknown];
        } else if (group === "ohm") {
          result = math.ohm({ ...values, unknown: state.unknown, precision: Number(state.fields.find(f => f.key === "resistance").tolerance.value) });
          solvedValue = result[state.unknown];
        } else {
          result = math.led({ ...values, unknown: state.unknown, precision: Number(state.fields.find(f => f.key === "resistance").tolerance.value) });
          solvedValue = result[state.unknown];
        }
        writeField(solved, solvedValue);
        updateSuggestions(group, solved);
        for (const field of state.fields.filter(field => !field.resistor)) {
          const range = field.key === state.unknown ? result.ranges[field.key] : null;
          if (range) {
            $(group + "-" + field.key + "-min").textContent = math.engineering(range.min, field.quantity);
            $(group + "-" + field.key + "-max").textContent = math.engineering(range.max, field.quantity);
          }
        }
        if (group === "divider") {
          writeField(dividerCurrent, result.current);
        }
        updatePower(group, result.power, result.powerRange);
      }
      for (const field of state.fields.filter(field => field.resistor && !field.equivalent)) updateResistanceBounds(group, field);
      $(group + "-error").hidden = true;
      const status = $(group + "-status");
      status.dataset.calculated = "true";
      status.textContent = "";
      status.classList.remove("stale");
    } catch (error) {
      const state = groups[group];
      const solved = state.fields.find(field => field.key === state.unknown);
      if (solved) solved.input.value = "";
      const rangedScalars = group === "ladder"
        ? state.fields.filter(field => field.key === "current")
        : state.fields.filter(field => !field.resistor);
      for (const field of rangedScalars) {
        $(group + "-" + field.key + "-min").textContent = "—";
        $(group + "-" + field.key + "-max").textContent = "—";
      }
      if (group === "network") {
        $("network-equivalent-tolerance").textContent = "—";
        $("network-equivalent-min").textContent = "—";
        $("network-equivalent-max").textContent = "—";
      } else if (group !== "ladder") {
        if (group === "divider") {
          dividerCurrent.value = null;
          dividerCurrent.input.value = "";
          dividerCurrent.unit.disabled = true;
        }
        updatePower(group, null, null);
      } else {
        for (const field of state.fields.filter(field => field.resistor)) {
          $("ladder-" + field.key + "-voltage").textContent = "—";
          if (field.key !== "r1") {
            $("ladder-" + field.key + "-min").textContent = "—";
            $("ladder-" + field.key + "-max").textContent = "—";
          }
        }
        groups.ladder.currentField.value = null;
        groups.ladder.currentField.input.value = "";
        groups.ladder.powerField.value = null;
        groups.ladder.powerField.input.value = "";
        groups.ladder.powerField.range = null;
        writeLadderPowerBounds(groups.ladder.powerField);
      }
      const box = $(group + "-error");
      box.textContent = error.message;
      box.hidden = false;
      const status = $(group + "-status");
      status.textContent = "Calculation failed · check inputs";
      status.classList.add("stale");
    }
  }

  function calculationFormula(group) {
    const unknown = groups[group].unknown;
    const formulas = {
      ohm: {
        current: "I = V / R",
        voltage: "V = I × R",
        resistance: "R = V / I"
      },
      divider: {
        vin: "V<sub>in</sub> = V<sub>out</sub> × (R₁ + R₂) / R₂",
        vout: "V<sub>out</sub> = V<sub>in</sub> × R₂ / (R₁ + R₂)",
        r1: "R₁ = R₂ × (V<sub>in</sub> / V<sub>out</sub> − 1)",
        r2: "R₂ = R₁ × V<sub>out</sub> / (V<sub>in</sub> − V<sub>out</sub>)"
      },
      led: {
        vin: "V<sub>in</sub> = V<sub>f</sub> + I<sub>LED</sub> × R",
        vf: "V<sub>f</sub> = V<sub>in</sub> − I<sub>LED</sub> × R",
        current: "I<sub>LED</sub> = (V<sub>in</sub> − V<sub>f</sub>) / R",
        resistance: "R = (V<sub>in</sub> − V<sub>f</sub>) / I<sub>LED</sub>"
      }
    };
    if (group === "network") {
      const resistors = groups.network.fields.filter(field => !field.equivalent);
      const symbol = field => "R<sub>" + field.label.slice(1) + "</sub>";
      const terms = resistors.map(symbol);
      if (unknown === "equivalent") return groups.network.mode === "parallel"
        ? "R<sub>eq</sub> = 1 / (" + terms.map(term => "1 / " + term).join(" + ") + ")"
        : "R<sub>eq</sub> = " + terms.join(" + ");
      const solved = resistors.find(field => field.key === unknown);
      const known = resistors.filter(field => field !== solved).map(symbol);
      return groups.network.mode === "parallel"
        ? symbol(solved) + " = 1 / (1 / R<sub>eq</sub>" + known.map(term => " − 1 / " + term).join("") + ")"
        : symbol(solved) + " = R<sub>eq</sub>" + known.map(term => " − " + term).join("");
    }
    if (group === "ladder") {
      const resistors = groups.ladder.fields.filter(field => field.resistor);
      const terms = resistors.map(field => "R<sub>" + field.label.slice(1) + "</sub>");
      const sum = terms.join(" + ");
      return "I = V / (" + sum + ")<br>Vᵢ = V × (Rᵢ + … + Rₙ) / (" + sum + ")<br>P = V × I";
    }
    return formulas[group][unknown];
  }

  function writeLadderPowerBounds(field) {
    const unit = math.quantityUnits.power[field.unit.selectedIndex];
    for (const bound of ["min", "max"]) {
      $("ladder-power-" + bound).textContent = field.range ? math.formatNumber(field.range[bound] / unit.factor) + " " + unit.label : "—";
    }
  }

  function updateSchematic(group) {
    if (group === "ladder") {
      const resistors = groups.ladder.fields.filter(field => field.resistor);
      const start = 45;
      const step = 54;
      const height = start + resistors.length * step + 48;
      let drawing = `<svg viewBox="0 0 320 ${height}" role="img" aria-label="${resistors.length} resistors connected in series from supply to ground"><circle class="terminal accent-terminal" cx="150" cy="${start}" r="4"/><text class="accent-text" x="118" y="${start + 5}" text-anchor="end">V₁</text>`;
      resistors.forEach((field, index) => {
        const y = start + index * step;
        const bodyY = y + 14;
        drawing += `<path class="wire" d="M150 ${y + 4}V${bodyY} M150 ${bodyY + 32}V${y + step - 1}"/><rect class="resistor-shape" x="140" y="${bodyY}" width="20" height="32" rx="2"/><text x="176" y="${bodyY + 21}">${field.label}</text>`;
        if (index > 0) drawing += `<circle class="junction" cx="150" cy="${y}" r="2.5"/><text x="122" y="${y + 5}" text-anchor="end">V${index + 1}</text>`;
      });
      const groundY = start + resistors.length * step;
      drawing += `<path class="wire" d="M132 ${groundY}H168 M138 ${groundY + 6}H162 M144 ${groundY + 12}H156"/><path class="current-arrow" d="M94 ${start + 18}V${groundY - 18}"/><text x="72" y="${start + step}">I</text></svg>`;
      $("ladder-schematic").innerHTML = drawing;
      $("ladder-formula").innerHTML = calculationFormula("ladder");
    } else if (group === "network") {
      const state = groups.network;
      const resistors = state.fields.filter(field => !field.equivalent);
      const n = resistors.length;
      let drawing;
      if (state.mode === "parallel") {
        const width = Math.max(320, n * 68);
        const first = 60;
        const last = width - 60;
        drawing = `<svg viewBox="0 0 ${width} 250" role="img" aria-label="${n} resistors connected in parallel"><path class="wire" d="M25 67H${last} M60 187H${width - 25}"/><circle class="terminal" cx="25" cy="67" r="4"/><circle class="terminal" cx="${width - 25}" cy="187" r="4"/>`;
        resistors.forEach((field, i) => {
          const x = first + i * (last - first) / (n - 1);
          drawing += `<path class="wire" d="M${x} 67V104 M${x} 149V187"/><rect class="resistor-shape" x="${x - 10}" y="104" width="20" height="45" rx="2"/><circle class="junction" cx="${x}" cy="67" r="2.5"/><circle class="junction" cx="${x}" cy="187" r="2.5"/><text x="${x}" y="210" text-anchor="middle">${field.label}</text>`;
        });
        drawing += "</svg>";
      } else {
        drawing = `<svg viewBox="0 0 320 270" role="img" aria-label="${n} resistors connected in series"><circle class="terminal" cx="117" cy="16" r="4"/><circle class="terminal" cx="117" cy="254" r="4"/>`;
        const step = 226 / n;
        resistors.forEach((field, i) => {
          const y = 22 + i * step;
          const h = Math.min(37, step - 10);
          drawing += `<path class="wire" d="M117 ${i === 0 ? 20 : y - 5}V${y + 3} M117 ${y + 3 + h}V${i === n - 1 ? 250 : y + step - 5}"/><rect class="resistor-shape" x="107" y="${y + 3}" width="20" height="${h}" rx="2"/><text x="146" y="${y + h / 2 + 7}">${field.label}</text>`;
        });
        drawing += "</svg>";
      }
      $("network-schematic").innerHTML = drawing;
      $("network-formula").innerHTML = calculationFormula("network");
    } else if (group === "divider") {
      for (const key of ["r1", "r2"]) {
        $("diagram-divider-" + key).textContent = key.toUpperCase();
      }
      $("panel-divider").querySelector(".formula").innerHTML = calculationFormula("divider");
    } else {
      $("diagram-" + group + "-r").textContent = "R";
      $("panel-" + group).querySelector(".formula").innerHTML = calculationFormula(group);
    }
  }

  function updateResistorButtons(group = "network") {
    const resistors = groups[group].fields.filter(f => f.resistor && !f.equivalent);
    const count = resistors.length;
    const prefix = group === "network" ? "" : group + "-";
    $(prefix + "add-resistor").disabled = count === 6;
    for (const field of resistors) field.row.querySelector(".delete-resistor").disabled = count === 2;
    $(prefix + "resistor-count").textContent = count + " of 6";
  }

  function removeResistor(field, group = "network") {
    if (groups[group].fields.filter(f => f.resistor && !f.equivalent).length <= 2) return;
    field.row.remove();
    groups[group].fields = groups[group].fields.filter(f => f !== field);
    updateResistorButtons(group);
    if (groups[group].unknown === field.key) {
      selectCalculation(group, group === "network" ? networkEquivalent : groups.ladder.fields.find(f => f.key === "voltage"));
    } else {
      markStale(group);
      calculate(group, false);
    }
  }

  addScalar("ohm", "voltage", "Voltage", "", "5", "V", "ohm-voltage");
  addResistance("ohm", "resistance", "R", "Resistance", "1", "kΩ", 5, "ohm-resistor");
  addScalar("ohm", "current", "Current", "", "", "mA", "ohm-current");
  addResistance("network", "r1", "R1", "", "1", "kΩ", 5, "network-resistors");
  addResistance("network", "r2", "R2", "", "1", "kΩ", 5, "network-resistors");
  const networkEquivalent = addResistance("network", "equivalent", "Req", "Equivalent", "", "Ω", null, "network-equivalent", true);
  $("network-equivalent").setAttribute("aria-live", "polite");
  $("network-equivalent").title = "Worst-case equivalent limits include every resistor's tolerance. A missing resistor is calculated from nominal values.";
  addScalar("divider", "vin", "Input voltage", "", "12", "V", "divider-vin");
  addResistance("divider", "r1", "R1", "Upper", "10", "kΩ", 1, "divider-resistors");
  addResistance("divider", "r2", "R2", "Lower", "10", "kΩ", 1, "divider-resistors");
  addScalar("divider", "vout", "Output voltage", "", "", "V", "divider-vout");
  const dividerCurrent = addScalar("divider", "current", "Current", "", "", "A", "divider-current");
  dividerCurrent.fixedOutput = true;
  dividerCurrent.choice.checked = true;
  dividerCurrent.choice.disabled = true;
  dividerCurrent.choice.title = "Current is always calculated";
  dividerCurrent.input.readOnly = true;
  dividerCurrent.input.tabIndex = -1;
  dividerCurrent.input.placeholder = "Calculate";
  dividerCurrent.unit.disabled = true;
  for (const bound of ["min", "max"]) {
    $("divider-current-" + bound).parentElement.hidden = true;
  }
  addLadderScalar("ladder", "voltage", "Supply voltage", "", "12", "V", "voltage", "ladder-voltage", false);
  addLadderResistance("r1", "R1", "1", 1, "ladder-resistors");
  addLadderResistance("r2", "R2", "1", 1, "ladder-resistors");
  addLadderCurrent();
  addLadderPower();
  addScalar("led", "vin", "Supply voltage", "", "5", "V", "led-vin");
  addScalar("led", "vf", "Forward voltage", "", "2", "V", "led-vf");
  addScalar("led", "current", "LED current", "", "20", "mA", "led-current");
  addResistance("led", "resistance", "R", "Limiting resistor", "", "Ω", 5, "led-resistor");

  for (const group of Object.keys(groups)) {
    if (group !== "network" && group !== "ladder") updatePower(group, null, null);
    calculate(group, false);
  }
  updateResistorButtons();
  updateResistorButtons("ladder");

  $("add-resistor").addEventListener("click", () => {
    const count = groups.network.fields.filter(f => !f.equivalent).length;
    if (count >= 6) return;
    const key = "r" + groups.network.nextId++;
    addResistance("network", key, key.toUpperCase(), "", "1", "kΩ", 5, "network-resistors");
    updateResistorButtons();
    markStale("network");
    calculate("network", false);
  });
  $("ladder-add-resistor").addEventListener("click", () => {
    const count = groups.ladder.fields.filter(field => field.resistor).length;
    if (count >= 6) return;
    const key = "r" + groups.ladder.nextId++;
    addLadderResistance(key, key.toUpperCase(), "1", 1, "ladder-resistors");
    updateResistorButtons("ladder");
    markStale("ladder");
    calculate("ladder", false);
  });
  document.querySelectorAll("[data-mode]").forEach(button => button.addEventListener("click", () => {
    if (groups.network.mode === button.dataset.mode) return;
    groups.network.mode = button.dataset.mode;
    document.querySelectorAll("[data-mode]").forEach(other => {
      const active = other === button;
      other.classList.toggle("active", active);
      other.setAttribute("aria-pressed", String(active));
    });
    selectCalculation("network", networkEquivalent);
  }));
  const tabs = Array.from(document.querySelectorAll("[data-tool]"));
  function activateTab(tab) {
    tabs.forEach(button => {
      const active = button === tab;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
      $("panel-" + button.dataset.tool).hidden = !active;
    });
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(tab));
    tab.addEventListener("keydown", event => {
      let next;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = tabs.length - 1;
      if (next !== undefined) {
        event.preventDefault();
        activateTab(tabs[next]);
        tabs[next].focus();
      }
    });
  });

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const dark = theme === "dark";
    $("theme-label").textContent = dark ? "Light mode" : "Dark mode";
    $("theme-toggle").setAttribute("aria-label", "Switch to " + (dark ? "light" : "dark") + " theme");
  }
  let savedTheme = null;
  try { savedTheme = localStorage.getItem("bench-theme"); }
  catch { $("theme-toggle").title = "Theme preference cannot be saved in this browser session."; }
  setTheme(savedTheme === "light" || savedTheme === "dark" ? savedTheme : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  $("theme-toggle").addEventListener("click", () => {
    const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setTheme(theme);
    try { localStorage.setItem("bench-theme", theme); }
    catch { $("theme-toggle").title = "Theme changed, but this browser does not allow saving the preference."; }
  });
})();
