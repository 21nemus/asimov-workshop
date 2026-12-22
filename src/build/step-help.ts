// What an owner should know before starting a step: the traps in Asimov's manual (retrieved
// 2026-12-22), in our own words. Each step links to its page there.
import type { Advice } from './guide.ts';

const undo = (text: string): Advice => ({ kind: 'undo', text });
const warn = (text: string): Advice => ({ kind: 'warn', text });
const side = (text: string): Advice => ({ kind: 'side', text });
const tip = (text: string): Advice => ({ kind: 'tip', text });

const SOLDER = [
  undo('Slide a piece of heat-shrink onto every wire before you solder. It cannot go on afterwards.'),
  warn('Join each wire to the one of the same colour and the same thickness. Check all 4 joints with a multimeter in continuity mode before you close anything.'),
];
const check = (ids: string) => [
  warn('Move every joint by hand. No cable may be pinched or pulled tight.'),
  tip(`Compare the labels once more: ${ids} sit in the joints you see here.`),
];

/** Both legs: the same steps, mirrored parts, IDs six apart. */
function leg(left: boolean): Record<string, Advice[]> {
  const P = left ? '600' : '500', id = (n: number) => `ID ${left ? n : n + 6}`;
  return {
    '01': [
      side(left ? 'This is the left leg: its parts start with 600. Parts that start with 500 belong to the right leg.' : 'This is the right leg: its parts start with 500. Parts that start with 600 belong to the left leg.'),
      tip(`Read the label first: this has to be ${id(3)}. The cable goes into the port next to the centre hole and out through the hollow shaft.`),
    ],
    '02': [tip(`Lead the 150 mm cable through the channel in ${P}_03C before the actuator goes in.`)],
    '03': [
      warn(`The actuator has to go all the way down into ${P}_05A. It is a tight fit, so line it up and lower it slowly. If it sits proud, later parts will not fit.`),
      tip(`${P}_05A arrives with its bearing in place. If it is missing or loose, ask Asimov before you go on.`),
    ],
    '04': [tip(`The single M3x20 goes into the one hole at the very edge of ${P}_06A.`)],
    '06': [warn(`Two covers look alike. ${P}_07C has 8 holes and goes on first, ${P}_04C has 9.`)],
    '07': [
      warn('Fix the cable flat in its channel, with tape or one drop of super glue. That has to be done before the leg goes onto the pelvis.'),
      tip(`The disc inside the actuator turns by itself. Line its holes up with ${P}_01B before you start a bolt.`),
    ],
    '08': [tip(`Two M3x18 bolts, put in opposite each other, make a handle: turn the shaft with them until the holes meet ${P}_09A. Go slowly and keep your fingers clear.`)],
    '09': [
      side(`Ankle A, ${id(5)}, goes near the knee. Ankle B, ${id(6)}, goes near the foot. The manual’s photos are the same for both legs, so trust these numbers and not the labels in the photos.`),
      warn(`Turn both actuators so that their light sits behind its little window in ${P}_10C.`),
    ],
    '10': [
      side(`Turn the crank near the knee, ${P}_17B, to the ${left ? 'right' : 'left'} and the one near the foot, ${P}_18B, to the ${left ? 'left' : 'right'}. In the end they stand parallel.`),
      tip(`Threadlocker goes on the 12 crank bolts only. The 4 bolts of cover ${P}_13C stay dry, because you may need to open it again.`),
    ],
    '11': [
      warn('Look at each pillow block from the outside: its bearing has to sit back in the hole, not flush with the face.'),
      warn('Leave the holes at the toe and the heel empty. Their bolts go through the shoe in the next step.'),
    ],
    '12': [
      warn('Use M4x20 socket bolts here, never M4x25. The longer bolt reaches the end of its thread before the head clamps anything, and still feels tight.'),
      warn('The bearings of these pillow blocks sit back on the outside as well.'),
      tip('The last two flat bolts go through the shoe at the toe and the heel. Tighten those two by hand.'),
    ],
    '13': [
      warn('Screw every rod end into its bar until no thread shows, at all 4 ends. This has a big effect on how well the robot walks. Watch the video in the manual first.'),
      tip('The white nylon sides of the two locknuts face each other.'),
    ],
    '14': check(left ? 'ID 3 to 6' : 'ID 9 to 12'),
  };
}

/** Both arms: the same steps, mirrored parts, IDs five apart. */
function arm(left: boolean): Record<string, Advice[]> {
  const P = left ? '400' : '300', id = (n: number) => `ID ${left ? n : n + 5}`;
  return {
    '01': [side(left ? 'This is the left arm: its parts start with 400. The right arm’s parts start with 300 and are mirror images. They do not swap.' : 'This is the right arm: its parts start with 300. The left arm’s parts start with 400 and are mirror images. They do not swap.')],
    '02': [tip('The cable goes into the port next to the centre and out through the hollow shaft.')],
    '03': [
      tip(`${P}_13C is the half with a cable channel in its side. Its bearing is already in; if it is missing or loose, ask Asimov.`),
      warn('Turn the 3 bolts in only far enough to hold the square nuts. Too tight, and the actuator no longer fits. You tighten them in step 6.'),
    ],
    '04': [warn('Turn all 7 bolts in only far enough to hold the square nuts. Too tight, and the actuator no longer fits. The 3 short ones are tightened in step 5, the 4 long ones come out again in step 6.')],
    '05': [warn('Tighten the 3 M4x16 bolts from step 4 gently. They only keep the actuator in place.')],
    '06': [
      warn('Take the 4 long bolts out slowly, one at a time. The square nuts behind them fall out easily.'),
      warn('Tighten the 3 M4x16 bolts from step 3 gently.'),
    ],
    '07': SOLDER,
    '08': [warn(`${P}_05A has one small tab on its edge. It has to face ${P}_03A. The wrong way round, the arm locks in the wrong place.`)],
    '09': [warn(`If the actuator is tight in ${P}_15C, sand the hole a little. Never force it. Its light has to sit at the opening above the cable port.`)],
    '10': [tip(`${P}_08A, the plate with the bearing, goes on the side with the ports. ${P}_07A goes on the side with the shaft.`)],
    '11': [warn(`${P}_09A has a groove on its underside. Check which way it lies before you put a bolt in: turn the robot here and look from below.`)],
    '12': [tip(`The port of ${id(17)} has to meet the opening in ${P}_16C. ${P}_10A sits on the side with the bearing.`)],
    '13': [
      warn(`The direction of the forearm decides how far the arm can turn. The elbow actuator has to be on the same side as ${P}_03A.`),
      warn('4 WAGO connectors join the cables here: same colour, same thickness. Pull gently on each wire afterwards. If the forearm is tight, sand its opening; never force it.'),
      tip(`Put the 12 long M4x30 bolts into ${P}_04B now. They hold the arm to the torso later.`),
    ],
    '14': check(left ? 'ID 13 to 17' : 'ID 18 to 22'),
  };
}

/** Attaching a leg to the pelvis. */
const hang = (left: boolean): Advice[] => [
  ...SOLDER,
  warn(`Leave some slack in the wires, because you twist the leg next. Someone has to carry its weight the whole time. Keep your fingers out of the gap at ${left ? '600' : '500'}_01B.`),
  tip(`Lay the joints flat behind the hip actuator, close ${left ? '200_09C' : '200_07C'} without pinching them, and tape the wires down across the front of ${left ? '600' : '500'}_01B.`),
];
/** Mounting a hip roll actuator. */
const roll = (left: boolean): Advice[] => [
  warn(`Turn the actuator so that its light will show through the window in the back cover ${left ? '200_09C' : '200_07C'}.`),
  warn(`Do not fit ${left ? '200_09C' : '200_07C'} yet. In step ${left ? 8 : 7} you solder behind it.`),
  tip(`The metal stopper on ${left ? '200_04B' : '200_05B'} goes into the wider of the two gaps between the stoppers on ${left ? '200_03A' : '200_02A'}.`),
];

const PELVIS: Record<string, Advice[]> = {
  '01': [
    warn('Seen with the actuator’s ports at the bottom, the opening in 200_16A sits 45° to the right of one of them.'),
    tip('Tape the 8 square nuts into their slots, or they fall out when you turn the housing.'),
  ],
  '02': [
    side('200_03A is the left plate. Its mirror image 200_02A comes in the next step. Seen with the port at the bottom, the opening of this one sits 30° to the right.'),
    warn('Compare both metal stoppers with the photo in the manual before you tighten anything. With the wrong plate or the wrong angle, the rest will not fit.'),
    tip('Guide the cable out through the opening while the actuator goes in, then turn it slightly clockwise.'),
  ],
  '03': [
    side('200_02A is the right plate. Seen with the port at the bottom, its opening sits 30° to the left.'),
    warn('Check both metal stoppers again. The photo in the manual shows the left plate, so compare with the 3D view.'),
    tip('Guide the cable out through the opening while the actuator goes in, then turn it slightly anti-clockwise.'),
  ],
  '04': [warn('Label the free ends now: W for the waist (ID 23), LL for the left hip (ID 1), RL for the right hip (ID 7). In torso step 7 they are three identical plugs.')],
  '05': roll(false),
  '06': roll(true),
  '07': hang(false),
  '08': hang(true),
  '09': check('ID 23, 1, 7, 2 and 8'),
};

const TORSO: Record<string, Advice[]> = {
  '01': [
    warn('The finished robot hangs from these two shackles. Push the long bolts all the way in and tighten them properly.'),
    tip('The white nylon side of both locknuts faces the neck.'),
  ],
  '02': [tip('Hold the 4 locknuts in place with masking tape. Their white side faces you, not the waist.')],
  '03': [
    undo('Four cables go through the opening in 100_03A before you fit it: Ethernet, the 600 mm cable for port NP, the head’s power cable and the speaker cable. Afterwards their plugs no longer fit through.'),
    warn('Leave slack on all of them, and do not pull on the plugs.'),
  ],
  '04': [tip('Solder the two short wires to the speaker before it goes in.')],
  '05': [
    side('The right arm gets plate 100_08A, the left arm 100_05A.'),
    tip('Hold the plate from inside while you start the first bolts, and turn the shoulder to reach the next one. A long 3 mm key helps a lot.'),
  ],
  '06': [warn('Three cables come up from the pelvis. Lead them through the crescent-shaped opening, and lower the torso without pinching them.')],
  '07': [
    warn('Touch bare grounded metal before you pick up the RPU.'),
    tip('Every plug has a port with its name: W, LL and RL come from the pelvis, RA and LA from the shoulders, NY from the neck.'),
  ],
  '08': [tip('Both ports of the upper neck actuator lie parallel to 100_03A.')],
  '09': [tip('The 600 mm cable you led through the neck joins the upper neck actuator, ID 25, to port NP. That closes the loop of the two neck actuators.')],
  '10': [
    warn('The battery button has to be popped out before you connect anything. The robot stays off until you calibrate it.'),
    warn('The Ethernet plug has to lie flat below the battery. If the battery presses on it, the port breaks. Never push against resistance.'),
    tip('Tape the cables into their channel only when all of them are plugged in. Flip the cap of the charge port open, or the back cover will not close.'),
  ],
  '11': [warn('Do these checks with the robot switched off.'), ...check('ID 24 and 25')],
};

const all = (module: string, steps: Record<string, Advice[]>) => Object.entries(steps).map(([n, list]) => [`${module}/${n}`, list] as const);

/** Step id -> what to watch out for. Steps without traps are left out. */
export const STEP_HELP: ReadonlyMap<string, Advice[]> = new Map([
  ...all('left-leg', leg(true)), ...all('right-leg', leg(false)), ...all('pelvis', PELVIS),
  ...all('left-arm', arm(true)), ...all('right-arm', arm(false)), ...all('torso', TORSO),
]);
