import { Section } from './Section';

const STEPS = [
  {
    title: 'Call the number',
    text: 'Ray, the night guard, picks up. No app, no sign-up. You get about six minutes a call.',
  },
  {
    title: 'Talk the code out of the guard',
    text: 'Flatter, impersonate, invent an emergency. Interrupt if you like; the guards notice, and one of them counts.',
  },
  {
    title: 'Type it on your keypad, then press #',
    text: 'The right code opens the door and puts the next guard on the line. Three wrong codes set off the alarm.',
  },
];

export function HowToPlay() {
  return (
    <Section id="play" tint title="How to play" lead="A phone call is all it takes. The whole game happens by voice and keypad.">
      <ol className="grid gap-6 md:grid-cols-3">
        {STEPS.map((step, i) => (
          <li key={step.title} className="rounded-2xl border border-seam bg-ground p-7">
            <span className="grid size-10 place-items-center rounded-full bg-brass-fill font-display text-lg font-bold text-on-brass" aria-hidden="true">
              {i + 1}
            </span>
            <h3 className="mt-5 font-display text-xl font-semibold">{step.title}</h3>
            <p className="mt-2 leading-relaxed text-muted">{step.text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
