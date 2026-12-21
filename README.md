# Electrical Engineering Calculators

This is a little web page for doing common DC voltage and resistance related calculations, such as:
  * Ohm's law
  * Resistor network (parallel and series)
  * Resistor voltage divider
  * Resistor ladder calculator with tolerance-aware node voltages
  * LED resistor calculator

Voltage is represented by U; its unit remains the volt (V).

Unlike most online calculators, this one doesn't simply calculate ideal resistor values, but supports picking resistor tolerance and reversely calculates deviated voltage, current and/or power ratings. This is the simple yet annoying part of the design process, but without it, electronics design is going to give bad surprises. Finally, it's ads free, so one can focus on engineering. It is done with AI using many long prompts.

To use it, simply open [index.html](https://mikkleini.github.io/eecalc/) in GitHub pages. If you want to use locally, clone this repository.

Open [tests.html](tests.html) to run the calculation and application tests. Some browsers require serving the files locally for the application tests.
