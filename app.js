(function () {
  "use strict";

  const math = globalThis.EEMath;
  const $ = id => document.getElementById(id);
  const groups = {
    ohm: { unknown: "current", fields: [] },
    network: { unknown: "equivalent", fields: [], mode: "parallel", nextId: 3 },
    divider: { unknown: "vout", fields: [] },
    led: { unknown: "resistance", fields: [] }
  };
  const parameterSymbols = { vin: "V<sub>IN</sub>", vout: "V<sub>OUT</sub>", vf: "V<sub>F</sub>", voltage: "V", current: "I", resistance: "R" };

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

  function boundsMarkup(group, key, labels = ["Min", "Max"], showLabels = false) {
    return labels.map(label => {
      const output = `<output class="table-output" id="${group}-${key}-${label.toLowerCase()}">—</output>`;
      return `<td>${showLabels ? `<span class="inline-result scalar-bound" hidden>${label}${output}</span>` : output}</td>`;
    }).join("");
  }

  function suggestionMarkup(group, key, label, choice, description) {
    return `<td><div class="suggestion-choice"><input id="${group}-${key}-${choice}" class="suggestion" type="text" readonly tabindex="-1" aria-label="${label} ${description}" placeholder="—"><button class="pick-suggestion" type="button" data-choice="${choice}" aria-label="Pick ${label} ${description}" title="Pick ${description}" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l4 4L19 6"/></svg></button></div></td>`;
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
      (equivalent ? boundsMarkup(group, key, ["Tolerance", "Min", "Max"]) : `<td><select id="${group}-${key}-tolerance" aria-label="${label} tolerance" title="Tolerances below 0.5% use E192 nominal values.">${optionMarkup(math.tolerances, percent, t => t.percent, t => t.percent + "%" + (t.percent >= 0.5 ? " (" + t.series + ")" : ""))}</select></td>` + suggestionMarkup(group, key, label, "selected", "nearest in class") + suggestionMarkup(group, key, label, "nearest", "nearest")) +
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
      valueMarkup(group, key, label, initial, quantity, unit) + "<td></td>" +
      boundsMarkup(group, key, ["Min", "Max"], true) + "<td></td>";
    $(container).append(row);
    const field = { ...valueField(group, key, label, row, quantity), resistor: false };
    groups[group].fields.push(field);
    bindField(group, field);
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
      markStale(group);
      updateSchematic(group);
    });
    bindUnits(field, () => {
      validateField(field);
      updateSuggestions(group, field);
      markStale(group);
      updateSchematic(group);
    });
    if (field.tolerance) field.tolerance.addEventListener("change", () => {
      updateSuggestions(group, field);
      markStale(group);
    });
    for (const button of field.row.querySelectorAll(".pick-suggestion")) {
      button.addEventListener("click", () => {
        const choice = field.suggestions[button.dataset.choice];
        writeField(field, choice.value);
        field.tolerance.value = String(choice.percent);
        updateSuggestions(group, field);
        markStale(group);
        updateSchematic(group);
      });
    }
    syncCalculate(group);
    updateSuggestions(group, field);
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
    updateSchematic(group);
  }

  function syncCalculate(group) {
    for (const field of groups[group].fields) {
      const solving = groups[group].unknown === field.key;
      field.choice.checked = solving;
      field.input.readOnly = solving;
      field.input.tabIndex = solving ? -1 : 0;
      field.input.setAttribute("aria-readonly", String(solving));
      field.input.placeholder = solving ? "Calculate" : "Enter value";
      if (field.unit) field.unit.disabled = solving;
      if (solving) setInvalid(field, "");
      if (!field.resistor) field.row.querySelectorAll(".scalar-bound").forEach(bound => { bound.hidden = !solving; });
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
      button.disabled = value === null;
      if (value === null) {
        input.value = "";
        input.removeAttribute("title");
        continue;
      }
      const choice = field.suggestions[button.dataset.choice];
      input.value = math.engineering(choice.value) + " · " + choice.percent + "% " + choice.series;
      input.title = input.value + " (nominal difference " + math.formatNumber(Math.abs(choice.value - value) / value * 100, 4) + "%)";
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
    const description = { ohm: "Power", led: "Resistor power dissipation" }[group] || "Resistors power dissipation";
    const symbol = group === "ohm" ? "P" : "P<sub>R</sub>";
    const choice = '<input class="calculate-choice" type="checkbox" checked disabled aria-label="Power is always calculated" title="Power is always calculated">';
    if (!groups[group].powerField) {
      $(group + "-power").innerHTML = `<tr class="power-row"><td class="calculate-cell">${choice}</td><th scope="row"><span class="field-name"><span class="parameter-symbol">${symbol}</span><small>${description}</small></span></th>${valueMarkup(group, "power", description, "", "power", "W")}<td></td>${boundsMarkup(group, "power")}<td></td></tr>`;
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
    field.row.querySelector("th").title = power !== null && !range ? "Nominal only; resistor tolerance is ignored when solving a resistance." : description;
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

  function collect(group) {
    const values = {};
    let firstInvalid = null;
    for (const field of groups[group].fields) {
      if (field.key === groups[group].unknown) continue;
      const value = validateField(field);
      if (value === null && !firstInvalid) firstInvalid = field;
      values[field.key] = value;
    }
    if (firstInvalid) {
      firstInvalid.input.focus();
      throw new Error(firstInvalid.label + ": " + firstInvalid.input.title);
    }
    return values;
  }

  function calculate(group) {
    try {
      const state = groups[group];
      const values = collect(group);
      const solved = state.fields.find(field => field.key === state.unknown);
      if (group === "network") {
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
        if (!solved.resistor) {
          const format = value => math.engineering(value, solved.quantity);
          $(group + "-" + state.unknown + "-min").textContent = format(result.range.min);
          $(group + "-" + state.unknown + "-max").textContent = format(result.range.max);
        }
        updatePower(group, result.power, result.powerRange);
      }
      $(group + "-error").hidden = true;
      const status = $(group + "-status");
      status.dataset.calculated = "true";
      status.textContent = "";
      status.classList.remove("stale");
      updateSchematic(group);
    } catch (error) {
      const box = $(group + "-error");
      box.textContent = error.message;
      box.hidden = false;
      const status = $(group + "-status");
      status.textContent = "Calculation failed · check inputs";
      status.classList.add("stale");
    }
  }

  function diagramValue(field) {
    if (!field || !field.input.value.trim()) return "";
    try { return math.engineering(math.parseQuantity(field.input.value, Number(field.unit.value), "resistance").value); }
    catch { return "Invalid value"; }
  }

  function updateSchematic(group) {
    if (group === "network") {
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
          drawing += `<path class="wire" d="M${x} 67V104 M${x} 149V187"/><rect class="resistor-shape" x="${x - 10}" y="104" width="20" height="45" rx="2"/><circle class="junction" cx="${x}" cy="67" r="2.5"/><circle class="junction" cx="${x}" cy="187" r="2.5"/><text x="${x}" y="94" text-anchor="middle">${field.label}</text><text class="value-text" x="${x}" y="210" text-anchor="middle">${diagramValue(field) || "?"}</text>`;
        });
        drawing += "</svg>";
      } else {
        drawing = `<svg viewBox="0 0 320 270" role="img" aria-label="${n} resistors connected in series"><circle class="terminal" cx="117" cy="16" r="4"/><circle class="terminal" cx="117" cy="254" r="4"/>`;
        const step = 226 / n;
        resistors.forEach((field, i) => {
          const y = 22 + i * step;
          const h = Math.min(37, step - 10);
          drawing += `<path class="wire" d="M117 ${i === 0 ? 20 : y - 5}V${y + 3} M117 ${y + 3 + h}V${i === n - 1 ? 250 : y + step - 5}"/><rect class="resistor-shape" x="107" y="${y + 3}" width="20" height="${h}" rx="2"/><text x="146" y="${y + h / 2 + 7}">${field.label}</text><text class="value-text" x="179" y="${y + h / 2 + 7}">${diagramValue(field) || "?"}</text>`;
        });
        drawing += "</svg>";
      }
      $("network-schematic").innerHTML = drawing;
      $("network-formula").innerHTML = state.mode === "parallel" ? "1 / R<sub>eq</sub> = 1 / R₁ + 1 / R₂ + …" : "R<sub>eq</sub> = R₁ + R₂ + …";
    } else if (group === "divider") {
      for (const key of ["r1", "r2"]) {
        const field = groups.divider.fields.find(f => f.key === key);
        $("diagram-divider-" + key).textContent = key.toUpperCase() + (diagramValue(field) ? " · " + diagramValue(field) : "");
      }
    } else {
      const field = groups[group].fields.find(f => f.resistor);
      $("diagram-" + group + "-r").textContent = "R" + (diagramValue(field) ? " · " + diagramValue(field) : "");
    }
  }

  function updateResistorButtons() {
    const resistors = groups.network.fields.filter(f => !f.equivalent);
    const count = resistors.length;
    $("add-resistor").disabled = count === 6;
    for (const field of resistors) field.row.querySelector(".delete-resistor").disabled = count === 2;
    $("resistor-count").textContent = count + " of 6";
  }

  function removeResistor(field) {
    if (groups.network.fields.filter(f => !f.equivalent).length <= 2) return;
    field.row.remove();
    groups.network.fields = groups.network.fields.filter(f => f !== field);
    updateResistorButtons();
    if (groups.network.unknown === field.key) {
      selectCalculation("network", networkEquivalent);
    } else {
      updateSchematic("network");
      markStale("network");
    }
  }

  addScalar("ohm", "current", "Current", "", "", "mA", "ohm-current");
  addScalar("ohm", "voltage", "Voltage", "", "5", "V", "ohm-voltage");
  addResistance("ohm", "resistance", "R", "Resistance", "1", "kΩ", 5, "ohm-resistor");
  addResistance("network", "r1", "R1", "", "1", "kΩ", 5, "network-resistors");
  addResistance("network", "r2", "R2", "", "1", "kΩ", 5, "network-resistors");
  const networkEquivalent = addResistance("network", "equivalent", "Req", "Equivalent", "", "Ω", null, "network-equivalent", true);
  $("network-equivalent").setAttribute("aria-live", "polite");
  $("network-equivalent").title = "Worst-case equivalent limits include every resistor's tolerance. A missing resistor is calculated from nominal values.";
  addScalar("divider", "vin", "Input voltage", "", "12", "V", "divider-vin");
  addResistance("divider", "r1", "R1", "Upper", "10", "kΩ", 1, "divider-resistors");
  addResistance("divider", "r2", "R2", "Lower", "10", "kΩ", 1, "divider-resistors");
  addScalar("divider", "vout", "Output voltage", "", "", "V", "divider-vout");
  addScalar("led", "vin", "Supply voltage", "", "5", "V", "led-vin");
  addScalar("led", "vf", "Forward voltage", "", "2", "V", "led-vf");
  addScalar("led", "current", "LED current", "", "20", "mA", "led-current");
  addResistance("led", "resistance", "R", "Limiting resistor", "", "Ω", 5, "led-resistor");

  for (const group of Object.keys(groups)) {
    $( "form-" + group).addEventListener("submit", event => { event.preventDefault(); calculate(group); });
    if (group !== "network") updatePower(group, null, null);
    updateSchematic(group);
  }
  updateResistorButtons();

  $("add-resistor").addEventListener("click", () => {
    const count = groups.network.fields.filter(f => !f.equivalent).length;
    if (count >= 6) return;
    const key = "r" + groups.network.nextId++;
    addResistance("network", key, key.toUpperCase(), "", "1", "kΩ", 5, "network-resistors");
    updateResistorButtons();
    updateSchematic("network");
    markStale("network");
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
