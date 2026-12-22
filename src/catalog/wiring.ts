// Every cable of the robot: ends and lengths from Asimov's open lists, the steps that fit them
// from the assembly guide, drawn paths of our own (tools/build-wiring.mjs).
import data from '../data/wiring.json' with { type: 'json' };

export type BusId = 'left-leg' | 'right-leg' | 'left-arm' | 'right-arm' | 'waist-neck' | 'power' | 'data' | 'sound';

export interface LeadStage {
  /** Assembly step (left-leg/01), or the title of a preparation page. */
  step: string;
  do: 'plug:a' | 'plug:b' | 'plug:ab' | 'route' | 'join' | 'with';
  /** How much of the lead shows at that point, as shares of its drawn length. */
  from: number;
  to: number;
}

/** One physical cable from the bag. */
export interface Lead {
  /** Listed length; null where the lists give none. */
  mm: number | null;
  /** File and line of the list. */
  source: string | null;
  stages: LeadStage[];
  /** x, y, z ... in millimetres: pelvis frame, standing pose. */
  path: number[];
}

export interface CableEnd {
  actuator?: number;
  board?: string;
  port?: string;
  at: number[];
  out: number[];
  wide: number[];
}

/** What connects two sockets: one lead, or two joined ones. */
export interface Cable {
  id: string;
  bus: BusId;
  name: string | null;
  joins: 'solder' | 'WAGO' | null;
  ends: CableEnd[];
  drawn: number;
  leads: Lead[];
}

export interface WiringActuator { id: number; name: string; part: number; model: string }

export const WIRING = data as unknown as {
  source: { lists: string[]; board: string; repository: string; commit: string; licence: string; guide: string };
  note: string;
  actuators: WiringActuator[];
  cables: Cable[];
};

export interface Bus { id: BusId; label: string; note: string; color: number }

/** The robot's five actuator buses, then what is not an actuator cable. */
export const BUSES: Bus[] = [
  { id: 'left-leg', label: 'Left leg', note: 'Power board port LL, then ID 1 to 6 one after the other.', color: 0xf28c28 },
  { id: 'right-leg', label: 'Right leg', note: 'Power board port RL, then ID 7 to 12 one after the other.', color: 0x1fa3a3 },
  { id: 'left-arm', label: 'Left arm', note: 'Power board port LA, then ID 13 to 17 one after the other.', color: 0x6fb544 },
  { id: 'right-arm', label: 'Right arm', note: 'Power board port RA, then ID 18 to 22 one after the other.', color: 0x9a6fe0 },
  { id: 'waist-neck', label: 'Waist and neck', note: 'One bus with three ports. NP and NY feed the two neck actuators from both ends, W feeds the waist.', color: 0xe8c02f },
  { id: 'power', label: 'Power', note: 'From the battery to the power board, and on to the head.', color: 0xe2483d },
  { id: 'data', label: 'Computers', note: 'What connects the head’s computer to its boards, its camera and the body.', color: 0x3f8ee8 },
  { id: 'sound', label: 'Speaker', note: 'From the Head Board down to the speaker in the chest.', color: 0xe86fa8 },
];

export const bus = (id: BusId) => BUSES.find((b) => b.id === id)!;
export const actuatorById = (id: number) => WIRING.actuators.find((a) => a.id === id)!;
export const cableById = (id: string) => WIRING.cables.find((c) => c.id === id);
export const isMotorBus = (id: BusId) => id !== 'power' && id !== 'data' && id !== 'sound';

/** The label printed next to an actuator port on the power board (LL, NP, W ...). */
export const portLabel = (e: CableEnd): string | null => (e.board === 'Power board' && /^[A-Z]{1,2}$/.test(e.port!) ? e.port! : null);

/** "ID 4, Left Knee" or "power board, port LL". */
export function endName(e: CableEnd): string {
  if (e.actuator !== undefined) return `ID ${e.actuator}, ${actuatorById(e.actuator).name}`;
  const port = portLabel(e);
  return port ? `power board, port ${port}` : `${e.board}, ${e.port}`;
}

/** The lead as it is called in the bag: "150 mm double-ended XT30 (2+2) cable". */
export function leadName(c: Cable, lead: Lead): string {
  if (isMotorBus(c.bus)) return `${lead.mm} mm ${c.leads.length > 1 ? 'single' : 'double'}-ended XT30 (2+2) cable`;
  if (c.id === 'speaker' && lead === c.leads[1]) return `${lead.mm} mm speaker leads`;
  return `${lead.mm ? `${lead.mm} mm ` : ''}${c.name}`;
}

/** Items of the cable pack that end up in cables of another name. */
const MADE_FROM: [RegExp, string[]][] = [
  [/JST-XH to JST-XH/, ['hat', 'speaker', 'fan']],
  [/^USB-A to JST-ZHR4/, ['camera']],
  [/^WAGO/, ['15-16', '20-21', 'speaker']],
  [/^(XT30-|AWG 17)/, ['head-power']],
  [/^AWG 26/, ['speaker']],
  [/^Heat-shrink/, ['head-power', 'speaker', '13-14', '18-19', '2-3', '8-9']],
];

/** The cables an item of the pack is, or becomes. */
export function cablesFrom(label: string): Cable[] {
  const ids = MADE_FROM.find(([re]) => re.test(label))?.[1];
  return WIRING.cables.filter((c) => (ids ? ids.includes(c.id) : c.leads.some((l) => leadName(c, l) === label)));
}

/** "3–4" between two actuators, "1–LL" from a port, otherwise the cable's name. */
export const cableShort = (c: Cable): string => (isMotorBus(c.bus) ? c.id.replace('-', '–') : c.name!);

/** Leads something happens to in an assembly step. */
export function leadsAt(step: string): { cable: Cable; lead: Lead; stage: LeadStage }[] {
  return WIRING.cables.flatMap((cable) => cable.leads.flatMap((lead) => lead.stages.filter((s) => s.step === step).map((stage) => ({ cable, lead, stage }))));
}

/** Which cables follow each other on a bus, from the power board outwards. */
const CHAINS: Record<BusId, string[][]> = {
  'left-leg': [['1-LL', '1-2', '2-3', '3-4', '4-5', '5-6']],
  'right-leg': [['7-RL', '7-8', '8-9', '9-10', '10-11', '11-12']],
  'left-arm': [['13-LA', '13-14', '14-15', '15-16', '16-17']],
  'right-arm': [['18-RA', '18-19', '19-20', '20-21', '21-22']],
  'waist-neck': [['25-NP', '24-25', '24-NY'], ['23-W']],
  power: [['battery', 'head-power'], ['fan']],
  data: [['ethernet', 'usb-c', 'hat'], ['camera']],
  sound: [['speaker']],
};

export interface Link { cable: Cable; from: CableEnd; to: CableEnd }
const node = (e: CableEnd) => e.actuator ?? e.board;

/** The bus as chains of links, each link starting where the one before it ends. */
export function chains(id: BusId): Link[][] {
  return CHAINS[id].map((ids) => {
    const cables = ids.map((c) => cableById(c)!);
    let at = cables[1]
      ? node(cables[0].ends.find((e) => !cables[1].ends.some((x) => node(x) === node(e))) ?? cables[0].ends[1])
      : node(cables[0].ends.find((e) => e.board === 'Power board') ?? cables[0].ends[0]);
    return cables.map((cable) => {
      const k = node(cable.ends[0]) === at ? 0 : 1;
      at = node(cable.ends[1 - k]);
      return { cable, from: cable.ends[k], to: cable.ends[1 - k] };
    });
  });
}

/** Harmonic actuators have both ports on their back, and it matters which one a cable takes. */
function portNote(c: Cable, e: CableEnd): string {
  if (e.actuator === undefined || !/-H\d/.test(actuatorById(e.actuator).model)) return '';
  return c.joins ? ' (the port nearest the centre, then back out through the hollow shaft)' : ' (the outer port)';
}

/** What to do with a lead at one stage, in a sentence. */
export function stageText(c: Cable, lead: Lead, s: LeadStage): string {
  const [a, b] = c.ends.map((e) => endName(e) + portNote(c, e));
  const other = c.leads.find((l) => l !== lead);
  switch (s.do) {
    case 'plug:a': return `Plug it into ${a}.${other || s.to === 1 ? '' : ` The free end goes to ${endName(c.ends[1])} later.`}`;
    case 'plug:b': return `Plug ${other ? 'it' : 'the free end'} into ${b}.`;
    case 'plug:ab': return `Plug it in at both ends: ${a}, and ${b}.`;
    case 'route': return 'Lead it through here. Its loose end is connected later.';
    case 'join': return c.joins === 'solder' ? `Solder it to the ${other!.mm} mm lead, each wire to the one of the same colour and thickness.` : `Join it to the ${other!.mm} mm lead with WAGO connectors, each wire to its match.`;
    case 'with': return 'Already plugged in when this unit goes into the robot.';
  }
}
