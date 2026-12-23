import { ComponentInstance } from '../types/circuit';
import { CampaignChapter, CampaignLevel } from '../types/campaign';

export const CAMPAIGN_CHAPTERS: CampaignChapter[] = [
  {
    id: 'ch_1',
    number: 1,
    title: 'Chapter 1: Electricity & Logic with Switches',
    subtitle: 'Build closed DC circuits and Boolean conditions using only batteries, switches, lamps, and earth ground.',
    chapterRef: 'Chapters 5–10',
  },
  {
    id: 'ch_2',
    number: 2,
    title: 'Chapter 2: Relays & Building Gates from Scratch',
    subtitle: 'Replace manual fingers with electromagnetic relays—and earn every logic gate symbol physically.',
    chapterRef: 'Chapter 11',
  },
  {
    id: 'ch_3',
    number: 3,
    title: 'Chapter 3: Binary Arithmetic (Gates & Modules)',
    subtitle: 'Combine your earned gates into reusable chips to add 1-bit and 4-bit binary numbers.',
    chapterRef: 'Chapter 12',
  },
  {
    id: 'ch_4',
    number: 4,
    title: 'Chapter 4: Feedback, Flip-Flops & Memory',
    subtitle: 'Turn propagation delay into oscillations, 1-bit memory latches, edge-triggered airlocks, and binary counters.',
    chapterRef: 'Chapter 14',
  },
];

function makeToggleSwitches(
  names: string[],
  x: number,
  startY: number,
  stepY: number,
): ComponentInstance[] {
  return names.map((name, i) => ({
    id: `in_${name}`,
    kind: 'INPUT_SWITCH',
    x,
    y: startY + i * stepY,
    rotation: 0,
    label: name,
    portKey: name,
    initialValue: 0,
    locked: true,
  }));
}

function makeSpstSwitches(
  names: string[],
  x: number,
  startY: number,
  stepY: number,
): ComponentInstance[] {
  return names.map((name, i) => ({
    id: `in_${name}`,
    kind: 'SPST_SWITCH',
    x,
    y: startY + i * stepY,
    rotation: 0,
    label: `Switch ${name}`,
    portKey: name,
    initialValue: 0,
    locked: true,
  }));
}

function makeLeds(
  names: string[],
  x: number,
  startY: number,
  stepY: number,
): ComponentInstance[] {
  return names.map((name, i) => ({
    id: `out_${name}`,
    kind: 'LED',
    x,
    y: startY + i * stepY,
    rotation: 0,
    label: name,
    portKey: name,
    locked: true,
  }));
}

export const CAMPAIGN_LEVELS: CampaignLevel[] = [
  // =========================================================================
  // CHAPTER 1: ELECTRICITY & LOGIC WITH SWITCHES (NO LOGIC GATES ALLOWED)
  // =========================================================================
  {
    number: 1,
    chapterNumber: 1,
    id: 'lvl_1_telegraph',
    title: 'The Telegraph Loop',
    chapterRef: 'Ch. 5–6 • Seeing Around Corners',
    conceptIntro:
      'Electricity only flows when there is a complete closed path from the +V battery back to Earth (GND). Wire the +V Battery through the Telegraph Key to the Lightbulb, and return the bulb’s bottom terminal to Earth Ground.',
    hints: {
      concept:
        'A battery cannot push electricity unless the loop returns to Earth Ground (GND), and any open switch breaks the loop.',
      structure:
        'Route one path from +V through the Telegraph Key into the Lamp’s IN terminal, then connect the Lamp’s bottom GND terminal to Earth.',
      blueprint:
        'Wire +V (right pin) → Key (IN) → Key (OUT) → Lamp (IN), and Lamp (GND) → Earth (GND). Click Key to toggle it closed.',
    },
    unlocksText: 'Unlocks Series Switch Circuits',
    challenges: [
      {
        id: 'ch_1_telegraph',
        title: 'The Telegraph Loop',
        subtitle: 'Light the lamp through the Telegraph Key and Earth return.',
        allowedPrimitives: ['VCC', 'SPST_SWITCH', 'LIGHTBULB', 'GROUND'],
        allowCustomModules: false,
        starterBoard: {
          id: 'board_lvl1',
          name: 'Level 1: The Telegraph Loop',
          components: [
            { id: 'c_vcc', kind: 'VCC', x: -240, y: -40, rotation: 0, label: '+V', locked: true },
            {
              id: 'c_key',
              kind: 'SPST_SWITCH',
              x: -80,
              y: -40,
              rotation: 0,
              label: 'Key',
              portKey: 'Key',
              initialValue: 0,
              locked: true,
            },
            {
              id: 'c_lamp',
              kind: 'LIGHTBULB',
              x: 120,
              y: -40,
              rotation: 0,
              label: 'Lamp',
              portKey: 'Lamp',
              locked: true,
            },
            { id: 'c_gnd', kind: 'GROUND', x: 120, y: 100, rotation: 0, label: 'Earth', locked: true },
          ],
          wires: [],
        },
        verification: {
          kind: 'earth_return_lamp',
          switchPortKey: 'Key',
          lampPortKey: 'Lamp',
        },
      },
    ],
  },

  {
    number: 2,
    chapterNumber: 1,
    id: 'lvl_2_series_and',
    title: 'Switches in Series (Physical AND)',
    chapterRef: 'Ch. 10 • Logic and Switches',
    conceptIntro:
      'Place two switches one after another in a single chain (series). Because current must travel through both bridges to reach the Lamp, the bulb illuminates ONLY when Switch A AND Switch B are closed.',
    hints: {
      concept:
        'Electricity must pass through Switch A and then Switch B to reach the bulb—if either switch is open, the loop breaks.',
      structure:
        'Chain +V → Switch A → Switch B → Lamp (IN), and wire Lamp (GND) to Earth.',
      blueprint:
        'Connect +V.out → Switch A.in, Switch A.out → Switch B.in, Switch B.out → Lamp.in, and Lamp.gnd → Earth.gnd.',
    },
    unlocksText: 'Unlocks Parallel Switch Circuits',
    challenges: [
      {
        id: 'ch_2_series_and',
        title: 'Switches in Series (AND)',
        subtitle: 'Light Lamp ONLY when Switch A AND Switch B are closed.',
        allowedPrimitives: ['VCC', 'SPST_SWITCH', 'LIGHTBULB', 'GROUND'],
        allowCustomModules: false,
        starterBoard: {
          id: 'board_lvl2',
          name: 'Level 2: Switches in Series',
          components: [
            { id: 'vcc', kind: 'VCC', x: -300, y: -40, rotation: 0, label: '+V', locked: true },
            ...makeSpstSwitches(['A', 'B'], -100, -40, 0).map((c, idx) => ({
              ...c,
              x: idx === 0 ? -160 : 0,
              y: -40,
            })),
            { id: 'out_Lamp', kind: 'LIGHTBULB', x: 180, y: -40, rotation: 0, label: 'Lamp', portKey: 'Lamp', locked: true },
            { id: 'gnd', kind: 'GROUND', x: 180, y: 100, rotation: 0, label: 'Earth', locked: true },
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 4,
          cases: [
            { label: 'Both Open', inputs: { A: 0, B: 0 }, expectedOutputs: { Lamp: 0 } },
            { label: 'Only B Closed', inputs: { A: 0, B: 1 }, expectedOutputs: { Lamp: 0 } },
            { label: 'Only A Closed', inputs: { A: 1, B: 0 }, expectedOutputs: { Lamp: 0 } },
            { label: 'A & B Both Closed', inputs: { A: 1, B: 1 }, expectedOutputs: { Lamp: 1 } },
          ],
        },
      },
    ],
  },

  {
    number: 3,
    chapterNumber: 1,
    id: 'lvl_3_parallel_or',
    title: 'Switches in Parallel (Physical OR)',
    chapterRef: 'Ch. 10 • Logic and Switches',
    conceptIntro:
      'Instead of one single chain, split the wire from +V into two side-by-side branches—one through Switch A and one through Switch B—then rejoin them at the Lamp. Closing EITHER switch lights the bulb!',
    hints: {
      concept:
        'Parallel paths give electricity two alternate routes around an open switch—current only needs one closed branch.',
      structure:
        'Connect +V to the inputs of BOTH Switch A and Switch B, then connect BOTH switch outputs to Lamp (IN) and ground the Lamp.',
      blueprint:
        'Wire +V.out → Switch A.in AND +V.out → Switch B.in. Wire Switch A.out → Lamp.in AND Switch B.out → Lamp.in, then Lamp.gnd → Earth.gnd.',
    },
    unlocksText: 'Unlocks Multi-Switch Logic Puzzles',
    challenges: [
      {
        id: 'ch_3_parallel_or',
        title: 'Switches in Parallel (OR)',
        subtitle: 'Light Lamp when Switch A OR Switch B (or both) is closed.',
        allowedPrimitives: ['VCC', 'SPST_SWITCH', 'LIGHTBULB', 'GROUND'],
        allowCustomModules: false,
        starterBoard: {
          id: 'board_lvl3',
          name: 'Level 3: Switches in Parallel',
          components: [
            { id: 'vcc', kind: 'VCC', x: -280, y: 0, rotation: 0, label: '+V', locked: true },
            ...makeSpstSwitches(['A', 'B'], -80, -60, 120),
            { id: 'out_Lamp', kind: 'LIGHTBULB', x: 180, y: 0, rotation: 0, label: 'Lamp', portKey: 'Lamp', locked: true },
            { id: 'gnd', kind: 'GROUND', x: 180, y: 120, rotation: 0, label: 'Earth', locked: true },
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 4,
          cases: [
            { label: 'Both Open', inputs: { A: 0, B: 0 }, expectedOutputs: { Lamp: 0 } },
            { label: 'Switch B Closed', inputs: { A: 0, B: 1 }, expectedOutputs: { Lamp: 1 } },
            { label: 'Switch A Closed', inputs: { A: 1, B: 0 }, expectedOutputs: { Lamp: 1 } },
            { label: 'Both Closed', inputs: { A: 1, B: 1 }, expectedOutputs: { Lamp: 1 } },
          ],
        },
      },
    ],
  },

  {
    number: 4,
    chapterNumber: 1,
    id: 'lvl_4_cat_puzzle',
    title: 'The Pet-Selection Switch Puzzle',
    chapterRef: 'Ch. 10 • "(A OR B) AND C"',
    conceptIntro:
      'In Chapter 10 of "Code", Petzold expresses the rule for choosing a pet: "White OR Tan, AND Neutered" — (A OR B) AND C. Combine parallel switches (A, B) in series with switch C so the Lamp glows only when C is closed AND at least one of A or B is closed.',
    hints: {
      concept:
        'An OR group (parallel branches) followed by an AND stage (series switch) evaluates (A OR B) AND C physically with zero gates.',
      structure:
        'Wire Switch A and Switch B in parallel first, join their outputs into Switch C, and send Switch C’s output to the grounded Lamp.',
      blueprint:
        'Connect +V.out → A.in & B.in; connect A.out & B.out → C.in; connect C.out → Lamp.in; connect Lamp.gnd → Earth.gnd.',
    },
    unlocksText: 'Unlocks Chapter 2: Electromagnetic Relays',
    unlockReward: {
      unlockedKinds: ['RELAY'],
      headline: 'Chapter 1 Complete — Relay Unlocked!',
      transformationLabel: '[Manual Fingers + Switches] ➔ [Electromagnetic Relay]',
      takeaway:
        'Now that you understand series and parallel switches, the electromagnetic Relay lets electricity flip switches automatically!',
      symbolBadges: ['RELAY'],
    },
    challenges: [
      {
        id: 'ch_4_cat_puzzle',
        title: 'Combined Switch Logic: (A OR B) AND C',
        subtitle: 'Lamp glows ONLY when (A = 1 OR B = 1) AND C = 1.',
        allowedPrimitives: ['VCC', 'SPST_SWITCH', 'LIGHTBULB', 'GROUND'],
        allowCustomModules: false,
        starterBoard: {
          id: 'board_lvl4',
          name: 'Level 4: Switch Puzzle',
          components: [
            { id: 'vcc', kind: 'VCC', x: -320, y: 0, rotation: 0, label: '+V', locked: true },
            ...makeSpstSwitches(['A', 'B'], -140, -60, 120),
            {
              id: 'in_C',
              kind: 'SPST_SWITCH',
              x: 40,
              y: 0,
              rotation: 0,
              label: 'Switch C',
              portKey: 'C',
              initialValue: 0,
              locked: true,
            },
            { id: 'out_Lamp', kind: 'LIGHTBULB', x: 240, y: 0, rotation: 0, label: 'Lamp', portKey: 'Lamp', locked: true },
            { id: 'gnd', kind: 'GROUND', x: 240, y: 120, rotation: 0, label: 'Earth', locked: true },
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 4,
          cases: [
            { inputs: { A: 0, B: 0, C: 0 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 0, B: 0, C: 1 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 0, B: 1, C: 0 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 0, B: 1, C: 1 }, expectedOutputs: { Lamp: 1 } },
            { inputs: { A: 1, B: 0, C: 0 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 1, B: 0, C: 1 }, expectedOutputs: { Lamp: 1 } },
            { inputs: { A: 1, B: 1, C: 0 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 1, B: 1, C: 1 }, expectedOutputs: { Lamp: 1 } },
          ],
        },
      },
    ],
  },

  // =========================================================================
  // CHAPTER 2: RELAYS & BUILDING GATES FROM SCRATCH
  // =========================================================================
  {
    number: 5,
    chapterNumber: 2,
    id: 'lvl_5_relay_repeater',
    title: 'The Telegraph Repeater (Buffer)',
    chapterRef: 'Ch. 11 • Replacing Fingers with Coils',
    conceptIntro:
      'Long telegraph wires lose strength over miles. Samuel Morse solved this with a Relay: a weak switch current energizes an electromagnet COIL, which mechanically pulls COM onto NO (Normally Open) to power a fresh local +V battery for the Lamp!',
    hints: {
      concept:
        'A Relay separates the control circuit (Switch A → COIL) from the powered output circuit (+V → COM → NO → Lamp → GND).',
      structure:
        'Place a Relay. Power its COIL through Switch A, supply +V to its COM contact, and connect its NO (Normally Open) output to the grounded Lamp.',
      blueprint:
        'Wire +V1 → Switch A.in, Switch A.out → Relay.COIL; wire +V2 → Relay.COM, Relay.NO → Lamp.in, and Lamp.gnd → Earth.gnd.',
    },
    unlocksText: 'Unlocks Buffer Symbol & Relay Inverter',
    unlockReward: {
      unlockedKinds: ['BUFFER'],
      headline: 'Telegraph Repeater Built — Buffer Unlocked!',
      transformationLabel: '[Switch + Relay NO + Lamp] ➔ [BUFFER Gate]',
      takeaway:
        'A Buffer regenerates a clean digital signal from a fresh +V supply whenever the input is 1.',
      symbolBadges: ['BUF'],
    },
    challenges: [
      {
        id: 'ch_5_repeater',
        title: 'Relay Telegraph Repeater',
        subtitle: 'Use Switch A to energize Relay COIL and light Lamp via NO.',
        allowedPrimitives: ['VCC', 'SPST_SWITCH', 'RELAY', 'LIGHTBULB', 'GROUND'],
        allowCustomModules: false,
        starterBoard: {
          id: 'board_lvl5',
          name: 'Level 5: Telegraph Repeater',
          components: [
            { id: 'vcc_in', kind: 'VCC', x: -320, y: -40, rotation: 0, label: '+V (Input)', locked: true },
            ...makeSpstSwitches(['A'], -180, -40, 80),
            { id: 'vcc_out', kind: 'VCC', x: -180, y: 80, rotation: 0, label: '+V (Local)', locked: true },
            { id: 'out_Lamp', kind: 'LIGHTBULB', x: 240, y: -20, rotation: 0, label: 'Lamp', portKey: 'Lamp', locked: true },
            { id: 'gnd', kind: 'GROUND', x: 240, y: 120, rotation: 0, label: 'Earth', locked: true },
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 5,
          cases: [
            { label: 'Switch A Open → Lamp OFF', inputs: { A: 0 }, expectedOutputs: { Lamp: 0 } },
            { label: 'Switch A Closed → Lamp ON', inputs: { A: 1 }, expectedOutputs: { Lamp: 1 } },
          ],
        },
      },
    ],
  },

  {
    number: 6,
    chapterNumber: 2,
    id: 'lvl_6_relay_inverter',
    title: 'The Relay Inverter (Build NOT)',
    chapterRef: 'Ch. 11 • Logic Inversion',
    conceptIntro:
      'Look at the Relay’s top contact: NC (Normally Closed). When the COIL is unpowered (Switch A = 0), a spring holds COM against NC, keeping the Lamp ON! Closing Switch A energizes the electromagnet, pulls the contact away from NC, and turns the Lamp OFF.',
    hints: {
      concept:
        'Using the Normally Closed (NC) output flips the logic: an unpowered coil lets current pass, while a powered coil breaks the circuit.',
      structure:
        'Wire Switch A to control Relay COIL, feed +V into COM, and wire NC (instead of NO) to the grounded Lamp.',
      blueprint:
        'Wire +V1 → Switch A.in, Switch A.out → Relay.COIL; wire +V2 → Relay.COM, Relay.NC → Lamp.in, and Lamp.gnd → Earth.gnd.',
    },
    unlocksText: 'Unlocks the compact NOT Gate symbol',
    unlockReward: {
      unlockedKinds: ['NOT'],
      headline: 'Abstraction Earned — NOT Gate Unlocked!',
      transformationLabel: '[Relay NC + Lamp] ➔ [NOT Gate]',
      takeaway:
        'You just built logic inversion from scratch—from now on, you can use the compact NOT triangle symbol!',
      symbolBadges: ['NOT'],
    },
    challenges: [
      {
        id: 'ch_6_inverter',
        title: 'Relay Inverter (NOT)',
        subtitle: 'Lamp is ON when Switch A is open, and OFF when Switch A is closed.',
        allowedPrimitives: ['VCC', 'SPST_SWITCH', 'RELAY', 'LIGHTBULB', 'GROUND', 'BUFFER'],
        allowCustomModules: false,
        starterBoard: {
          id: 'board_lvl6',
          name: 'Level 6: Relay Inverter',
          components: [
            { id: 'vcc_in', kind: 'VCC', x: -320, y: -40, rotation: 0, label: '+V (Input)', locked: true },
            ...makeSpstSwitches(['A'], -180, -40, 80),
            { id: 'vcc_out', kind: 'VCC', x: -180, y: 80, rotation: 0, label: '+V (Local)', locked: true },
            { id: 'out_Lamp', kind: 'LIGHTBULB', x: 240, y: -20, rotation: 0, label: 'Lamp', portKey: 'Lamp', locked: true },
            { id: 'gnd', kind: 'GROUND', x: 240, y: 120, rotation: 0, label: 'Earth', locked: true },
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 5,
          cases: [
            { label: 'A = 0 → Lamp ON', inputs: { A: 0 }, expectedOutputs: { Lamp: 1 } },
            { label: 'A = 1 → Lamp OFF', inputs: { A: 1 }, expectedOutputs: { Lamp: 0 } },
          ],
        },
      },
    ],
  },

  {
    number: 7,
    chapterNumber: 2,
    id: 'lvl_7_relay_and_or',
    title: 'Relay AND & OR Circuits',
    chapterRef: 'Ch. 11 • Relays Replace Manual Switches',
    conceptIntro:
      'Just as two manual switches in series make AND and in parallel make OR, two Relays wired in series or parallel create electrically controlled AND and OR circuits! Build both to unlock the AND and OR gate symbols.',
    hints: {
      concept:
        'For Relay AND, current must pass through Relay 1’s NO contact and then Relay 2’s NO contact. For Relay OR, either NO contact provides a parallel path to the Lamp.',
      structure:
        'AND: +V → R1.COM, R1.NO → R2.COM, R2.NO → Lamp. OR: +V → both R1.COM & R2.COM, and both R1.NO & R2.NO → Lamp.',
      blueprint:
        'Always power R1.COIL from Switch A and R2.COIL from Switch B (via +V). Don’t forget Lamp.gnd → Earth.gnd!',
    },
    unlocksText: 'Unlocks AND and OR Gate symbols',
    unlockReward: {
      unlockedKinds: ['AND', 'OR'],
      headline: 'Abstraction Earned — AND & OR Gates Unlocked!',
      transformationLabel: '[Series / Parallel Relays] ➔ [AND & OR Gates]',
      takeaway:
        'Two relays in series form an AND gate; two relays in parallel form an OR gate.',
      symbolBadges: ['AND', 'OR'],
    },
    challenges: [
      {
        id: 'ch_7_relay_and',
        title: 'Part 1: Relay AND Circuit',
        subtitle: 'Wire two Relays in series so Lamp glows ONLY when A = 1 AND B = 1.',
        allowedPrimitives: ['VCC', 'SPST_SWITCH', 'RELAY', 'LIGHTBULB', 'GROUND', 'NOT', 'BUFFER'],
        allowCustomModules: false,
        starterBoard: {
          id: 'board_lvl7_and',
          name: 'Level 7a: Relay AND',
          components: [
            { id: 'vcc_in', kind: 'VCC', x: -340, y: 0, rotation: 0, label: '+V (Ctrl)', locked: true },
            ...makeSpstSwitches(['A', 'B'], -200, -60, 120),
            { id: 'vcc_out', kind: 'VCC', x: -100, y: 120, rotation: 0, label: '+V (Bus)', locked: true },
            { id: 'out_Lamp', kind: 'LIGHTBULB', x: 280, y: 0, rotation: 0, label: 'Lamp', portKey: 'Lamp', locked: true },
            { id: 'gnd', kind: 'GROUND', x: 280, y: 120, rotation: 0, label: 'Earth', locked: true },
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 7,
          cases: [
            { inputs: { A: 0, B: 0 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 0, B: 1 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 1, B: 0 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 1, B: 1 }, expectedOutputs: { Lamp: 1 } },
          ],
        },
      },
      {
        id: 'ch_7_relay_or',
        title: 'Part 2: Relay OR Circuit',
        subtitle: 'Wire two Relays in parallel so Lamp glows when A = 1 OR B = 1.',
        allowedPrimitives: ['VCC', 'SPST_SWITCH', 'RELAY', 'LIGHTBULB', 'GROUND', 'NOT', 'BUFFER'],
        allowCustomModules: false,
        starterBoard: {
          id: 'board_lvl7_or',
          name: 'Level 7b: Relay OR',
          components: [
            { id: 'vcc_in', kind: 'VCC', x: -340, y: 0, rotation: 0, label: '+V (Ctrl)', locked: true },
            ...makeSpstSwitches(['A', 'B'], -200, -60, 120),
            { id: 'vcc_out', kind: 'VCC', x: -100, y: 120, rotation: 0, label: '+V (Bus)', locked: true },
            { id: 'out_Lamp', kind: 'LIGHTBULB', x: 280, y: 0, rotation: 0, label: 'Lamp', portKey: 'Lamp', locked: true },
            { id: 'gnd', kind: 'GROUND', x: 280, y: 120, rotation: 0, label: 'Earth', locked: true },
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 7,
          cases: [
            { inputs: { A: 0, B: 0 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 0, B: 1 }, expectedOutputs: { Lamp: 1 } },
            { inputs: { A: 1, B: 0 }, expectedOutputs: { Lamp: 1 } },
            { inputs: { A: 1, B: 1 }, expectedOutputs: { Lamp: 1 } },
          ],
        },
      },
    ],
  },

  {
    number: 8,
    chapterNumber: 2,
    id: 'lvl_8_relay_nor_nand',
    title: 'Relay NOR & NAND',
    chapterRef: 'Ch. 11 • Inverted Relay Pairs',
    conceptIntro:
      'Surprisingly, NOR and NAND are just as simple to wire physically with relays as AND and OR—simply swap the NO contacts for Normally Closed (NC) contacts! Series NC contacts form NOR; parallel NC contacts form NAND.',
    hints: {
      concept:
        'NOR is ON only when NEITHER coil is energized (two NC contacts in series). NAND is OFF only when BOTH coils are energized (two NC contacts in parallel).',
      structure:
        'Part 1 (NOR): Wire +V → R1.COM, R1.NC → R2.COM, R2.NC → Lamp. Part 2 (NAND): Wire +V → R1.COM & R2.COM, and R1.NC & R2.NC → Lamp.',
      blueprint:
        'Connect +V(Ctrl) through Switch A → R1.COIL and Switch B → R2.COIL, and ground Lamp.gnd → Earth.gnd.',
    },
    unlocksText: 'Unlocks NOR, NAND & Custom Module Packaging',
    unlockReward: {
      unlockedKinds: ['NOR', 'NAND'],
      unlocksCustomModules: true,
      headline: 'Chapter 2 Complete — NOR, NAND & IC Packaging Unlocked!',
      transformationLabel: '[NC Relay Pairs] ➔ [NOR, NAND & Custom Chips]',
      takeaway:
        'With NOT, AND, OR, NOR, and NAND earned from physical relays, you can now package complex circuits into clean IC modules!',
      symbolBadges: ['NOR', 'NAND', 'IC'],
    },
    challenges: [
      {
        id: 'ch_8_relay_nor',
        title: 'Part 1: Relay NOR Circuit',
        subtitle: 'Wire two Relays using NC contacts in series (ON only when A=0 and B=0).',
        allowedPrimitives: ['VCC', 'SPST_SWITCH', 'RELAY', 'LIGHTBULB', 'GROUND', 'NOT', 'BUFFER', 'AND', 'OR'],
        allowCustomModules: false,
        starterBoard: {
          id: 'board_lvl8_nor',
          name: 'Level 8a: Relay NOR',
          components: [
            { id: 'vcc_in', kind: 'VCC', x: -340, y: 0, rotation: 0, label: '+V (Ctrl)', locked: true },
            ...makeSpstSwitches(['A', 'B'], -200, -60, 120),
            { id: 'vcc_out', kind: 'VCC', x: -100, y: 120, rotation: 0, label: '+V (Bus)', locked: true },
            { id: 'out_Lamp', kind: 'LIGHTBULB', x: 280, y: 0, rotation: 0, label: 'Lamp', portKey: 'Lamp', locked: true },
            { id: 'gnd', kind: 'GROUND', x: 280, y: 120, rotation: 0, label: 'Earth', locked: true },
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 7,
          cases: [
            { inputs: { A: 0, B: 0 }, expectedOutputs: { Lamp: 1 } },
            { inputs: { A: 0, B: 1 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 1, B: 0 }, expectedOutputs: { Lamp: 0 } },
            { inputs: { A: 1, B: 1 }, expectedOutputs: { Lamp: 0 } },
          ],
        },
      },
      {
        id: 'ch_8_relay_nand',
        title: 'Part 2: Relay NAND Circuit',
        subtitle: 'Wire two Relays using NC contacts in parallel (OFF only when A=1 and B=1).',
        allowedPrimitives: ['VCC', 'SPST_SWITCH', 'RELAY', 'LIGHTBULB', 'GROUND', 'NOT', 'BUFFER', 'AND', 'OR'],
        allowCustomModules: false,
        starterBoard: {
          id: 'board_lvl8_nand',
          name: 'Level 8b: Relay NAND',
          components: [
            { id: 'vcc_in', kind: 'VCC', x: -340, y: 0, rotation: 0, label: '+V (Ctrl)', locked: true },
            ...makeSpstSwitches(['A', 'B'], -200, -60, 120),
            { id: 'vcc_out', kind: 'VCC', x: -100, y: 120, rotation: 0, label: '+V (Bus)', locked: true },
            { id: 'out_Lamp', kind: 'LIGHTBULB', x: 280, y: 0, rotation: 0, label: 'Lamp', portKey: 'Lamp', locked: true },
            { id: 'gnd', kind: 'GROUND', x: 280, y: 120, rotation: 0, label: 'Earth', locked: true },
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 7,
          cases: [
            { inputs: { A: 0, B: 0 }, expectedOutputs: { Lamp: 1 } },
            { inputs: { A: 0, B: 1 }, expectedOutputs: { Lamp: 1 } },
            { inputs: { A: 1, B: 0 }, expectedOutputs: { Lamp: 1 } },
            { inputs: { A: 1, B: 1 }, expectedOutputs: { Lamp: 0 } },
          ],
        },
      },
    ],
  },

  // =========================================================================
  // CHAPTER 3: BINARY ARITHMETIC (GATES & MODULES)
  // =========================================================================
  {
    number: 9,
    chapterNumber: 3,
    id: 'lvl_9_xor',
    title: 'The XOR Gate',
    chapterRef: 'Ch. 12 • Exclusive OR',
    conceptIntro:
      'Welcome to Binary Logic! Notice our Toggle Switches and LED indicators hide the +V/GND wiring internally (toggle "+V / GND" in the top bar anytime to see it!). Build an Exclusive-OR (XOR) circuit that outputs 1 only when A and B differ, then save it as a reusable module.',
    hints: {
      concept:
        'XOR means "A OR B, but NOT both"—it is TRUE when (A OR B) is 1 AND (A NAND B) is 1.',
      structure:
        'Feed A and B into both an OR gate and a NAND gate, then combine their outputs through an AND gate into Y.',
      blueprint:
        'Wire A & B → OR(a,b) and NAND(a,b); wire OR.OUT → AND.a and NAND.OUT → AND.b; wire AND.OUT → Y.',
    },
    unlocksText: 'Unlocks XOR Gate & Custom IC Workflow',
    unlockReward: {
      unlockedKinds: ['XOR'],
      unlocksCustomModules: true,
      headline: 'Abstraction Earned — XOR Gate Unlocked!',
      transformationLabel: '[OR + NAND + AND] ➔ [XOR Gate]',
      takeaway:
        'XOR computes binary addition without carry: 0⊕0=0, 0⊕1=1, 1⊕0=1, 1⊕1=0.',
      symbolBadges: ['XOR'],
    },
    challenges: [
      {
        id: 'ch_9_xor',
        title: 'Exclusive-OR (XOR)',
        subtitle: 'Output Y = 1 only when A and B are different.',
        allowedPrimitives: [
          'VCC',
          'GROUND',
          'RELAY',
          'NOT',
          'BUFFER',
          'AND',
          'OR',
          'NAND',
          'NOR',
          'INPUT_SWITCH',
          'LED',
          'MODULE_INPUT',
          'MODULE_OUTPUT',
        ],
        allowCustomModules: true,
        starterBoard: {
          id: 'board_lvl9',
          name: 'Level 9: XOR Gate',
          components: [
            ...makeToggleSwitches(['A', 'B'], -240, -60, 120),
            ...makeLeds(['Y'], 240, 0, 80),
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 8,
          cases: [
            { inputs: { A: 0, B: 0 }, expectedOutputs: { Y: 0 } },
            { inputs: { A: 0, B: 1 }, expectedOutputs: { Y: 1 } },
            { inputs: { A: 1, B: 0 }, expectedOutputs: { Y: 1 } },
            { inputs: { A: 1, B: 1 }, expectedOutputs: { Y: 0 } },
          ],
        },
        suggestPackageModule: {
          suggestedName: 'XOR Gate',
          suggestedShortLabel: 'XOR',
        },
      },
    ],
  },

  {
    number: 10,
    chapterNumber: 3,
    id: 'lvl_10_half_adder',
    title: 'Half Adder',
    chapterRef: 'Ch. 12 • A Binary Adding Machine',
    conceptIntro:
      'Adding two 1-bit numbers A and B produces a 2-bit answer: Sum and Carry (1 + 1 = 10 in binary). Build the Half Adder and package it as a "Half Adder" chip so you can chain two of them in Level 11!',
    hints: {
      concept:
        'Look at the truth table: Sum behaves identically to XOR, while Carry is 1 only when both A and B are 1 (AND).',
      structure:
        'Place one XOR gate for Sum and one AND gate for Carry, sharing the inputs A and B.',
      blueprint:
        'Wire A & B → XOR(a,b) → Sum, and wire A & B → AND(a,b) → Carry. Click Package after passing!',
    },
    unlocksText: 'Package as "Half Adder" (HA) for Level 11',
    challenges: [
      {
        id: 'ch_10_half_adder',
        title: '1-Bit Half Adder',
        subtitle: 'Compute Sum = A ⊕ B and Carry = A · B.',
        allowedPrimitives: [
          'NOT',
          'BUFFER',
          'AND',
          'OR',
          'NAND',
          'NOR',
          'XOR',
          'INPUT_SWITCH',
          'LED',
          'MODULE_INPUT',
          'MODULE_OUTPUT',
        ],
        allowCustomModules: true,
        starterBoard: {
          id: 'board_lvl10',
          name: 'Level 10: Half Adder',
          components: [
            ...makeToggleSwitches(['A', 'B'], -220, -60, 120),
            ...makeLeds(['Sum', 'Carry'], 220, -60, 120),
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 8,
          cases: [
            { inputs: { A: 0, B: 0 }, expectedOutputs: { Sum: 0, Carry: 0 } },
            { inputs: { A: 0, B: 1 }, expectedOutputs: { Sum: 1, Carry: 0 } },
            { inputs: { A: 1, B: 0 }, expectedOutputs: { Sum: 1, Carry: 0 } },
            { inputs: { A: 1, B: 1 }, expectedOutputs: { Sum: 0, Carry: 1 } },
          ],
        },
        suggestPackageModule: {
          suggestedName: 'Half Adder',
          suggestedShortLabel: 'HA',
        },
      },
    ],
  },

  {
    number: 11,
    chapterNumber: 3,
    id: 'lvl_11_full_adder',
    title: 'Full Adder',
    chapterRef: 'Ch. 12 • Adding with Carry-In',
    conceptIntro:
      'Multi-bit addition requires carrying a 1 from one bit column to the next. Drag two packaged Half Adder modules from "My Modules" and combine their Carry bits with an OR gate to add A + B + Cin → (Sum, Cout).',
    hints: {
      concept:
        'Add A and B first with Half Adder 1, then add that partial Sum to Cin with Half Adder 2; either Half Adder generating a Carry produces Cout.',
      structure:
        'Connect HA1(A, B) → S1, C1. Connect HA2(S1, Cin) → Sum, C2. Connect OR(C1, C2) → Cout.',
      blueprint:
        'Wire A→HA1.A, B→HA1.B; HA1.Sum→HA2.A, Cin→HA2.B; HA2.Sum→Sum; HA1.Carry→OR.a, HA2.Carry→OR.b, OR.OUT→Cout. Package as "FA"!',
    },
    unlocksText: 'Package as "Full Adder" (FA) for the 4-Bit Adder',
    challenges: [
      {
        id: 'ch_11_full_adder',
        title: '1-Bit Full Adder',
        subtitle: 'Compute A + B + Cin = (Cout, Sum).',
        allowedPrimitives: [
          'NOT',
          'BUFFER',
          'AND',
          'OR',
          'NAND',
          'NOR',
          'XOR',
          'INPUT_SWITCH',
          'LED',
          'MODULE_INPUT',
          'MODULE_OUTPUT',
        ],
        allowCustomModules: true,
        starterBoard: {
          id: 'board_lvl11',
          name: 'Level 11: Full Adder',
          components: [
            ...makeToggleSwitches(['A', 'B', 'Cin'], -260, -80, 80),
            ...makeLeds(['Sum', 'Cout'], 260, -40, 80),
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 10,
          cases: [
            { inputs: { A: 0, B: 0, Cin: 0 }, expectedOutputs: { Sum: 0, Cout: 0 } },
            { inputs: { A: 0, B: 0, Cin: 1 }, expectedOutputs: { Sum: 1, Cout: 0 } },
            { inputs: { A: 0, B: 1, Cin: 0 }, expectedOutputs: { Sum: 1, Cout: 0 } },
            { inputs: { A: 0, B: 1, Cin: 1 }, expectedOutputs: { Sum: 0, Cout: 1 } },
            { inputs: { A: 1, B: 0, Cin: 0 }, expectedOutputs: { Sum: 1, Cout: 0 } },
            { inputs: { A: 1, B: 0, Cin: 1 }, expectedOutputs: { Sum: 0, Cout: 1 } },
            { inputs: { A: 1, B: 1, Cin: 0 }, expectedOutputs: { Sum: 0, Cout: 1 } },
            { inputs: { A: 1, B: 1, Cin: 1 }, expectedOutputs: { Sum: 1, Cout: 1 } },
          ],
        },
        suggestPackageModule: {
          suggestedName: 'Full Adder',
          suggestedShortLabel: 'FA',
        },
      },
    ],
  },

  {
    number: 12,
    chapterNumber: 3,
    id: 'lvl_12_adder_4bit',
    title: '4-Bit Ripple-Carry Adder',
    chapterRef: 'Ch. 12 • Cascading Adders',
    conceptIntro:
      'Chain four packaged Full Adder modules side-by-side so each column’s Carry Out ripples into the next column’s Carry In. You now have a hardware calculator capable of adding two 4-bit binary numbers (0–15)!',
    hints: {
      concept:
        'Each Full Adder handles one binary power (1s, 2s, 4s, 8s) and passes overflow upward via Cout → Cin.',
      structure:
        'Place 4 Full Adders (FA0..FA3). Leave FA0.Cin disconnected (0), chain FA0.Cout → FA1.Cin → FA2.Cin → FA3.Cin → Cout.',
      blueprint:
        'Wire A0,B0→FA0→S0; A1,B1→FA1→S1; A2,B2→FA2→S2; A3,B3→FA3→S3; chain carries sequentially up to Cout.',
    },
    unlocksText: 'Unlocks Chapter 4: Feedback, Clocks & Memory',
    unlockReward: {
      unlockedKinds: ['HEX_DISPLAY'],
      unlocksCustomModules: true,
      headline: 'Chapter 3 Complete — Arithmetic Engine Mastered!',
      transformationLabel: '[Full Adders × 4] ➔ [4-Bit Hardware Adder]',
      takeaway:
        'Every arithmetic unit inside a modern CPU scales this exact ripple-carry principle—next, we teach circuits to remember!',
      symbolBadges: ['ADD4', 'HEX'],
    },
    challenges: [
      {
        id: 'ch_12_adder4',
        title: '4-Bit Ripple-Carry Adder',
        subtitle: 'Add (A3..A0) + (B3..B0) to produce (Cout, S3..S0).',
        allowedPrimitives: [
          'NOT',
          'BUFFER',
          'AND',
          'OR',
          'NAND',
          'NOR',
          'XOR',
          'INPUT_SWITCH',
          'LED',
          'HEX_DISPLAY',
          'MODULE_INPUT',
          'MODULE_OUTPUT',
        ],
        allowCustomModules: true,
        starterBoard: {
          id: 'board_lvl12',
          name: 'Level 12: 4-Bit Ripple Adder',
          components: [
            ...makeToggleSwitches(['A0', 'A1', 'A2', 'A3'], -340, -180, 60),
            ...makeToggleSwitches(['B0', 'B1', 'B2', 'B3'], -340, 80, 60),
            ...makeLeds(['S0', 'S1', 'S2', 'S3', 'Cout'], 340, -120, 60),
          ],
          wires: [],
        },
        verification: {
          kind: 'truth_table',
          settleTicks: 24,
          cases: [
            {
              label: '0 + 0 = 0',
              inputs: { A3: 0, A2: 0, A1: 0, A0: 0, B3: 0, B2: 0, B1: 0, B0: 0 },
              expectedOutputs: { Cout: 0, S3: 0, S2: 0, S1: 0, S0: 0 },
            },
            {
              label: '5 + 3 = 8',
              inputs: { A3: 0, A2: 1, A1: 0, A0: 1, B3: 0, B2: 0, B1: 1, B0: 1 },
              expectedOutputs: { Cout: 0, S3: 1, S2: 0, S1: 0, S0: 0 },
            },
            {
              label: '7 + 8 = 15',
              inputs: { A3: 0, A2: 1, A1: 1, A0: 1, B3: 1, B2: 0, B1: 0, B0: 0 },
              expectedOutputs: { Cout: 0, S3: 1, S2: 1, S1: 1, S0: 1 },
            },
            {
              label: '15 + 1 = 16 (Carry)',
              inputs: { A3: 1, A2: 1, A1: 1, A0: 1, B3: 0, B2: 0, B1: 0, B0: 1 },
              expectedOutputs: { Cout: 1, S3: 0, S2: 0, S1: 0, S0: 0 },
            },
            {
              label: '10 + 9 = 19',
              inputs: { A3: 1, A2: 0, A1: 1, A0: 0, B3: 1, B2: 0, B1: 0, B0: 1 },
              expectedOutputs: { Cout: 1, S3: 0, S2: 0, S1: 1, S0: 1 },
            },
            {
              label: '15 + 15 = 30',
              inputs: { A3: 1, A2: 1, A1: 1, A0: 1, B3: 1, B2: 1, B1: 1, B0: 1 },
              expectedOutputs: { Cout: 1, S3: 1, S2: 1, S1: 1, S0: 0 },
            },
          ],
        },
        suggestPackageModule: {
          suggestedName: '4-Bit Adder',
          suggestedShortLabel: 'ADD4',
        },
      },
    ],
  },

  // =========================================================================
  // CHAPTER 4: FEEDBACK, FLIP-FLOPS & MEMORY
  // =========================================================================
  {
    number: 13,
    chapterNumber: 4,
    id: 'lvl_13_oscillator',
    title: 'The Oscillator',
    chapterRef: 'Ch. 14 • Feedback & Clocks',
    conceptIntro:
      'So far every wire flowed cleanly left to right. What happens if an inverter feeds right back into its own input? Because real relays and gates take 1 tick to switch, the signal endlessly chases its own tail—creating a heartbeat clock!',
    hints: {
      concept:
        'An odd number of inversions connected in a closed loop has no stable state, so it alternates 0 → 1 → 0 → 1 continuously.',
      structure:
        'Connect a NOT gate’s OUT back into its own IN (or wire a Relay’s NC contact back to its COIL with +V on COM).',
      blueprint:
        'Place a NOT gate: wire NOT.OUT → NOT.IN (via T-junction or two wires) and wire NOT.OUT → CLK. Try Slow-Mo mode to watch it tick!',
    },
    unlocksText: 'Unlocks Clock Pulse Generator in Sandbox',
    unlockReward: {
      unlockedKinds: ['CLOCK'],
      unlocksCustomModules: true,
      headline: 'Feedback Oscillator Built — Clock Signal Mastered!',
      transformationLabel: '[Inverter Feedback Loop] ➔ [System Clock]',
      takeaway:
        'Every computer runs on a steady electrical pulse born from propagation delay inside a feedback loop.',
      symbolBadges: ['CLK'],
    },
    challenges: [
      {
        id: 'ch_13_oscillator',
        title: 'Self-Blinking Oscillator',
        subtitle: 'Create a self-sustaining 0 ↔ 1 oscillation on CLK.',
        allowedPrimitives: ['VCC', 'GROUND', 'RELAY', 'NOT', 'BUFFER', 'NOR', 'NAND', 'LED'],
        allowCustomModules: true,
        starterBoard: {
          id: 'board_lvl13',
          name: 'Level 13: The Oscillator',
          components: [
            { id: 'vcc', kind: 'VCC', x: -200, y: 60, rotation: 0, label: '+V', locked: true },
            ...makeLeds(['CLK'], 220, 0, 80),
          ],
          wires: [],
        },
        verification: {
          kind: 'sequence',
          steps: [
            {
              label: 'Continuous Oscillation (16 ticks)',
              inputs: {},
              ticks: 16,
              expectOscillation: { portKey: 'CLK', minTransitions: 4 },
            },
          ],
        },
      },
    ],
  },

  {
    number: 14,
    chapterNumber: 4,
    id: 'lvl_14_rs_flipflop',
    title: '1-Bit Memory (R-S Flip-Flop)',
    chapterRef: 'Ch. 14 • Feedback & Flip-Flops',
    conceptIntro:
      'Cross-couple two NOR gates in a mutual loop so one holds the other OFF. Pressing Set (S) turns Q ON and keeps it remembered even after S returns to 0! Pressing Reset (R) clears Q back to 0. Package this R-S Latch ("RS") for Level 15.',
    hints: {
      concept:
        'A NOR gate outputs 0 whenever either input is 1. When two NOR gates feed each other, whichever goes HIGH forces the partner LOW—locking the state.',
      structure:
        'Stack two NOR gates: wire S into the top NOR and R into the bottom NOR, then cross-wire each NOR’s output into the other NOR’s free input.',
      blueprint:
        'Wire S→TopNOR.a, R→BotNOR.b, TopNOR.OUT→BotNOR.a, BotNOR.OUT→TopNOR.b, TopNOR.OUT→Q_bar, BotNOR.OUT→Q. Package as "RS"!',
    },
    unlocksText: 'Package as "R-S Latch" (RS) for Level 15',
    challenges: [
      {
        id: 'ch_14_rs_latch',
        title: 'Cross-Coupled NOR R-S Flip-Flop',
        subtitle: 'Set (S=1) latches Q=1; Reset (R=1) latches Q=0; (0,0) retains memory.',
        allowedPrimitives: [
          'NOR',
          'NOT',
          'AND',
          'OR',
          'NAND',
          'INPUT_SWITCH',
          'LED',
          'MODULE_INPUT',
          'MODULE_OUTPUT',
        ],
        allowCustomModules: true,
        starterBoard: {
          id: 'board_lvl14',
          name: 'Level 14: R-S Flip-Flop',
          components: [
            ...makeToggleSwitches(['S', 'R'], -240, -60, 120),
            ...makeLeds(['Q_bar', 'Q'], 240, -60, 120),
          ],
          wires: [],
        },
        verification: {
          kind: 'sequence',
          steps: [
            { label: 'Reset (S=0, R=1)', inputs: { S: 0, R: 1 }, ticks: 6, expectedOutputs: { Q: 0, Q_bar: 1 } },
            { label: 'Hold 0 (S=0, R=0)', inputs: { S: 0, R: 0 }, ticks: 6, expectedOutputs: { Q: 0, Q_bar: 1 } },
            { label: 'Set (S=1, R=0)', inputs: { S: 1, R: 0 }, ticks: 6, expectedOutputs: { Q: 1, Q_bar: 0 } },
            { label: 'Hold 1 (S=0, R=0)', inputs: { S: 0, R: 0 }, ticks: 6, expectedOutputs: { Q: 1, Q_bar: 0 } },
            { label: 'Reset again (S=0, R=1)', inputs: { S: 0, R: 1 }, ticks: 6, expectedOutputs: { Q: 0, Q_bar: 1 } },
          ],
        },
        suggestPackageModule: {
          suggestedName: 'R-S Latch',
          suggestedShortLabel: 'RS',
        },
      },
    ],
  },

  {
    number: 15,
    chapterNumber: 4,
    id: 'lvl_15_d_latch',
    title: 'Level-Triggered D-Latch',
    chapterRef: 'Ch. 14 • Hold That Bit!',
    conceptIntro:
      'Replace separate Set and Reset buttons with a single Data (D) line and a Clock / Write Enable (Clk) gate. When Clk = 1, Q mirrors D; when Clk = 0, the latch locks its stored bit against any changes to D! Package as "DLAT".',
    hints: {
      concept:
        'Only allow S or R pulses to reach your R-S Latch while Clk = 1: S = D AND Clk, while R = (NOT D) AND Clk.',
      structure:
        'Use a NOT gate on D and two AND gates gated by Clk to drive your packaged R-S Latch’s S and R inputs.',
      blueprint:
        'Wire D→AND1.a, D→NOT→AND2.a; Clk→AND1.b & AND2.b; AND1.OUT→RS.S, AND2.OUT→RS.R; RS.Q→Q. Package as "DLAT"!',
    },
    unlocksText: 'Package as "D-Latch" (DLAT) for Level 16',
    challenges: [
      {
        id: 'ch_15_d_latch',
        title: 'Level-Triggered D-Latch',
        subtitle: 'Q tracks D when Clk=1, and freezes when Clk=0.',
        allowedPrimitives: [
          'NOT',
          'AND',
          'OR',
          'NOR',
          'NAND',
          'INPUT_SWITCH',
          'LED',
          'MODULE_INPUT',
          'MODULE_OUTPUT',
        ],
        allowCustomModules: true,
        starterBoard: {
          id: 'board_lvl15',
          name: 'Level 15: D-Latch',
          components: [
            ...makeToggleSwitches(['D', 'Clk'], -240, -60, 120),
            ...makeLeds(['Q'], 240, 0, 80),
          ],
          wires: [],
        },
        verification: {
          kind: 'sequence',
          steps: [
            { label: 'Write 0 (D=0, Clk=1)', inputs: { D: 0, Clk: 1 }, ticks: 8, expectedOutputs: { Q: 0 } },
            { label: 'Write 1 (D=1, Clk=1)', inputs: { D: 1, Clk: 1 }, ticks: 8, expectedOutputs: { Q: 1 } },
            { label: 'Lock 1 (D=0, Clk=0)', inputs: { D: 0, Clk: 0 }, ticks: 8, expectedOutputs: { Q: 1 } },
            { label: 'Write 0 (D=0, Clk=1)', inputs: { D: 0, Clk: 1 }, ticks: 8, expectedOutputs: { Q: 0 } },
            { label: 'Lock 0 (D=1, Clk=0)', inputs: { D: 1, Clk: 0 }, ticks: 8, expectedOutputs: { Q: 0 } },
          ],
        },
        suggestPackageModule: {
          suggestedName: 'D-Latch',
          suggestedShortLabel: 'DLAT',
        },
      },
    ],
  },

  {
    number: 16,
    chapterNumber: 4,
    id: 'lvl_16_dff_and_counter',
    title: 'Edge-Triggered D Flip-Flop & 4-Bit Counter',
    chapterRef: 'Ch. 14 • Airlock Memory & Ripple Counters',
    conceptIntro:
      'Part 1: Chain two D-Latches into a Master-Slave "airlock" so Q ONLY captures D at the exact rising edge (Clk: 0 → 1), then package it as "D-FF". Part 2: Chain four D-FFs as frequency dividers (Q̄ → D, Q̄ → next Clk) to count 0 to 15 in binary!',
    hints: {
      concept:
        'Airlock: While Clk=0, Master opens (NOT Clk) and Slave locks. On 0→1, Master locks and Slave opens. For the Counter, feeding Q̄ back to D makes each stage toggle at half frequency.',
      structure:
        'Part 1: D→Master.D, NOT(Clk)→Master.Clk, Master.Q→Slave.D, Clk→Slave.Clk. Part 2: Wire each D-FF’s Q̄ back to its own D, and ripple FF(i).Q̄ into FF(i+1).Clk.',
      blueprint:
        'After packaging Edge D-FF (D, Clk → Q, Q_bar), place 4 D-FFs: Clk→FF0.Clk; FF0.Q_bar→FF1.Clk; FF1.Q_bar→FF2.Clk; FF2.Q_bar→FF3.Clk; every FF.Q_bar→FF.D.',
    },
    unlocksText: 'Grand Finale — Computer Architecture Complete!',
    unlockReward: {
      unlockedKinds: ['BYTE_DISPLAY'],
      unlocksCustomModules: true,
      headline: 'Master of CODE — Sequential Architecture Unlocked!',
      transformationLabel: '[Airlock Flip-Flops × 4] ➔ [4-Bit Binary Counter]',
      takeaway:
        'From a single battery, switch, and lightbulb, you constructed the core logic, arithmetic, memory, and counting hardware of a real computer!',
      symbolBadges: ['D-FF', 'CNT4', 'BYTE'],
    },
    challenges: [
      {
        id: 'ch_16_edge_dff',
        title: 'Part 1: Edge-Triggered D Flip-Flop',
        subtitle: 'Capture D strictly on the rising edge (Clk: 0 → 1), then package as D-FF.',
        allowedPrimitives: [
          'NOT',
          'AND',
          'OR',
          'NOR',
          'NAND',
          'INPUT_SWITCH',
          'LED',
          'MODULE_INPUT',
          'MODULE_OUTPUT',
        ],
        allowCustomModules: true,
        starterBoard: {
          id: 'board_lvl16_dff',
          name: 'Level 16a: Edge-Triggered D Flip-Flop',
          components: [
            ...makeToggleSwitches(['D', 'Clk'], -280, -60, 120),
            ...makeLeds(['Q', 'Q_bar'], 280, -60, 120),
          ],
          wires: [],
        },
        verification: {
          kind: 'sequence',
          steps: [
            { label: 'Setup D=0 while Clk=0', inputs: { D: 0, Clk: 0 }, ticks: 12 },
            { label: 'Rising Edge → Capture 0', inputs: { D: 0, Clk: 1 }, ticks: 12, expectedOutputs: { Q: 0, Q_bar: 1 } },
            { label: 'Hold while Clk=1 (D=1 ignored)', inputs: { D: 1, Clk: 1 }, ticks: 12, expectedOutputs: { Q: 0, Q_bar: 1 } },
            { label: 'Falling Edge Clk=0 (D=1 staged)', inputs: { D: 1, Clk: 0 }, ticks: 12, expectedOutputs: { Q: 0, Q_bar: 1 } },
            { label: 'Rising Edge → Capture 1', inputs: { D: 1, Clk: 1 }, ticks: 12, expectedOutputs: { Q: 1, Q_bar: 0 } },
            { label: 'Hold while Clk=1 (D=0 ignored)', inputs: { D: 0, Clk: 1 }, ticks: 12, expectedOutputs: { Q: 1, Q_bar: 0 } },
            { label: 'Falling Edge Clk=0 (D=0 staged)', inputs: { D: 0, Clk: 0 }, ticks: 12, expectedOutputs: { Q: 1, Q_bar: 0 } },
            { label: 'Rising Edge → Capture 0', inputs: { D: 0, Clk: 1 }, ticks: 12, expectedOutputs: { Q: 0, Q_bar: 1 } },
          ],
        },
        suggestPackageModule: {
          suggestedName: 'Edge D-FF',
          suggestedShortLabel: 'D-FF',
        },
      },
      {
        id: 'ch_16_counter4',
        title: 'Part 2: 4-Bit Binary Counter (0–15)',
        subtitle: 'Chain 4 Edge D-FF modules to count cleanly from 0 to 15.',
        allowedPrimitives: [
          'NOT',
          'AND',
          'OR',
          'NOR',
          'NAND',
          'INPUT_SWITCH',
          'LED',
          'HEX_DISPLAY',
        ],
        allowCustomModules: true,
        starterBoard: {
          id: 'board_lvl16_counter',
          name: 'Level 16b: 4-Bit Counter',
          components: [
            ...makeToggleSwitches(['Clk'], -340, 0, 60),
            ...makeLeds(['Q0', 'Q1', 'Q2', 'Q3'], 340, -90, 60),
          ],
          wires: [],
        },
        verification: {
          kind: 'binary_counter',
          clkPortKey: 'Clk',
          bitPortKeys: ['Q0', 'Q1', 'Q2', 'Q3'],
          settleTicks: 48,
          pulseHoldTicks: 28,
        },
      },
    ],
  },
];
