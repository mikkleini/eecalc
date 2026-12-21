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
  const parameterSymbols = { vin: "Uin", vout: "Uout", vf: "Uf", voltage: "U", current: "I", resistance: "R", power: "P" };

  function cloneTemplate(id) {
    return document.getElementById(id).content.firstElementChild.cloneNode(true);
  }

  function setUnitOptions(select, quantity, selectedLabel) {
    select.replaceChildren();
    math.quantityUnits[quantity].forEach((unit, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = unit.label;
      option.selected = unit.label === selectedLabel;
      select.append(option);
    });
  }

  function configureRow(row, group, key, label, subtitle, initial, quantity, unitLabel) {
    const choice = row.querySelector(".calculate-choice");
    choice.id = group + "-" + key + "-calculate";
    choice.checked = groups[group].unknown === key;
    choice.setAttribute("aria-label", "Calculate " + label);
    choice.title = "Calculate " + label;

    const name = row.querySelector(".field-name");
    name.htmlFor = choice.id;
    name.querySelector(".parameter-symbol").textContent = parameterSymbols[key] || label;
    name.querySelector("small").textContent = subtitle || (parameterSymbols[key] ? label : "");

    const input = row.querySelector(".value-input");
    input.id = group + "-" + key + "-value";
    input.value = initial;
    input.setAttribute("aria-label", label + (quantity === "resistance" ? " resistance" : ""));

    const unit = row.querySelector(".unit-select");
    unit.id = group + "-" + key + "-unit";
    unit.setAttribute("aria-label", label + " unit");
    setUnitOptions(unit, quantity, unitLabel);
  }

  function valueField(group, key, label, row, quantity) {
    return { key, label, row, quantity, input: $(group + "-" + key + "-value"), unit: $(group + "-" + key + "-unit"), choice: $(group + "-" + key + "-calculate") };
  }

  function addResistance(group, key, label, subtitle, initial, unit, percent, container, equivalent = false) {
    const row = cloneTemplate("template-resistor-row");
    row.className = equivalent ? "equivalent-row" : "resistor-row";
    configureRow(row, group, key, label, subtitle, initial, "resistance", unit);
    const tolerance = row.querySelector(".tolerance-select");
    tolerance.id = group + "-" + key + "-tolerance";
    tolerance.setAttribute("aria-label", label + " tolerance");
    tolerance.title = "Tolerances below 0.5% have no E-series class.";
    tolerance.replaceChildren();
    math.tolerances.forEach(t => {
      const option = document.createElement("option");
      option.value = String(t.percent);
      option.textContent = t.percent + "%" + (t.series ? " (" + t.series + ")" : "");
      option.selected = t.percent === percent;
      tolerance.append(option);
    });
    const suggestion = row.querySelector(".suggestion");
    suggestion.id = group + "-" + key + "-selected";
    ["min", "max"].forEach(bound => row.querySelector(".bound-" + bound).id = group + "-" + key + "-" + bound);
    if (equivalent) {
      tolerance.hidden = true;
      tolerance.removeAttribute("id");
      const toleranceOutput = row.querySelector(".tolerance-output");
      toleranceOutput.hidden = false;
      toleranceOutput.id = group + "-" + key + "-tolerance";
      row.querySelector(".suggestion-choice").hidden = true;
    }
    const deleteButton = row.querySelector(".delete-resistor");
    if (equivalent || group !== "network") deleteButton.hidden = true;
    $(container).append(row);
    const field = { ...valueField(group, key, label, row, "resistance"), resistor: true, equivalent, tolerance: equivalent ? null : $(group + "-" + key + "-tolerance") };
    groups[group].fields.push(field);
    bindField(group, field);
    if (group === "network" && !equivalent) row.querySelector(".delete-resistor").addEventListener("click", () => removeResistor(field));
    return field;
  }

  function addScalar(group, key, label, subtitle, initial, unit, container) {
    const row = cloneTemplate("template-scalar-row");
    row.className = "scalar-row";
    const quantity = key === "current" ? "current" : "voltage";
    configureRow(row, group, key, label, subtitle, initial, quantity, unit);
    ["min", "max"].forEach(bound => row.querySelector(".bound-" + bound).id = group + "-" + key + "-" + bound);
    $(container).append(row);
    const field = { ...valueField(group, key, label, row, quantity), resistor: false };
    groups[group].fields.push(field);
    bindField(group, field);
    return field;
  }

  function addLadderScalar(group, key, label, subtitle, initial, unit, quantity, container) {
    const row = cloneTemplate("template-ladder-scalar-row");
    row.className = "scalar-row";
    configureRow(row, group, key, label, subtitle, initial, quantity, unit);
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
    const row = cloneTemplate("template-ladder-resistor-row");
    row.className = "resistor-row";
    configureRow(row, "ladder", key, label, "", initial, "resistance", "kΩ");
    const tolerance = row.querySelector(".tolerance-select");
    tolerance.id = "ladder-" + key + "-tolerance";
    tolerance.setAttribute("aria-label", label + " tolerance");
    tolerance.replaceChildren();
    math.tolerances.forEach(t => {
      const option = document.createElement("option");
      option.value = String(t.percent);
      option.textContent = t.percent + "%" + (t.series ? " (" + t.series + ")" : "");
      option.selected = t.percent === percent;
      tolerance.append(option);
    });
    row.querySelector(".suggestion").id = "ladder-" + key + "-selected";
    row.querySelector(".node-voltage").id = "ladder-" + key + "-voltage";
    row.querySelector(".bound-min").id = "ladder-" + key + "-min";
    row.querySelector(".bound-max").id = "ladder-" + key + "-max";
    if (key === "r1") {
      row.querySelector(".bound-min").hidden = true;
      row.querySelector(".bound-max").hidden = true;
    }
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
    const row = $("ladder-power").querySelector("tr");
    const field = valueField("ladder", "power", "Power loss", row, "power");
    setUnitOptions(field.unit, "power", "W");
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
    const row = $("ladder-current").querySelector("tr");
    const field = valueField("ladder", "current", "Current", row, "current");
    setUnitOptions(field.unit, "current", "A");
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
    if (!groups[group].powerField) {
      const row = $(group + "-power").querySelector("tr");
      const field = valueField(group, "power", description, row, "power");
      setUnitOptions(field.unit, "power", "W");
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
          $("ladder-" + field.key + "-min").textContent = "—";
          $("ladder-" + field.key + "-max").textContent = "—";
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
        current: "I = U / R",
        voltage: "U = I × R",
        resistance: "R = U / I"
      },
      divider: {
        vin: "Uin = Uout × (R₁ + R₂) / R₂",
        vout: "Uout = Uin × R₂ / (R₁ + R₂)",
        r1: "R₁ = R₂ × (Uin / Uout − 1)",
        r2: "R₂ = R₁ × Uout / (Uin − Uout)"
      },
      led: {
        vin: "Uin = Uf + I × R",
        vf: "Uf = Uin − I × R",
        current: "I = (Uin − Uf) / R",
        resistance: "R = (Uin − Uf) / I"
      }
    };
    if (group === "network") {
      const resistors = groups.network.fields.filter(field => !field.equivalent);
      const terms = resistors.map(field => field.label);
      if (unknown === "equivalent") return groups.network.mode === "parallel"
        ? "Req = 1 / (" + terms.map(term => "1 / " + term).join(" + ") + ")"
        : "Req = " + terms.join(" + ");
      const solved = resistors.find(field => field.key === unknown);
      const known = resistors.filter(field => field !== solved).map(field => field.label);
      return groups.network.mode === "parallel"
        ? solved.label + " = 1 / (1 / Req" + known.map(term => " − 1 / " + term).join("") + ")"
        : solved.label + " = Req" + known.map(term => " − " + term).join("");
    }
    if (group === "ladder") {
      const resistors = groups.ladder.fields.filter(field => field.resistor);
      const terms = resistors.map(field => field.label);
      const sum = terms.join(" + ");
      return "I = U / (" + sum + ")";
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
      resistors.forEach((field, index) => {
        const part = $("ladder-schematic-r" + (index + 1));
        if (part) {
          part.removeAttribute("hidden");
          part.querySelector("text").textContent = field.label;
        }
      });
      for (let index = resistors.length; index < 6; index++) {
        const part = $("ladder-schematic-r" + (index + 1));
        if (part) part.setAttribute("hidden", "");
      }
      const groundY = 45 + resistors.length * 54;
      $("ladder-ground").setAttribute("transform", "translate(0 " + groundY + ")");
      $("ladder-schematic-svg").setAttribute("viewBox", "0 0 320 " + (groundY + 18));
      $("ladder-current-formula").textContent = calculationFormula("ladder");
    } else if (group === "network") {
      const state = groups.network;
      const resistors = state.fields.filter(field => !field.equivalent);
      $("network-schematic-parallel").toggleAttribute("hidden", state.mode !== "parallel");
      $("network-schematic-series").toggleAttribute("hidden", state.mode !== "series");
      $("network-series-end").setAttribute("cy", String(16 + resistors.length * 38));
      $("network-schematic-series").setAttribute("viewBox", "0 0 320 " + (32 + resistors.length * 38));
      resistors.forEach((field, index) => {
        for (const mode of ["parallel", "series"]) {
          const label = $("network-schematic-" + mode + "-r" + (index + 1));
          if (label) {
            label.textContent = field.label;
            label.closest("g").removeAttribute("hidden");
          }
        }
      });
      for (let index = resistors.length; index < 6; index++) {
        for (const mode of ["parallel", "series"]) {
          const part = $("network-schematic-" + mode + "-r" + (index + 1));
          if (part) part.closest("g").setAttribute("hidden", "");
        }
      }
      $("network-formula").textContent = calculationFormula("network");
    } else if (group === "divider") {
      for (const key of ["r1", "r2"]) {
        $("diagram-divider-" + key).textContent = key.toUpperCase();
      }
      $("panel-divider").querySelector(".formula").textContent = calculationFormula("divider");
    } else {
      $("diagram-" + group + "-r").textContent = "R";
      $("panel-" + group).querySelector(".formula").textContent = calculationFormula(group);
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
    groups[group].fields.filter(f => f.resistor && !f.equivalent).forEach((resistor, index) => {
      const label = "R" + (index + 1);
      resistor.label = label;
      resistor.row.querySelector(".parameter-symbol").textContent = label;
      resistor.choice.setAttribute("aria-label", "Calculate " + label);
      if (group === "network") resistor.choice.title = "Calculate " + label;
      resistor.input.setAttribute("aria-label", label + " resistance");
      resistor.unit.setAttribute("aria-label", label + " unit");
      resistor.tolerance.setAttribute("aria-label", label + " tolerance");
      if (group === "ladder") {
        for (const bound of ["min", "max"]) resistor.row.querySelector(".bound-" + bound).hidden = index === 0;
      }
    });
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
  const dividerCurrent = valueField("divider", "current", "Current", $("divider-current").querySelector("tr"), "current");
  setUnitOptions(dividerCurrent.unit, "current", "A");
  addLadderScalar("ladder", "voltage", "Supply voltage", "", "12", "V", "voltage", "ladder-voltage");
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
    addResistance("network", key, "R" + (count + 1), "", "1", "kΩ", 5, "network-resistors");
    updateResistorButtons();
    markStale("network");
    calculate("network", false);
  });
  $("ladder-add-resistor").addEventListener("click", () => {
    const count = groups.ladder.fields.filter(field => field.resistor).length;
    if (count >= 6) return;
    const key = "r" + groups.ladder.nextId++;
    addLadderResistance(key, "R" + (count + 1), "1", 1, "ladder-resistors");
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
