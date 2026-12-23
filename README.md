# CODE — Interactive Digital Logic & Computer Architecture

An interactive 2D digital logic and computer architecture game inspired by Charles Petzold's *"Code: The Hidden Language of Computer Hardware and Software"*.

## Features
- **Tick-Based Simulation Engine:** Feedback-safe discrete 1-tick propagation supporting oscillators, cross-coupled NOR latches, master-slave D flip-flops, and ripple counters.
- **4-Chapter, 16-Level Petzold Campaign:** Progress physically from switches and lightbulbs to electromagnetic relays, earned logic gates (`NOT`, `AND`, `OR`, `NOR`, `NAND`, `XOR`), adders, memory latches, and a 4-bit binary counter with a live interactive truth table and automated step-through test runner.
- **Custom IC Packaging & Peek Inside:** Package any circuit into custom-shaped chips with configurable pin edges/labels, isolated nested instancing, and double-click live internal debugging.
- **Sandbox Lab:** Multi-project freeform workbench with an HTML5 2D Canvas, orthogonal obstacle-avoiding wire routing, T-junction branching, multi-channel Logic Oscilloscope, **Petzold Paper** & **Dark PCB Lab** themes, educational `+V / GND` rail overlay, and JSON import/export.

## Development

```bash
npm install
npm test
npm run dev
npm run build
```
