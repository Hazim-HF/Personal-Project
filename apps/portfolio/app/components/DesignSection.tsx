const tips = [
  { title: "Fewer alignment lines", desc: "Line elements up on as few edges as possible. Every extra edge reads as noise." },
  { title: "Meta tags + preview image", desc: "Title, description and an Open Graph image, so a shared link looks intentional." },
  { title: "24 fps or more", desc: "Motion below about 24 frames a second reads as stutter, not animation." },
  { title: "All shades the same hue", desc: "Build greys and tints from one hue so the whole palette feels related." },
  { title: "Buttons on one line", desc: "A button label never wraps. Shorten the words or widen the button." },
  { title: "Eased gradients", desc: "Ease the color stops instead of a straight linear ramp, so fades have no hard edge." },
  { title: "Slashed zeros in code", desc: "Tell 0 from O in IDs and code with a slashed zero." },
  { title: "Fade overlaps as a group", desc: "Fade overlapping layers together, or the overlap flashes darker mid-transition." },
  { title: "Highlights stick out", desc: "The selected or featured item is unmistakable at a glance, not a faint shade off." },
  { title: "Use the design system", desc: "Take colors, spacing and components from the system, not one-off values." },
  { title: "Keep the focus ring", desc: "Style the focus outline, never remove it. Keyboard users need to see where they are." },
  { title: "Nothing scrolls sideways", desc: "No horizontal page scroll on any screen size." },
  { title: "No thin small text", desc: "Light weights at small sizes break up. Go regular or heavier below about 14px." },
  { title: "Urgency in words", desc: "Say what is urgent and why. Red alone is missed by many readers." },
  { title: "Full screen in svh", desc: "Size full-height screens in svh so mobile browser bars don't cut them off." },
  { title: "Tint shadows on color", desc: "On a colored surface, tint the shadow with that hue instead of plain black." },
  { title: "Hang the quote marks", desc: "Push opening quotes into the margin so the text edge stays straight." },
];

const laws = [
  { title: "Aesthetic-Usability Effect", desc: "People see attractive designs as easier to use, and forgive them more." },
  { title: "Law of Proximity", desc: "Things placed close together are read as a group." },
  { title: "Von Restorff Effect", desc: "The one item that looks different is the one people remember." },
  { title: "Zeigarnik Effect", desc: "Unfinished tasks stay on the mind, so show progress and what is left." },
  { title: "Tesler's Law", desc: "Some complexity can't be removed, only moved. Let the system carry it, not the user." },
  { title: "Law of Prägnanz", desc: "People read complex shapes in the simplest form they can." },
  { title: "Serial Position Effect", desc: "The first and last items in a list are remembered best." },
  { title: "Progressive Disclosure", desc: "Show what is needed now and reveal advanced options on demand." },
  { title: "Law of Common Region", desc: "Items inside a shared boundary are seen as belonging together." },
  { title: "Goal-Gradient Effect", desc: "Effort speeds up as people get closer to a goal." },
  { title: "Law of Similarity", desc: "Elements that look alike are read as related." },
  { title: "Recognition over Recall", desc: "Showing the options beats making people remember them." },
  { title: "Pareto Principle", desc: "Roughly 80% of the results come from 20% of the causes. Polish the vital few." },
  { title: "Occam's Razor", desc: "Between two designs that work, pick the simpler one." },
  { title: "Parkinson's Law", desc: "A task expands to fill the time it is given. Keep flows short and focused." },
  { title: "Uniform Connectedness", desc: "Elements joined by a line, frame or color are seen as more related than loose ones." },
  { title: "Cognitive Load", desc: "Every extra thing to read or decide costs effort. Cut what isn't needed." },
  { title: "Default Effect", desc: "Most people keep the default, so choose it with care." },
  { title: "Paradox of the Active User", desc: "Nobody reads the manual first. Design so people learn by doing." },
  { title: "Peak-End Rule", desc: "An experience is judged by its best or worst moment and by how it ends." },
];

const pad = (n: number) => String(n).padStart(2, "0");

export default function DesignSection() {
  return (
    <section id="design" className="mx-auto max-w-7xl px-6 pb-16 lg:px-8 lg:pb-24">
      <div className="mb-12 max-w-2xl">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-cyan-300">UI Design</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          The details that make an interface feel finished.
        </h2>
        <p className="mt-4 text-lg leading-8 text-slate-300">
          Polish checks for shipping a screen, and the UX laws behind how people see and use one.
        </p>
      </div>

      <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 backdrop-blur-md lg:p-8">
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-violet-300">Polish tips</p>
          <p className="text-sm text-slate-400">{tips.length} checks</p>
        </div>
        <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tips.map((tip, i) => (
            <li key={tip.title} className="flex gap-4 rounded-2xl border border-white/10 bg-slate-900/70 p-4">
              <span className="font-mono text-sm font-semibold tabular-nums text-cyan-300">{pad(i + 1)}</span>
              <div>
                <p className="font-medium text-white">{tip.title}</p>
                <p className="mt-1 text-sm leading-6 text-slate-400">{tip.desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-6 rounded-[2rem] border border-white/10 bg-white/5 p-6 backdrop-blur-md lg:p-8">
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-violet-300">Design laws</p>
          <p className="text-sm text-slate-400">{laws.length} principles</p>
        </div>
        <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {laws.map((law, i) => (
            <li key={law.title} className="flex flex-col rounded-2xl border border-white/10 bg-slate-900/70 p-4">
              <span className="font-mono text-xs font-semibold tabular-nums text-violet-300">{pad(i + 1)}</span>
              <p className="mt-2 font-medium text-white">{law.title}</p>
              <p className="mt-1 text-sm leading-6 text-slate-400">{law.desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
