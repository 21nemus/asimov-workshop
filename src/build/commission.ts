// After the last bolt: what Asimov's manual asks for before the robot walks, in our own words and
// in its order. Safety comes first, and every stage links to the page it follows.
import type { Guide } from './guide.ts';

const OPERATE = '1/operate';

export const AFTER: Guide = {
  id: 'after',
  title: 'After you build',
  stages: [
    {
      id: 'check', tab: 'Check', title: 'Look it over',
      pages: [{ title: 'Finish assembly', path: '1/build/assembly-steps/finish-assembly' }],
      lede: 'Everything is in. Before anything gets power, go round the robot once.',
      tasks: [
        { id: 'legs', text: 'Both legs are bolted to the pelvis' },
        { id: 'arms', text: 'Both arms are bolted to the torso' },
        { id: 'waist', text: 'The torso is bolted to the pelvis' },
        { id: 'head', text: 'The head and the RPU are in' },
        { id: 'covers', text: 'The front and rear torso covers are closed', light: ['ASV1_100_04C', 'ASV1_100_06C'] },
        { id: 'cables', text: 'No cable is trapped or damaged' },
        { id: 'held', text: 'Something holds the robot: a gantry, a bench or a person' },
        { id: 'off', text: 'The battery is connected, and still off', detail: 'Its button is popped out.', light: ['Battery Switch'] },
      ],
      scene: { solid: 'robot', from: [0.88, 0.42, 0.12] },
    },
    {
      id: 'safety', tab: 'Safety', title: 'Hold it, and know how to stop it',
      pages: [{ title: 'Safety and handling', path: `${OPERATE}/safety` }, { title: 'Stopping the robot', path: `${OPERATE}/safety/stopping` }],
      lede: 'Asimov 1 weighs 35 kg and cannot keep itself up until it walks. Until then it hangs from a gantry, sits on a bench, or is held at the torso by a person.',
      extra: 'stops',
      tasks: [
        { id: 'area', text: 'The floor is flat and the area is clear', detail: 'Several times the robot’s footprint, without people or obstacles.' },
        { id: 'button', text: 'I know where the battery button is, and that the charger has to be unplugged as well', light: ['Battery Switch', 'XT60F'] },
        { id: 'driver', text: 'Everyone nearby knows who drives' },
      ],
      advice: [
        { kind: 'warn', text: 'There is no separate emergency stop on the robot. Every stop on the screen is software; the battery button is the one that cuts the power.' },
        { kind: 'warn', text: 'Touch, pose and carry the robot only while it has no power. Two people carry it, by the torso: the limbs swing.' },
      ],
      scene: { solid: 'robot', light: ['Battery Switch'], tags: [['Battery Switch', 'Battery button', 'popped out = off']], from: [-0.86, 0.36, 0.36], gantry: { lift: 0.1, turn: 180 } },
    },
    {
      id: 'connect', tab: 'Connect', title: 'Switch on and sign in',
      pages: [{ title: 'Connect and sign in', path: `${OPERATE}/setup/connect` }, { title: 'Asimov Manager', path: `${OPERATE}/asimov-manager` }],
      lede: 'The robot serves its own web page, Asimov Manager. If you signed in before the build, check that it still answers and go on.',
      tasks: [
        { id: 'on', text: 'Press the battery button until it stays down, and wait two minutes', light: ['Battery Switch'] },
        { id: 'open', text: 'Open http://<name>.local and sign in', detail: 'If the robot is not on your Wi-Fi, join its own network, asimov-XXXX. The password is the code from the Pi 5’s box.', light: ['ASV1_700_09X'] },
        { id: 'wifi', text: 'Put the robot on your Wi-Fi' },
        { id: 'password', text: 'Replace the default password', detail: 'Everyone on your network can reach the page, and everyone knows the default.' },
        { id: 'green', text: 'On the Firmware page, Network and Control are both green', light: ['ASV1_100_15X', 'Motion Control Board'] },
      ],
      scene: {
        solid: ['ASV1_700_09X', 'Head_Board', 'MediaHat_Board', 'ASV1_100_15X', 'Motion Control Board', 'Power Distribution Board', 'RPU FAN', 'ASV1_100_11X', 'Battery Switch'],
        cables: ['ethernet', 'head-power', 'battery'],
        tags: [['ASV1_700_09X', 'Raspberry Pi 5', 'serves the page'], ['ASV1_100_15X', 'CM5', 'runs the firmware'], ['Battery Switch', 'Battery button']],
        from: [-0.76, 0.6, 0.25],
      },
    },
    {
      id: 'calibrate', tab: 'Calibrate', title: 'Check and calibrate all 25 joints',
      pages: [{ title: 'Calibrate actuators', path: `${OPERATE}/setup/calibrate-actuators` }],
      lede: 'Every actuator has to learn where its zero is. The firmware stays stopped, the robot hangs free, and it goes quickest with two people: one holds the joint, one clicks.',
      tasks: [
        { id: 'alive', text: 'Actuators, Liveness Check: all 25 respond, none reports an error', detail: 'An actuator that is silent here is a joint out of control later.' },
        { id: 'video', text: 'Watch the whole calibration video in the manual' },
        { id: 'zero', text: 'Bring each joint into its calibration position, hold it still, and calibrate it', detail: 'One after the other, 25 times. The new zero has to land within 0.02 rad.' },
        { id: 'lie', text: 'Lay the robot down as in the video and run Check Calibration', detail: 'A joint more than 7° off is calibrated again.' },
        { id: 'again', text: 'Run Check Actuators once more: 25 of 25' },
      ],
      advice: [
        { kind: 'warn', text: 'A joint calibrated in the wrong position is wrong in every move after that. Each joint has a position of its own, shown in the video. It is not the standing pose you see here.' },
        { kind: 'undo', text: 'Leave the Actuator ID tab alone from now on. On an assembled robot it can give the wrong actuator a new number.' },
      ],
      scene: { solid: 'actuators', from: [0.9, 0.3, 0.32], gantry: { lift: 0.14, turn: 0 } },
    },
    {
      id: 'start', tab: 'First start', title: 'Start it for the first time',
      pages: [{ title: 'First start', path: `${OPERATE}/setup/first-start` }],
      lede: 'Two steps, on purpose: first you confirm that the robot is complete, then you start the firmware that powers its actuators.',
      tasks: [
        { id: 'hang', text: 'The robot is held, the area is clear, no hands near the joints' },
        { id: 'confirm', text: 'Firmware, Confirm Assembly: check the actuators, then type CONFIRM' },
        { id: 'start', text: 'Start Firmware', detail: 'The actuators come on limp, in Damp.' },
        { id: 'healthy', text: 'Overview shows Running, 25 of 25 responding and a battery percentage' },
        { id: 'boot', text: 'Leave Start on boot off', detail: 'Otherwise the actuators get power after every power cut, whether someone is there or not.' },
      ],
      advice: [
        { kind: 'undo', text: 'Asimov Manager cannot take the confirmation back. Confirm only a robot that is complete, wired and calibrated.' },
        { kind: 'warn', text: 'Started does not mean standing. In Damp the actuators have power and still hold nothing.' },
      ],
      scene: { solid: 'robot', from: [0.86, 0.26, 0.42], gantry: { lift: 0.04, turn: 0 } },
    },
    {
      id: 'walk', tab: 'Walk', title: 'Stand up and walk',
      pages: [{ title: 'Stand up and walk', path: `${OPERATE}/drive/stand-up` }],
      lede: 'Three postures, always one step at a time: Damp is limp, Stand is stiff but does not balance, Walk balances.',
      tasks: [
        { id: 'feet', text: 'It hangs from the hook with both feet flat on the floor' },
        { id: 'speed', text: 'Turn Max speed well down for the first sessions' },
        { id: 'stand', text: 'Drive Robot: Take Control, then Stand', detail: 'Leave it on the hook. Stand does not balance.' },
        { id: 'walk', text: 'Walk', detail: 'It balances on the spot and moves only when you drive it.' },
        { id: 'slack', text: 'Let the gantry go slack little by little, until the robot carries itself' },
        { id: 'down', text: 'To finish: Pause, take the weight on the gantry again, Stand, then Damp' },
      ],
      advice: [{ kind: 'warn', text: 'Never damp a robot that stands free. It falls.' }],
      scene: { solid: 'robot', from: [0.84, 0.2, 0.5], gantry: { lift: 0, turn: 0 } },
    },
    {
      id: 'charge', tab: 'Charge', title: 'Charge it and put it away',
      pages: [{ title: 'Power on and off', path: `${OPERATE}/power` }],
      lede: 'The charge port sits behind a cap at the back of the torso. The robot stays on while the charger is plugged in, whatever the button says.',
      facts: [
        ['Full charge', '2 to 3 hours'], ['Balancing on the spot', 'up to about 4 hours'], ['Moving', 'about 1.5 to 2 hours'],
        ['Charge at', '0 to 45 °C'], ['Below 20 %', 'finish and charge'], ['Store at', '40 to 50 %'],
      ],
      tasks: [
        { id: 'down', text: 'Robot held or seated and in Damp: press Stop Robot on Overview' },
        { id: 'off', text: 'Press the battery button so that it pops out', light: ['Battery Switch'] },
        { id: 'charge', text: 'Open the cap and plug in the supplied charger', light: ['XT60F'] },
      ],
      advice: [{ kind: 'warn', text: 'Never charge it overnight or unattended.' }],
      scene: { solid: 'robot', light: ['XT60F'], tags: [['XT60F', 'Charge port'], ['Battery Switch', 'Battery button']], frame: ['ASV1_100_10C', 'ASV1_100_12C', 'XT60F', 'Battery Switch'], from: [-0.85, 0.4, 0.3], gantry: { lift: 0, turn: 180 } },
    },
  ],
};
