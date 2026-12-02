// General guidance shown while waiting (self) and to responders (rescue). Not medical advice.
export const TIPS = {
  Medical: {
    self: ['Sit or lie down somewhere safe and stay still.', 'If you are bleeding, press firmly on the wound with a clean cloth.', 'Loosen tight clothing and keep yourself warm.', 'Unlock the door and keep your phone near you.'],
    rescue: ['Make sure the scene is safe, then check if they respond and breathe.', 'Not breathing normally? Call 911 and push hard and fast on the centre of the chest.', 'Stop bleeding with firm, direct pressure.', 'Keep them warm and still. Give no food or drink.'],
  },
  Fire: {
    self: ['Get out and stay out. Leave your belongings.', 'Stay low under smoke and cover your nose and mouth.', 'Touch doors with the back of your hand. Do not open a hot one.', 'If your clothes catch fire: stop, drop and roll.'],
    rescue: ['Do not enter a burning building. Wait for firefighters.', 'Move everyone upwind and away from the smoke.', 'Cool burns under cool running water for 20 minutes.', 'Count people and tell firefighters who is missing.'],
  },
  'Natural disaster': {
    self: ['Earthquake: drop, cover and hold on until the shaking stops.', 'Flood: move to higher ground. Do not walk through moving water.', 'Stay away from windows, power lines and damaged walls.', 'Save battery. Send updates only when you need to.'],
    rescue: ['Watch for aftershocks, falling debris and live wires.', 'Only move injured people if they are in more danger where they are.', 'Avoid moving water. Even shallow water can knock a person down.', 'Smell gas? Leave, and do not use flames or switches.'],
  },
  Accident: {
    self: ['Move away from traffic only if you can do it safely.', 'Turn on hazard lights and stay visible.', 'Neck or back pain? Stay still and wait.', 'Press on any bleeding with a clean cloth.'],
    rescue: ['Park safely, turn on hazards and warn other traffic.', 'Do not move the injured unless there is fire or danger.', 'If they must be moved, support the head and neck.', 'Check breathing and stop bleeding with firm pressure.'],
  },
  Violence: {
    self: ['Get to a safe place and lock the door if you can.', 'Stay quiet and silence your phone.', 'Do not confront the attacker.', 'Remember details: faces, clothes, vehicles.'],
    rescue: ['Do not put yourself at risk. Let police handle an active threat.', 'Approach only when the scene is safe.', 'Treat injuries and press on bleeding wounds.', 'Stay with them, keep calm and keep evidence untouched.'],
  },
  Rescue: {
    self: ['Stay where you are unless the place is unsafe.', 'Tap on pipes or use a light or whistle so people can find you.', 'Shout only when you hear people nearby to save energy.', 'Cover your nose and mouth if there is dust.'],
    rescue: ['Check for hazards before you approach.', 'Talk to the person and keep them calm.', 'Do not lift heavy debris alone. Wait for help and tools.', 'Note the exact spot to guide other rescuers.'],
  },
  Others: {
    self: ['Move to a safe place if you can.', 'Breathe slowly and stay calm.', 'Keep your phone on and charged.', 'Note landmarks so you can describe where you are.'],
    rescue: ['Check that the scene is safe first.', 'Ask what happened and what they need.', 'Give only the first aid you are trained for.', 'Call 911 if things get worse.'],
  },
};
export const CATEGORIES = Object.keys(TIPS);
