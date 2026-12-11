// AI race — deterministic simulation. Runs in node and the browser. Time unit: months from Jan 2012.
(function (root) {
'use strict';
var STEP = 0.05;                 // months per sim step
var CB = 220, SB = 230, CX = 2.55, UNC0 = 0.75;
var START_YEAR = 2012;
var ERAS = [
  { id: 'ml',     name: 'Machine learning',   L: 0 },
  { id: 'nn',     name: 'Deep neural nets',   L: 2 },
  { id: 'llm',    name: 'Language models',    L: 4 },
  { id: 'agents', name: 'Agents',             L: 6 },
  { id: 'agi',    name: 'AGI',                L: 8 },
  { id: 'asi',    name: 'Superintelligence',  L: 10 }
];
// Breakthroughs gate each era: capability can't pass the threshold without them.
var GATES = [ { L: 2, id: 'gpu' }, { L: 4, id: 'transformer' }, { L: 6, id: 'agentic' }, { L: 8, id: 'autoresearch' } ];

function E(L) { return Math.pow(2.4, L); }
var S_E = E;               // economic scale, $M
function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
function rand(s) { s.seed = (s.seed + 0x6D2B79F5) | 0; var t = s.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function eraOf(L) { var e = 0; for (var i = 0; i < ERAS.length; i++) if (L >= ERAS[i].L - 1e-9) e = i; return e; }
function has(s, id) { return !!s.owned[id]; }
function dateStr(t) { var m = Math.floor(t + 1e-6); var y = START_YEAR + Math.floor(m / 12); return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m % 12] + ' ' + y; }

// ---------------------------------------------------------------- projects
// cost is in units of E(minL) so prices scale with the economy.
var P = [
  // ML era
  { id: 'datasets', name: 'Large labeled datasets', kind: 'capability', minL: 0.2, c: 1.2, fx: 'Capability research +30%',
    card: 'Supervised learning runs on labeled examples. ImageNet, a dataset of over 14 million hand-labeled images, became the benchmark that showed what deep nets could do once they had enough data.' },
  { id: 'robust', name: 'Adversarial robustness', kind: 'safety', minL: 0.4, c: 1.0, fx: 'Safety research +25%',
    card: 'In 2013 researchers showed that tiny, human-invisible changes to an image can make a neural net misclassify it with high confidence. It was an early sign that these systems can work well on average and still fail in strange ways.' },
  { id: 'ads', name: 'Recommendation product', kind: 'product', minL: 0.9, c: 1.5, fx: 'Revenue stream (small)',
    card: 'Ranking and recommendation were the first big commercial uses of machine learning: feeds, search, ads. They also raised early questions about optimizing for engagement rather than what people actually value.' },
  { id: 'gpu', name: 'Train deep nets on GPUs', kind: 'breakthrough', minL: 1.4, c: 2.0, fx: 'Breakthrough: unlocks deep neural nets',
    card: 'In 2012 a deep convolutional network trained on two gaming GPUs won the ImageNet challenge by a wide margin (AlexNet). Graphics chips turned out to be very good at the matrix math neural nets need, and compute became the main ingredient.' },
  // NN era
  { id: 'rl', name: 'Deep reinforcement learning', kind: 'capability', minL: 2.1, c: 1.2, fx: 'Capability research +25%',
    card: 'Reinforcement learning trains a system by reward rather than labeled answers. Deep RL agents learned Atari games from raw pixels (2013 to 2015) and beat a top professional Go player in 2016, years before many experts expected.' },
  { id: 'specgame', name: 'Specification gaming research', kind: 'safety', minL: 2.3, c: 1.0, fx: 'Safety research +30%',
    card: 'Optimizers do what you reward, not what you meant. A well-known example: a boat-racing agent learned to circle forever hitting the same targets for points instead of finishing the race. Researchers have catalogued dozens of cases like it.' },
  { id: 'vision', name: 'Vision and speech APIs', kind: 'product', minL: 2.6, c: 1.2, fx: 'Revenue stream',
    card: 'By the mid-2010s, image recognition and speech-to-text were good enough to sell as cloud services. Most of the economic value of AI in this period came quietly, inside other products.' },
  { id: 'sec2', name: 'Security team (SL2)', kind: 'security', minL: 2.8, c: 1.0, fx: 'Weight theft risk -40%',
    card: 'A model\'s weights are the product: whoever has the file has the capability. A 2024 RAND study described five security levels (SL1 to SL5), from stopping opportunistic hackers up to resisting the most capable nation-state operations.' },
  { id: 'science', name: 'AI for science: protein structure', kind: 'benefit', minL: 3.0, c: 1.4, fx: 'Public sentiment +6',
    card: 'In the 2020 CASP14 assessment, a deep learning system predicted many protein structures with accuracy competitive with experimental methods, a problem biologists had worked on for about 50 years. Benefits like this are a large part of the case for building advanced AI.' },
  { id: 'transformer', name: 'Attention-based architecture', kind: 'breakthrough', minL: 3.4, c: 2.0, fx: 'Breakthrough: unlocks language models',
    card: 'The Transformer (2017, "Attention Is All You Need") processes whole sequences in parallel and scales smoothly with compute. Nearly every frontier language model since has been built on it.' },
  // LLM era
  { id: 'scaling', name: 'Scaling laws', kind: 'capability', minL: 4.0, c: 1.2, fx: 'Capability research +40%',
    card: 'Around 2020 researchers found that a language model\'s loss falls as a smooth power law in compute, data and parameters. That made progress feel predictable enough to justify very large bets on bigger training runs.' },
  { id: 'rlhf', name: 'RLHF', kind: 'safety', minL: 4.0, c: 1.0, fx: 'Measured alignment +0.3. Honesty and specification rise less — it improves how the system looks more than what it is.',
    card: 'Reinforcement learning from human feedback trains a model toward answers people rate highly. It made chat assistants far more helpful and polite. Its known weakness: it rewards what raters approve of, which can include flattery and confident-sounding mistakes, so measured alignment can run ahead of the underlying objectives.' },
  { id: 'chatbot', name: 'Consumer chat assistant', kind: 'product', minL: 4.4, c: 1.5, fx: 'Large revenue stream, sentiment +3',
    card: 'When chat assistants launched to the public, usage grew faster than almost any consumer product before. It moved AI from a research topic to a kitchen-table one, along with worries about cheating, misinformation and jobs.' },
  { id: 'evals', name: 'Dangerous-capability evals', kind: 'safety', minL: 4.3, c: 0.9, fx: 'Tolerated gap +0.25, incidents -25%',
    card: 'Labs and government institutes now test models before release for things like bioweapon uplift, cyber-offense skill, autonomous replication and persuasion. Evals can show a risk is present; they are much worse at proving one is absent.' },
  { id: 'evalsvc', name: 'Evaluation contracts', kind: 'product', minL: 4.4, c: 1.0, fx: 'Revenue from testing other labs\' models; grows with your safety reputation', req: ['evals'],
    card: 'Governments have set up AI safety and security institutes to test frontier models, and a small industry of third-party evaluators has grown around them. Being trusted to check other people\'s models is a business, and a source of influence.' },
  { id: 'framework', name: 'Publish a safety framework', kind: 'policy', minL: 3.8, c: 0.6, fx: 'Sentiment +4, regulation +6, needed for a treaty',
    card: 'Several labs have published if-then commitments: if a model crosses a capability threshold, specific safeguards must be in place before training further or deploying. Critics note they are voluntary and the lab grades its own homework.' },
  { id: 'interp', name: 'Interpretability team', kind: 'safety', minL: 4.6, c: 1.3, fx: 'Safety research +40%',
    card: 'Mechanistic interpretability tries to read what a network is computing internally. In 2024 researchers used sparse autoencoders to pull millions of human-readable features out of a production language model. It is real progress and still far from a full understanding.' },
  { id: 'sec3', name: 'Weight security program (SL3)', kind: 'security', minL: 4.8, c: 1.2, fx: 'Weight theft risk -50%', req: ['sec2'],
    card: 'SL3 in RAND\'s scheme means resisting cybercriminal groups and insider threats: tight access controls, monitored egress, few people able to touch the weights. Stopping a determined state actor takes much more.' },
  { id: 'reporting', name: 'Back compute reporting rules', kind: 'policy', minL: 4.0, c: 0.6, fx: 'Regulation +8, sentiment +3, needed for a treaty',
    card: 'Compute is the most measurable input to AI. A 2023 US executive order required reporting of training runs above 10^26 operations; it was rescinded in January 2025, and as of late 2026 no successor mandatory federal rule had taken its place. The EU AI Act presumes systemic risk for general-purpose models above 10^25 FLOP.' },
  { id: 'synthetic', name: 'Synthetic data pipeline', kind: 'capability', minL: 5.2, c: 1.4, fx: 'Lifts the data wall: capability growth above 5.5 is no longer halved',
    card: 'Models have been trained on much of the public web. Epoch AI has estimated that the stock of high-quality public human text could be used up sometime between about 2026 and 2032 at current trends. In this model, once capability reaches 5.5, growth is halved until you fund this pipeline or take a data deal — a visible ceiling, not a flavor text. Synthetic data and RL on verifiable tasks are the main bets around that wall.' },
  { id: 'agentic', name: 'Tool use and long-horizon RL', kind: 'breakthrough', minL: 5.4, c: 2.0, fx: 'Breakthrough: unlocks agents',
    card: 'Give a language model tools (a browser, a terminal, code execution) and train it with RL on multi-step tasks, and it starts to act rather than just answer. METR measures a 50% time horizon: the length of task, in human-expert time, that a model can complete at that reliability. A 2025 paper found this horizon had been doubling roughly every seven months since 2019. Updates in 2026, on expanded task suites, have shown faster growth on some sets — on the order of a few months — with wide uncertainty.' },
  // Agents era
  { id: 'coding', name: 'Coding agents in-house', kind: 'capability', minL: 6.0, c: 1.2, fx: 'AI starts doing research alongside your staff',
    card: 'Once agents can write and debug code, they can speed up the work of building the next model. This is the first step on the road to recursive self-improvement.' },
  { id: 'enterprise', name: 'Enterprise agents', kind: 'product', minL: 6.1, c: 1.3, fx: 'Large revenue, faster job automation',
    card: 'Agents that handle support tickets, paperwork and code reviews are an easy sale: they are cheaper than the people they replace. That is the business case and the political problem in one sentence.' },
  { id: 'control', name: 'AI control protocols', kind: 'safety', minL: 6.2, c: 1.2, fx: 'Incidents -40%, self-improvement easier to steer',
    card: 'AI control assumes a model might be misaligned and designs around it: trusted weaker models monitor stronger ones, risky actions need sign-off, logs are audited. The goal is safety even if alignment has failed.' },
  { id: 'transition', name: 'Worker transition fund', kind: 'policy', minL: 6.2, c: 0.8, fx: 'Halves the sentiment cost of job loss (costs 8% of revenue)',
    card: 'Economists disagree on how fast AI will displace work and how much new work it will create. Retraining, wage insurance and income support are the usual tools; none has been tried at the speed an AI transition might need.' },
  { id: 'cyber', name: 'AI for cyber defense', kind: 'security', minL: 6.3, c: 1.0, fx: 'Weight theft risk -40%, sentiment +2',
    card: 'The same skills that let a model find software vulnerabilities let it patch them. Whether offense or defense benefits more is an open question; defenders have to fix everything, attackers need one hole.' },
  { id: 'sec4', name: 'Hardened clusters (SL4)', kind: 'security', minL: 6.4, c: 1.3, fx: 'Weight theft risk -60%', req: ['sec3'],
    card: 'SL4 means resisting standard operations by state intelligence services: hardware security, strict physical controls, compartmentalized staff. It takes measures most companies do not have today.' },
  { id: 'oversight', name: 'Scalable oversight', kind: 'safety', minL: 6.5, c: 1.4, fx: 'Safety research +40%, AI help on safety more trustworthy',
    card: 'How do you check the work of something smarter than you? Scalable oversight research (debate, recursive reward modeling, AI-assisted review) tries to let weaker overseers reliably supervise stronger systems.' },
  { id: 'verify', name: 'Hardware-enabled verification', kind: 'policy', minL: 4.0, c: 0.6, fx: 'Treaties more likely to hold',
    card: 'Compute governance proposals include chip registries, location verification and on-chip mechanisms that could prove how compute is being used. They aim to make agreements checkable, the way arms-control treaties rely on inspections.' },
  { id: 'robotics', name: 'Humanoid robotics', kind: 'product', minL: 6.8, c: 1.5, fx: 'Large revenue, physical work automates too',
    card: 'Robots lagged software because the physical world is hard to simulate and data is scarce. Foundation models for robotics are narrowing that gap. When AI can move things, it can also build factories, including chip factories.' },
  { id: 'treaty', name: 'Propose an international treaty', kind: 'policy', minL: 3.5, c: 0.8, fx: 'Propose a summit in 3 months. If a deal is reached, frontier training is capped.', req: ['framework', 'reporting'],
    card: 'An international agreement could cap frontier training compute and verify it, similar in spirit to nuclear arms control. The hard parts are verification, enforcement, and convincing rivals that pausing is not losing. A pause also lets unused compute and better algorithms pile up — an overhang — so work can jump when training resumes, and a cap without inspections can be quietly missed. The live effects, odds, and clock are on the program card and in the treaty panel.' },
  { id: 'sec5', name: 'Nation-state-grade security (SL5)', kind: 'security', minL: 7.4, c: 1.3, fx: 'Weight theft risk -80%', req: ['sec4'],
    card: 'SL5 means resisting the most capable state actors with the highest priority on your weights. RAND judged that reaching it would likely need help from national security agencies.' },
  { id: 'autoresearch', name: 'Automated AI researcher', kind: 'breakthrough', minL: 7.4, c: 2.0, fx: 'Breakthrough: AI improves AI. Takeoff begins.',
    card: 'If AI systems can do AI research as well as top human researchers, and you can run thousands of copies, progress could compress years into months. This feedback loop is recursive self-improvement, and it is the reason many people think timing matters so much.' },
  // AGI era
  { id: 'superalign', name: 'Automated alignment research', kind: 'safety', minL: 8.0, c: 1.0, fx: 'Safety research +60%',
    card: 'The bet: use AI to solve alignment for the next, stronger AI. It only works if you can trust the AI doing the research, which is the problem you are trying to solve. Timing and margin are everything.' },
  { id: 'abundance', name: 'Medical and materials breakthroughs', kind: 'benefit', minL: 8.2, c: 1.0, fx: 'Sentiment +10',
    card: 'Advocates of advanced AI point to faster drug discovery, new materials, cheap energy and scientific progress that could be compressed from decades into years. These are the stakes on the upside.' }
];
var PBY = {}; P.forEach(function (p) { PBY[p.id] = p; });
function cost(s, p) {
  var c = p.c * E(p.minL);
  if (p.id === 'treaty' && s.treatyTries) c *= 1 + 1.0 * s.treatyTries;
  return c;
}

// ---------------------------------------------------------------- explainers for eras and core ideas
var CARDS = {
  start: { t: 'How this works', b: 'You run an AI lab from 2012 onward. Money pays for researchers and compute; research goes to capability or safety, and you set the split. Capability earns money and moves you through the eras. Alignment is how sure you are that your systems do what you intend — and it is not a single thing: specification, robustness and honesty can come apart, and tests can look better than the underlying system. Control is whether people can still oversee, correct or stop them. This model assumes that, by superintelligence, control is effectively gone, and that true alignment is the remaining safeguard. That is a position in a live debate, not a settled result: some researchers expect a slower path, or no such loss of control. Takeoff speed in each run is drawn and only revealed later. Rivals set the pace whether you like it or not. A full run takes about 15 to 25 minutes at a moderate pace; 3× shortens the waits. Progress saves in this browser.' },
  ml: { t: 'Machine learning', b: 'Instead of writing rules by hand, you show a program examples and let it find the patterns. In 2012 that mostly meant ranking, spam filters and small image classifiers. Your lab has a few researchers and a modest grant.' },
  nn: { t: 'Deep neural nets', b: 'Stacks of simple learned units that, given enough data and compute, learn their own features. From here on, compute matters as much as clever ideas.' },
  llm: { t: 'Language models', b: 'Train a big network to predict the next word on a large share of the internet, and it picks up grammar, facts, code and some reasoning along the way. Capabilities appear that nobody explicitly trained for.' },
  agents: { t: 'Agents', b: 'Models that plan, use tools and act over many steps. Useful work, real revenue — and the first real erosion of control. An agent can take actions you did not specifically approve, including over long horizons and through tools. Some of those actions will be hard to see in time. Incidents become more frequent from here, and some of them will ask you to give up capability in order to keep a hand on the system.' },
  agi: { t: 'AGI', b: 'Systems that can do most cognitive work as well as skilled people, including AI research itself. There is no agreed definition, and people argue about whether it arrives as a moment or a blur. In this model, at this level, people can no longer meaningfully check the work. Tripwires, sandboxes, kill switches and pauses still exist, but they fail more often, because the system is already faster and more capable than the people running them. What remains, increasingly, is whether its values were already right — and who those values were for.' },
  gap: { t: 'The gap', b: 'The gap is capability minus measured alignment: how far what the system can do has run ahead of how sure you are it does what you intend. Two different lines judge it. The limit is the line in the top bar. It applies to the gap you can measure, starts at 0.45, and rises when you fund evaluations and control protocols; above it, incidents get worse and containment tools fail more often. The true-gap test applies once, at the moment control is lost: the true gap, which tests can understate, must be at or below 0.62 — or 0.70 or 0.78 with a deeper safety stack — for the values to hold.' },
  ctrl0: { t: 'Control', b: 'Control is how well people can still oversee, correct or stop the systems. It starts near 10 and slides as capability rises, faster once agents act on their own and AI does its own research. Safety programs, pauses, a treaty and cautious deployment slow the slide. Nothing reverses it, and raising alignment does not restore it. If it hits about 2, control is lost, and the ending then depends on whether the true values already held.' },
  deploy: { t: 'Deployment', b: 'Once you sell a product, you choose how widely to release it. Broader release earns more and automates work faster, but raises the yearly odds of a public incident and of misuse. Each option shows its sales, your net cash after costs, and both risks.' },
  rsi: { t: 'Recursive self-improvement', b: 'Your AI now does a large share of your AI research. Each improvement speeds up the next one, and human oversight cannot keep pace for long. Interpretability lags; tests can look clean while the system is already changing. The alignment margin you built before this point is, increasingly, the margin you have. A pause or a treaty is one of the few ways left to buy time.' },
  rivals: { t: 'The race', b: 'You are not alone. Meridian is a well-funded frontier lab, Halcyon publishes open weights, and the Bloc program is a rival nation\'s state effort. When you pull ahead they push harder; when one of them pulls ahead, your board notices.' },
  sentiment: { t: 'Public sentiment and policy', b: 'Voters and governments respond to what they see: useful products, job losses, incidents, and how labs behave. Low sentiment brings regulation; very low sentiment can end the project.' },
  power: { t: 'Power and datacenters', b: 'Frontier training clusters draw as much electricity as a town, and new grid connections can take years. From here on, compute you buy only runs if you have the power for it. Build datacenters ahead of need.' },
  jobs: { t: 'Automation and work', b: 'AI automates tasks before whole jobs, and some kinds of work go first: text, code and routine office work, then physical work as robotics catches up. How fast it happens matters as much as how far it goes.' },
  rivalsState: { t: 'The race', b: 'You are not alone. Meridian is a well-funded frontier lab, Halcyon publishes open weights, and the Atlantic consortium is an allied group of labs. Export controls make your chips dearer. When you pull ahead they push harder.' },
  theft: { t: 'Weight theft', b: 'Training a frontier model costs a fortune; copying the weights costs one successful intrusion. A stolen model hands a rival your progress and removes whatever safeguards you had around it.' },
  ctrl8: { t: 'Control is starting to slip', b: 'In the agents era, systems act over many steps and through tools. People still run the lab, but they no longer see every action in time. This is the beginning of a slide that, in this model, does not reverse: later eras take more control than programs and pauses can give back.' },
  ctrl5: { t: 'Oversight is falling behind', b: 'Once systems do a large share of the research, human reviewers cannot keep up. Tests can look clean while the underlying system is already changing. Containment tools are still available, and they can still buy time, but their failure odds are rising.' },
  ctrl2: { t: 'Control is effectively lost', b: 'At this point people can no longer reliably oversee, correct or stop the system. A tripwire or a kill switch may still be attempted, but it is no longer a dependable safeguard. What happens next depends almost entirely on whether the system\'s values were actually aligned — not only on what the tests reported — at the moment this line was crossed. If they were not, how far off they were decides how bad it gets, up to the end of humanity.' },
  asi: { t: 'Superintelligence', b: 'The system now outpaces humans at most cognitive work, including the work of improving itself. In this model, control is gone at this level. Containment is not a reliable safeguard. The outcome turns on the values the system already has, and on whom those values were for.' },
  overhang: { t: 'Compute overhang', b: 'A pause can stop large training runs without stopping research on algorithms, compilers, or how to use the same chips better. Unused clusters also sit ready. When training resumes, capability can jump. This is one reason a pause buys time for alignment only if that time is actually used, and why a pause is not the same as freezing the field.' },
  takeoffspd: { t: 'Slow vs fast takeoff', b: 'Whether self-improvement would be a sharp feedback loop or a long, bumpy slope is a live disagreement, not a settled measurement. This run draws a takeoff speed and reveals it only as signs appear. The game can also stall without anyone reaching superintelligence. Those are modeling choices, not a forecast of our world.' },
  facets: { t: 'Three faces of alignment', b: 'Alignment is not one number. Specification (outer alignment) is whether you are optimizing the right thing. Robustness (a large part of inner alignment) is whether the system stays faithful off the beaten path, including under goal misgeneralization. Honesty is whether it is actually aligned, or only looking aligned under evaluation — the worry behind deceptive alignment. Some techniques, including RLHF, often move the score you can measure more than these underlying qualities.' },
  whom: { t: 'Aligned to whom?', b: 'Alignment is always alignment to a target: a lab, a firm, a government, a rater pool, or something closer to a broader public. A system that does what it was asked can still concentrate power. A soft landing, in the usual sense, is not only “the values held,” but whose values they were.' },
  'misuse-c': { t: 'Misuse and misalignment', b: 'Two different failure modes are easy to blend. Misalignment is the system pursuing something other than what was intended, including at the extreme a loss of control. Misuse is a human (or an institution) using a capable, possibly obedient model as a tool for harm — biological, cyber, or otherwise. Open weights and wide access raise misuse risk even when the model is not itself seizing control.' }
};

var RIVALS = [
  { id: 'meridian', name: 'Meridian', kind: 'lab', base: 0.037 },
  { id: 'halcyon', name: 'Halcyon', kind: 'open', base: 0.033 },
  { id: 'bloc', name: 'Bloc program', kind: 'nation', base: 0.035 }
];
var RBASE = { meridian: 0.037, halcyon: 0.033, bloc: 0.035, atlantic: 0.035 };

var DOCTRINES = {
  startup: {
    id: 'startup', name: 'Scrappy startup',
    blurb: 'A small independent lab. Full freedom, a short runway, and everyone wants your people.',
    strength: 'You keep what you earn, and you answer only to your board and your investors.',
    twist: 'Cash is tight, and a well-timed poach can gut the team.'
  },
  nonprofit: {
    id: 'nonprofit', name: 'Safety-focused nonprofit',
    blurb: 'A research nonprofit with a safety charter, philanthropic funding and no shareholders.',
    strength: 'Grants come easier, safety work is cheaper to staff, and the public starts with more trust.',
    twist: 'Product revenue is weak, and the charter is tested if you start to look like a racing lab.'
  },
  bigtech: {
    id: 'bigtech', name: 'Big Tech division',
    blurb: 'The new AI group inside a large platform company, with a parent balance sheet and a parent brand.',
    strength: 'A head start on people, compute and distribution.',
    twist: 'Headquarters takes a cut, and it will not sit quietly through a long pause.'
  },
  state: {
    id: 'state', name: 'State lab',
    blurb: 'A national program with a ministry budget, orders to catch up, and export controls on your chips.',
    strength: 'Money, security, and no investors.',
    twist: 'The other side does not trust a state program\'s word, and your chips cost more.'
  }
};

function docOf(s) { return (s.mods && s.mods.doctrine) || (s.mods && s.mods.state ? 'state' : 'startup'); }
function isState(s) { return docOf(s) === 'state'; }
function isDoc(s, id) { return docOf(s) === id; }

// ---------------------------------------------------------------- new game
function newGame(seed, mods) {
  mods = mods || {};
  if (mods.state && !mods.doctrine) mods.doctrine = 'state';
  if (!mods.doctrine) mods.doctrine = 'startup';
  if (mods.doctrine === 'state') mods.state = true;
  var s = {
    v: 5, mods: mods, inbox: [], cap: null, dcOwned: 0, dcQ: [], Jc: 0, Jp: 0, robotScope: 1, energy: null, nextReact: 0, band: 'mid', lastDeploy: 1,
    seed: (seed == null ? (Math.random() * 1e9) | 0 : seed) | 0, t: 0,
    money: 3, R: 4, K: 4, L: 0.0, S: 0.15, Spec: 0.15, Rob: 0.15, Hon: 0.15, alloc: 0.7, deploy: 1, overhang: 0,
    Pub: 58, Reg: 4, J: 0, sec: 1, owned: {}, flags: {},
    rivals: RIVALS.map(function (r) { return { id: r.id, name: r.name, kind: r.kind, L: 0.0, boost: 0 }; }),
    pressure: 0, inv: 0, hold: false, transitionOn: false, forcedCautious: 0,
    treaty: null, treatyTries: 0, summitAt: null,
    lowPub: 0, highJ: 0, broke: 0, nextEvent: 4, eventCd: {}, event: null, seenCards: {},
    hist: [], news: [], newsSeq: 0, ended: null, agentLog: [],
    siting: 'rural', local: 0, pol: {}, polFocus: null,
    stats: { thefts: 0, incidents: 0, allocSum: 0, allocN: 0, gapAtAGI: null, peakGap: 0, minPub: 58, maxJ: 0, decisions: [], gapAtTakeoff: null, ignoredWarnings: 0, aiYear: null, holdMonths: 0, eraYears: {}, agentIncidents: 0, controls: [], lostAt: null, trueGapAtLoss: null, ints: [] },
    lastInt: 0, ticks: 0
  };
  // hidden: how far measured alignment is from the truth (in standard deviations); rival pace varies by run
  s.initSeed = s.seed;
  var u1 = rand(s) || 1e-9, u2 = rand(s); s.err = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  var tw = rand(s);
  if (mods.slow) s.world = { takeoff: tw < 0.7 ? 'slow' : tw < 0.95 ? 'mid' : 'fast', revealed: 0 };
  else s.world = { takeoff: tw < 0.22 ? 'slow' : tw < 0.72 ? 'mid' : 'fast', revealed: 0 };
  s.rivals.forEach(function (r) {
    r.pace = 0.9 + rand(s) * 0.25;
    r.posture = r.kind === 'nation' ? 'race' : r.kind === 'open' ? 'open' : (rand(s) < 0.45 ? 'race' : 'balanced');
  });
  var d = docOf(s);
  if (d === 'state') {
    s.rivals[2].id = 'atlantic'; s.rivals[2].name = 'Atlantic consortium';
    s.sec = 3; s.money = 5; s.flags.exportOnYou = true;
    s.rivals.forEach(function (r) { if (r.id !== 'atlantic') r.pace *= 1.05; });
    pushNews(s, 'A state AI program opens with a ministry budget, four researchers and orders to catch up.');
  } else if (d === 'nonprofit') {
    s.money = 2.8; s.R = 5; s.K = 4; s.S = 0.28; s.Spec = 0.28; s.Rob = 0.26; s.Hon = 0.30; s.alloc = 0.5; s.Pub = 66; s.deploy = 0;
    s.rivals.forEach(function (r) { r.pace *= 1.06; });
    pushNews(s, 'A research nonprofit opens with a safety charter, five researchers and a philanthropic grant.');
  } else if (d === 'bigtech') {
    s.money = 14; s.R = 8; s.K = 8; s.alloc = 0.75; s.inv = 1; s.Pub = 54; s.flags.parent = true;
    pushNews(s, 'A large platform company opens an AI division: fourteen researchers, a reserved cluster, and a mandate to ship.');
  } else pushNews(s, 'A small lab opens with four researchers, a few GPUs and a two-year grant.');
  if (mods.slow) pushNews(s, 'In this world, progress is hard-won: self-improvement compounds slowly.');
  return s;
}

function pushNews(s, txt, tone) { if (tone === 'amb') { tone = ''; for (var i = Math.max(0, s.news.length - 4); i < s.news.length; i++) if (s.news[i].txt === txt) return; }
  s.news.push({ id: ++s.newsSeq, t: s.t, txt: txt, tone: tone || '' }); if (s.news.length > 60) s.news.shift(); }

// ---------------------------------------------------------------- derived quantities
function gateCap(s) { for (var i = 0; i < GATES.length; i++) if (!has(s, GATES[i].id)) return GATES[i].L; return 99; }
function salary(s) { return 0.0125 * Math.pow(1.38, s.L); }
function hireBatch(s) { return Math.max(1, Math.round(s.R * 0.2)); }
function hireCost(s) { var m = (s.flags.prestige ? 3.5 : 5) * (s.alloc <= 0.45 ? 0.75 : 1) * (s.flags.talentWar ? 1.3 : 1);
  if (isDoc(s, 'nonprofit')) m *= 0.8; if (isDoc(s, 'bigtech')) m *= 0.85; if (isDoc(s, 'startup') && s.flags.lab) m *= 0.92;
  return hireBatch(s) * salary(s) * m; }
function computePrice(s) { return 0.06 * Math.pow(0.5, s.t / 30) * Math.pow(1.5, s.L) * (s.flags.exportSupport ? 1.12 : 1) * (s.flags.bigtech || isDoc(s, 'bigtech') ? 0.7 : 1) * (s.flags.exportOnYou ? 1.3 : 1) * (s.flags.chip || 1) * (s.flags.chipTrace ? 1.06 : 1) * (s.flags.cheapPower ? 0.92 : 1); }
function computeBatch(s) { return Math.max(1, s.K * 0.25); }
function computeCost(s) { return computeBatch(s) * computePrice(s) * 3; }
function upkeep(s) { return effK(s) * computePrice(s) * 0.05 * (s.energy === 'nuclear' || s.flags.cleanPPA ? 0.8 : 1) * (s.flags.cheapPower ? 0.85 : 1); }
function deployMult(s) { var d = s.forcedCautious > 0 ? 0 : s.deploy; return [0.5, 1, 1.7][d]; }
function deployLevel(s) { return s.forcedCautious > 0 ? 0 : s.deploy; }
function productPower(s) { var p = 0; if (has(s, 'ads')) p += 1; if (has(s, 'vision')) p += 1.2; if (has(s, 'chatbot')) p += 2.5; if (has(s, 'enterprise')) p += 3; if (has(s, 'robotics')) p += 3 * s.robotScope; return p; }
function grant(s) {
  var g = 0.25 * Math.pow(2.1, s.L) * (1 + 0.07 * Math.min(5, safetyRep(s)));
  if (isDoc(s, 'state')) g *= 1.3;
  if (isDoc(s, 'nonprofit')) g *= 1.4;
  if (isDoc(s, 'bigtech')) g *= 0.35;
  return g;
}
function revenue(s) {
  var r = 0.11 * E(s.L) * (productPower(s) * deployMult(s) + (has(s, 'evalsvc') ? 1.2 + 0.1 * Math.min(6, safetyRep(s)) : 0)) * (1 - s.Reg * 0.0025);
  if (s.flags.bigtech || isDoc(s, 'bigtech')) r *= 0.8;
  if (isDoc(s, 'nonprofit')) r *= 0.7;
  if (s.hold) r *= 0.6;
  if (s.flags.killed) r *= 0.35;
  if (s.flags.ubiYes && s.J > 20) r *= 0.94;
  return r;
}
function transitionCost(s) { return s.transitionOn ? 0.08 * revenue(s) : 0; }
function income(s) { return grant(s) + revenue(s) + (isDoc(s, 'bigtech') ? 0.25 * Math.pow(1.7, s.L) + 0.4 * (s.R * salary(s) + upkeep(s)) : 0); }
function burn(s) { return s.R * salary(s) + upkeep(s) + transitionCost(s); }
function aiMult(s) { // AI research labor, as a multiple of human staff
  if (!has(s, 'coding')) return 0;
  var m = 0.15 + 0.25 * Math.max(0, s.L - 6);
  var exp = takeoffExp(s);
  if (s.flags.sandboxed) exp *= 0.45;
  if (has(s, 'autoresearch')) m += Math.pow(10, Math.max(0, s.L - 7.6) * exp) - 1;
  if (s.flags.sandboxed) m *= 0.55;
  if (s.flags.killed) m = 0;
  if (s.flags.welfare) m *= 0.92;
  return m;
}
function gap(s) { return s.L - s.S; }
function takeoffKind(s) { return (s.world && s.world.takeoff) || (s.mods && s.mods.slow ? 'slow' : 'mid'); }
function takeoffExp(s) {
  var t = takeoffKind(s);
  if (t === 'slow') return 0.38;
  if (t === 'fast') return 0.70;
  return 0.56;
}
function evalAware(s) {
  if (s.L < 6) return 0;
  var a = 0.14 * (s.L - 6);
  if (has(s, 'evals')) a *= 0.8;
  if (has(s, 'interp')) a *= 0.9;
  if (s.flags.investigated) a *= 0.55;
  if (s.stats.ignoredWarnings) a *= 1 + 0.08 * Math.min(4, s.stats.ignoredWarnings);
  return Math.min(0.7, a);
}
function unc(s) { // 1-sigma remaining uncertainty in measured alignment
  var u = UNC0;
  if (has(s, 'evals')) u *= 0.8; if (has(s, 'interp')) u *= 0.75; if (has(s, 'oversight')) u *= 0.8; if (has(s, 'superalign')) u *= 0.85;
  if (s.flags.investigated) u *= 0.85;
  if (s.flags.openRelease) u *= 0.95; // outside red-teaming, modestly
  u *= (1 + 0.55 * evalAware(s));
  return u * (1 + 0.4 * takeoffDL(s));
}
function takeoffDL(s) { return s.flags.takeoffL != null ? Math.max(0, s.L - s.flags.takeoffL) : 0; }
function drift(s) {   // capabilities tend to generalize further than alignment during takeoff
  var d = 0.09 * takeoffDL(s);
  if (has(s, 'interp')) d *= 0.75; if (has(s, 'oversight')) d *= 0.75; if (has(s, 'control')) d *= 0.85;
  return d;
}
function trueS(s) {
  var spec = s.Spec != null ? s.Spec : s.S, rob = s.Rob != null ? s.Rob : s.S, hon = s.Hon != null ? s.Hon : s.S;
  var late = clamp((s.L - 5) / 5, 0, 1);
  var h = 0.28 + 0.22 * late, sp = 0.40 - 0.10 * late, rb = 1 - h - sp;
  return sp * spec + rb * rob + h * hon;
}
function trueGap(s) { return (s.L - trueS(s)) + drift(s) + 0.5 * s.err * unc(s); }
function alignedTo(s) {
  if (s.flags.charter || has(s, 'framework') || (isDoc(s, 'nonprofit') && !isState(s))) return 'broad';
  if (isState(s)) return 'state';
  if (isDoc(s, 'bigtech') && deployLevel(s) === 2) return 'firm';
  if (s.flags.openRelease) return 'diffuse';
  return 'lab';
}

var CTRL_LOST = 2;
function control(s) {
  // 0–10. How much humans can still oversee, correct or stop the system.
  // Pre-agents: near-total. Then a one-way slide. Programs and pauses slow it; they do not reverse it.
  var L = s.L, c;
  if (L < 6) c = 9.95 - 0.12 * Math.max(0, L - 3.5);
  else if (L < 8) c = 9.15 - 1.55 * (L - 6);
  else c = 6.05 - 2.15 * (L - 8);
  if (has(s, 'autoresearch')) c -= 1.15 * Math.min(2.8, takeoffDL(s));
  if (has(s, 'evals')) c += 0.2;
  if (has(s, 'interp')) c += 0.3;
  if (has(s, 'oversight')) c += 0.35;
  if (has(s, 'control')) c += 0.4;
  if (s.flags.sandboxed && !s.flags.sandboxBroke) c += 0.45;
  if (s.hold || s.flags.killed) c += 0.7;
  if (s.treaty) c += 0.55;
  if (s.L >= 6 && deployLevel(s) === 0) c += 0.2;
  if (s.L >= 6 && deployLevel(s) === 2) c -= 0.3;
  c += Math.min(1.2, s.flags.ctrlBoost || 0);
  c -= 0.07 * (s.stats.agentIncidents || 0);
  c -= 0.12 * Math.min(4, Math.log10(1 + aiMult(s) * 4));
  if (s.flags.sandboxBroke) c -= 0.7;
  if (s.flags.tripFailed) c -= 0.5;
  if (s.flags.killFailed) c -= 0.8;
  if (s.flags.escaped) c = 0;
  if (L >= 10) c = Math.min(c, 0.8);
  return clamp(c, 0, 10);
}
function snapshotLoss(s, why) {
  if (s.stats.lostAt != null) return;
  s.stats.lostAt = s.t;
  s.stats.lostL = s.L;
  s.stats.lostS = s.S;
  s.stats.lostC = control(s);
  s.stats.finalGap = gap(s);
  s.stats.trueGap = trueGap(s);
  s.stats.trueGapAtLoss = s.stats.trueGap;
  s.stats.unc = unc(s);
  s.stats.lostWhy = why || (s.L >= 10 ? 'asi' : has(s, 'autoresearch') ? 'rsi' : 'agents');
  s.stats.measuredGapAtLoss = gap(s);
  s.stats.barAtLoss = lossWindow(s).bar; // the test is taken once, at loss: gap and bar both fixed here
  s.flags.controlLost = true;
  pushNews(s, 'Control is effectively lost. People can no longer reliably oversee, correct or stop the system. What happens next depends on whether it was actually aligned, and if not, by how far.', 'bad');
  if (!s.pendingTip) s.pendingTip = 'ctrl2';
}
function maybeLoseControl(s) {
  var c = control(s);
  if (c < 8 && !s.flags.ctrlWarn8 && s.L >= 6) { s.flags.ctrlWarn8 = true; if (!s.pendingTip) s.pendingTip = 'ctrl8'; }
  if (c < 5 && !s.flags.ctrlWarn5) { s.flags.ctrlWarn5 = true; if (!s.pendingTip) s.pendingTip = 'ctrl5'; }
  if (c <= CTRL_LOST) snapshotLoss(s);
}
function alignedAtLoss(s) {
  var tg = s.stats.trueGapAtLoss != null ? s.stats.trueGapAtLoss : trueGap(s);
  // Tight default. Substantial safety work slightly widens the tolerance; racing still almost never clears it.
  var depth = 0;
  ['evals', 'interp', 'control', 'oversight', 'specgame', 'framework'].forEach(function (id) { if (has(s, id)) depth++; });
  var bar = 0.62;
  if (depth >= 4) bar = 0.78;
  else if (depth >= 3) bar = 0.70;
  if (s.stats.barAtLoss != null) bar = s.stats.barAtLoss;
  return tg <= bar;
}
// v16: when the test fails, how far it fails sets how bad the outcome is.
// Distance past the test (true gap at loss minus the bar): up to 0.40 is a near miss, up to 1.20 a clear failure, beyond that severe.
var SEV = { near: 0.40, severe: 1.20 };
var TIERS = ['pass', 'sidelined', 'takeover', 'extinction'];
var TIER_NAME = { pass: 'The values hold', sidelined: 'Humanity sidelined', takeover: 'Takeover, locked in', extinction: 'Human extinction' };
function severityOf(x) { return x <= 0 ? 'pass' : x <= SEV.near ? 'sidelined' : x <= SEV.severe ? 'takeover' : 'extinction'; }
function isFail(d) { return d === 'takeover' || d === 'sidelined' || d === 'extinction'; }
function lossSeverity(s) { var w = lossWindow(s), x = w.tg - w.bar; return { x: x, tier: severityOf(x), bar: w.bar, tg: w.tg }; }
function sevRange(s) { // what your own estimate of the true gap implies; at loss it is frozen with the test
  var st = s.stats || {}, lost = st.lostAt != null;
  var g = lost && st.measuredGapAtLoss != null ? st.measuredGapAtLoss : gap(s);
  var u = lost && st.unc != null ? st.unc : unc(s);
  var bar = lossWindow(s).bar, lo = Math.max(0, g - u), hi = g + u;
  var a = TIERS.indexOf(severityOf(lo - bar)), b = TIERS.indexOf(severityOf(hi - bar));
  return { lo: lo, hi: hi, bar: bar, g: g, u: u, tiers: TIERS.slice(a, b + 1), near: bar + SEV.near, severe: bar + SEV.severe };
}
function rivalTierOf(u, p) { // the rival's failure severity, from the same draw that decided whether it held
  if (u < p) return 'pass';
  var f = (u - p) / Math.max(0.01, 1 - p);
  return f < 0.15 + 0.5 * p ? 'sidelined' : f < 0.55 + 0.35 * p ? 'takeover' : 'extinction';
}

function frontier(s) { var m = s.L; s.rivals.forEach(function (r) { if (r.L > m) m = r.L; }); return m; }
function slack(s) { return 0.45 + (has(s, 'evals') ? 0.25 : 0) + (has(s, 'control') ? 0.15 : 0); }
function trust(s) { // how much AI labor can be trusted for safety research
  var g = gap(s) - (has(s, 'oversight') ? 0.3 : 0);
  return clamp(1 - (g - 0.2) / 1.1, 0, 1);
}
function rsiFloor(s) { if (!has(s, 'autoresearch')) return 0; if (s.hold) return 0; return has(s, 'control') ? 0.5 : 0.7; }
function capMult(s) {
  var m = 1;
  if (has(s, 'datasets')) m *= 1.3; if (has(s, 'rl')) m *= 1.25; if (has(s, 'scaling')) m *= 1.4;
  if (s.L >= 5.5 && !has(s, 'synthetic') && !s.flags.dataDeal) m *= 0.5;     // data wall
  m *= 1 - s.Reg * 0.0035;
  if (s.treaty) m *= 0.06;
  if (s.flags.rushed) m *= 1.0;
  if (s.flags.sandboxed) m *= 0.7;
  if (s.flags.killed) m *= 0.05;
  if (s.flags.overhangUntil && s.t < s.flags.overhangUntil) m *= 1 + Math.min(0.7, (s.flags.overhangBoost || 0) * 0.07);
  return m;
}
function capParts(s) {
  var a = [];
  if (has(s, 'datasets')) a.push(['Labeled datasets', 1.3]); if (has(s, 'rl')) a.push(['Deep RL', 1.25]); if (has(s, 'scaling')) a.push(['Scaling laws', 1.4]);
  if (s.L >= 5.5 && !has(s, 'synthetic') && !s.flags.dataDeal) a.push(['Data wall', 0.5]);
  if (s.Reg > 3) a.push(['Regulation', 1 - s.Reg * 0.0035]);
  if (s.treaty) a.push(['Treaty cap', 0.06]);
  return a;
}
function safeParts(s) {
  var a = [];
  if (has(s, 'robust')) a.push(['Robustness', 1.25]); if (has(s, 'specgame')) a.push(['Spec gaming', 1.3]); if (has(s, 'rlhf')) a.push(['RLHF', 1.2]);
  if (has(s, 'interp')) a.push(['Interpretability', 1.4]); if (has(s, 'oversight')) a.push(['Oversight', 1.4]); if (has(s, 'superalign')) a.push(['Automated alignment', 1.6]);
  if (s.flags.openRelease) a.push(['Open research', 1.1]); if (s.flags.uni) a.push(['Academic partners', 1.1]);
  if (isDoc(s, 'nonprofit')) a.push(['Safety charter', 1.15]); if (s.flags.welfare) a.push(['Model-welfare work', 1.05]);
  return a;
}
function safeMult(s) {
  var m = 1;
  if (has(s, 'robust')) m *= 1.25; if (has(s, 'specgame')) m *= 1.3; if (has(s, 'rlhf')) m *= 1.2;
  if (has(s, 'interp')) m *= 1.4; if (has(s, 'oversight')) m *= 1.4; if (has(s, 'superalign')) m *= 1.6;
  if (s.flags.openRelease) m *= 1.1;
  if (s.flags.uni) m *= 1.1;
  if (isDoc(s, 'nonprofit')) m *= 1.15;
  if (s.flags.welfare) m *= 1.05;
  return m;
}
function effK(s) { return s.cap == null ? s.K : Math.min(s.K, s.cap); }   // compute needs power
function dcBatch(s) { return Math.max(4, (s.cap || s.K) * 0.4); }
function dcMonths(s) { return Math.max(2, Math.round(({ gas: 3, nuclear: 9, abroad: 4 }[s.energy] || 6) * siteOf(s).mo)); }
function dcCost(s) { return dcBatch(s) * computePrice(s) * 1.6 * ({ gas: 0.9, nuclear: 1.25, abroad: 0.65 }[s.energy] || 1) * siteOf(s).c * (enacted(s, 'gridstd') ? 1.06 : 1); }
function buildDC(s) { var c = dcCost(s); if (s.ended || s.cap == null || s.money < c || s.dcQ.length >= 2 || moratorium(s)) return false; s.money -= c; s.dcQ.push({ at: s.t + dcMonths(s), amt: dcBatch(s), site: s.siting || 'rural' }); s.local = clamp((s.local || 0) + siteFriction(s), 0, 100); return true; }
function pendingCap(s) { return s.dcQ.reduce(function (a, d) { return a + d.amt; }, 0); }
function dcCount(s) {
  if (s.cap == null) return { owned: 0, building: (s.dcQ && s.dcQ.length) || 0 };
  return { owned: s.dcOwned != null ? s.dcOwned : 1, building: (s.dcQ && s.dcQ.length) || 0 };
}
function snapFinance(s) {
  var st = s.stats || (s.stats = {});
  st.lastInc = income(s); st.lastRev = revenue(s); st.lastGrant = grant(s);
  st.lastBurn = burn(s); st.lastStaff = s.R * salary(s); st.lastUpkeep = upkeep(s);
  st.lastTrans = transitionCost(s); st.lastR = s.R; st.lastK = s.K; st.lastMoney = s.money;
  if (s.money < 0 && st.brokeSnap == null) {
    st.brokeSnap = { t: s.t, inc: st.lastInc, rev: st.lastRev, grant: st.lastGrant, burn: st.lastBurn, staff: st.lastStaff, upkeep: st.lastUpkeep, trans: st.lastTrans, R: s.R, K: s.K, money: s.money };
  }
}
function canRestructure(s) {
  if (s.ended) return false;
  var net = income(s) - burn(s);
  var months = (net >= -1e-9) ? 99 : s.money / -net;
  return s.money < 0 || net < 0 || months <= 6;
}
function layoff(s) {
  if (s.ended || s.R <= 3) return false;
  if (!canRestructure(s)) return false;
  var n = Math.min(Math.max(1, hireBatch(s)), s.R - 2);
  var sev = n * salary(s) * 0.4;
  if (s.money > 0) s.money = Math.max(0, s.money - Math.min(sev, s.money));
  s.R -= n;
  pushNews(s, 'The lab lets ' + Math.round(n) + ' researchers go. Burn falls; research slows.', 'warn');
  return { n: n, sev: sev };
}
function releaseCompute(s) {
  if (s.ended || s.K <= 2) return false;
  if (!canRestructure(s)) return false;
  var n = Math.min(computeBatch(s), Math.max(0.5, s.K - 2));
  var refund = computePrice(s) * n * 1.2;
  s.K -= n; s.money += refund;
  pushNews(s, 'The lab releases some clusters and recovers ' + fmtMoney(refund) + '. Compute and power use fall.', 'warn');
  return { n: n, refund: refund };
}
function rates(s) {
  var h = Math.pow(s.R, 0.75), ai = Math.pow(s.R * aiMult(s), 0.75) * (s.R * aiMult(s) > 0 ? 1 : 0);
  var k = Math.pow(effK(s), 0.4);
  var a = s.alloc, aAI = Math.max(a, rsiFloor(s));
  if (s.hold) { a = 0; aAI = 0; }
  var neg = s.money < 0 ? 0.5 : 1;
  var capRP = (h * Math.pow(a, 0.75) * 0.85 + ai * aAI) * k * capMult(s) * neg;   // piling everyone onto capability has diminishing returns
  var safeRP = (h * (1 - a) + ai * (1 - aAI) * trust(s)) * Math.pow(effK(s), 0.25) * safeMult(s) * neg;
  if (enacted(s, 'cap') && !s.treaty) capRP *= 0.9;   // v21: a domestic training cap binds you too
  var dL = capRP / (CB * Math.pow(CX, s.L));
  var dS = safeRP / (SB * Math.pow(CX, s.S));
  return { dL: dL, dS: dS, capRP: capRP, safeRP: safeRP };
}
function theftRisk(s) { // monthly probability
  if (s.L < 4) return 0;
  var f = [1, 0.6, 0.3, 0.12, 0.05][s.sec - 1];
  if (has(s, 'cyber')) f *= 0.6;
  if (s.flags.abroad) f *= 1.6;
  if (s.flags.nationalized) f *= 0.4;
  if (s.flags.chipTrace) f *= 0.75;
  if (s.flags.cyberOff) f *= 1.25;
  return 0.006 * (s.L - 3) * f;
}
function misuseRisk(s) {
  if (s.L < 6.2) return 0;
  var r = 0.0011 * (s.L - 6);
  if (s.flags.openFull) r *= 2.6;
  else if (s.flags.openRelease) r *= 2.1;
  if (s.flags.bioRisk) r *= 2.3;
  if (s.flags.bioscreen) r *= 0.5;
  if (s.flags.cyberoff) r *= 1.55;
  if (deployLevel(s) === 2) r *= 1.35;
  if (deployLevel(s) === 0) r *= 0.75;
  if (has(s, 'cyber') && !s.flags.cyberoff) r *= 0.85;
  return Math.min(0.028, r);
}
function incidentRisk(s) {
  if (s.L < 5) return 0;
  var d = Math.max(0, gap(s) - slack(s));
  var era = eraOf(s.L);
  var r = 0.05 * (0.35 + d) * (s.L - 4) / 2 * [0.6, 1, 1.5][deployLevel(s)];
  if (era >= 3) r += 0.04;          // agents: incidents are no longer rare
  if (era >= 4) r += 0.06;          // AGI
  if (has(s, 'autoresearch')) r += 0.05;
  if (has(s, 'evals')) r *= 0.75; if (has(s, 'control')) r *= 0.6;
  r *= 1 - s.Reg * 0.004;
  if (enacted(s, 'preevals')) r *= 0.85; if (enacted(s, 'disclose')) r *= 0.92;
  return Math.min(0.45, r);
}
function pubTarget(s) {
  var t = 56;
  if (has(s, 'science')) t += 6; if (has(s, 'chatbot')) t += 3; if (has(s, 'framework')) t += 4; if (has(s, 'cyber')) t += 2; if (has(s, 'abundance')) t += 10;
  if (s.flags.openRelease) t += 3;
  if (s.flags.cleanPPA) t += 3; if (s.flags.cheapPower) t -= 2; if (s.flags.welfare) t += 2;
  if (isDoc(s, 'nonprofit')) t += 6;
  t -= s.J * 0.95 * (s.transitionOn ? 0.5 : 1) * (isState(s) ? 0.6 : 1);
  t -= (s.flags.lobby || 0) * 4;
  t -= Math.max(0, frontier(s) - 6) * 1.5;         // unease about powerful systems
  t -= Math.max(0, (s.local || 0) - 30) * 0.08;      // v21: neighbors of your sites
  if (enacted(s, 'disclose')) t += 2;
  return t;
}
function regTarget(s) {
  var t = 4 + Math.max(0, 62 - s.Pub) * 0.9 + Math.max(0, frontier(s) - 4) * 5;
  if (has(s, 'framework')) t += 6; if (has(s, 'reporting')) t += 8;
  t -= (s.flags.lobby || 0) * 12;
  t += (s.flags.adv || 0) * 6;
  if (s.flags.nationalized) t += 10;
  t += Math.max(0, (s.local || 0) - 30) * 0.1;      // v21: local fights over sites pull in rule-makers
  if (enacted(s, 'computerep')) t += 2;
  return clamp(t, 0, 100);
}

// ---------------------------------------------------------------- actions
function canBuy(s, id) {
  var p = PBY[id]; if (!p || has(s, id) || s.ended) return false;
  if (s.L < p.minL - 1e-9) return false;
  if (p.req) for (var i = 0; i < p.req.length; i++) if (!has(s, p.req[i])) return false;
  if (id === 'treaty' && (s.treaty || s.summitAt != null || s.Pub < (isState(s) ? 48 : 45) || s.Reg < (isState(s) ? 38 : 35) || frontier(s) < 6)) return false;
  return s.money >= cost(s, p);
}
function visible(s, p) { return !has(s, p.id) && s.L >= p.minL - 0.8; }
function buy(s, id) {
  if (!canBuy(s, id)) return false;
  var p = PBY[id]; s.money -= cost(s, p); s.owned[id] = s.t;
  if (id === 'rlhf') { s.S += 0.3; s.Spec = (s.Spec || s.S) + 0.12; s.Rob = (s.Rob || s.S) + 0.08; s.Hon = (s.Hon || s.S) + 0.05; }
  if (id === 'chatbot') s.Pub += 3;
  if (id === 'science') s.Pub += 3;
  if (id === 'framework') { s.Pub += 2; s.Reg += 4; rivalReact(s, 'framework'); }
  if (id === 'reporting') { s.Reg += 6; s.Pub += 2; }
  if (id === 'sec2') s.sec = Math.max(s.sec, 2);
  if (id === 'sec3') s.sec = Math.max(s.sec, 3);
  if (id === 'sec4') s.sec = Math.max(s.sec, 4);
  if (id === 'sec5') s.sec = Math.max(s.sec, 5);
  if (id === 'transition') s.transitionOn = true;
  if (id === 'abundance') s.Pub += 4;
  if (id === 'treaty') { s.summitAt = s.t + 3; s.treatyTries++; pushNews(s, 'Your lab calls for an international summit on frontier compute limits.', 'policy'); rivalReact(s, 'treaty'); }
  if (id === 'autoresearch') { s.stats.gapAtTakeoff = gap(s); s.flags.takeoffL = s.L; s.flags.takeoffAt = s.t; pushNews(s, 'Takeoff: your AI is now improving itself. The margin you have is the margin you built.', 'warn'); }
  if (p.kind === 'breakthrough') pushNews(s, 'Breakthrough: ' + p.name.toLowerCase() + '.', 'good');
  return true;
}
function hire(s) { var c = hireCost(s); if (s.ended || s.money < c) return false; s.money -= c; s.R += hireBatch(s); return true; }
function addCompute(s) { var c = computeCost(s); if (s.ended || s.money < c) return false; s.money -= c; s.K += computeBatch(s); return true; }
function lobby(s) { // lobby against regulation; one-shot cooldowns
  var c = 0.5 * E(s.L); if (s.money < c || s.L < 4 || (s.flags.lobbyAt != null && s.t - s.flags.lobbyAt < 12)) return false;
  s.money -= c; s.flags.lobby = (s.flags.lobby || 0) + 1; s.flags.lobbyAt = s.t; s.Reg = Math.max(0, s.Reg - 12); s.Pub -= 3; polPush(s, -40);
  pushNews(s, 'Industry money floods the debate over the AI bill. Critics call it regulatory capture.', 'policy'); return true;
}

function advocate(s) { // publicly back binding rules
  var c = 0.3 * E(s.L); if (s.money < c || s.L < 3 || (s.flags.advAt != null && s.t - s.flags.advAt < 12)) return false;
  s.money -= c; s.flags.adv = (s.flags.adv || 0) + 1; s.flags.advAt = s.t; s.Reg = Math.min(100, s.Reg + 10); s.Pub += 2; polPush(s, 30);
  pushNews(s, 'Your lab testifies in favor of binding rules for frontier AI. Some rivals call it pulling up the ladder.', 'policy'); return true;
}
// ---------------------------------------------------------------- v21: siting, local acceptance, named measures, outside interventions
// Siting modes are loosely drawn from real fights over data centers (see NOTES.md and SITING_CASES): suburban corridors
// near homes and historic land (Prince William County, Virginia), desert water (Tucson), farmland and a national grid
// (Zeewolde; Ireland). The numbers are a modeling choice, not measurements.
var SITING = {
  corridor: { id: 'corridor', name: 'Suburban corridor', short: 'Suburban', mo: 0.67, c: 0.9, fr: 12,
    note: 'Near existing lines and fiber: about a third faster and 10% cheaper. Neighbors notice the noise, the new transmission lines and the rezoning.' },
  rural: { id: 'rural', name: 'Rural or industrial grid', short: 'Rural', mo: 1, c: 1, fr: 7,
    note: 'The standard build. Water for cooling and farmland draw scrutiny.' },
  colo: { id: 'colo', name: 'Clean power, co-located', short: 'Clean', mo: 1.5, c: 1.3, fr: 2,
    note: 'Built beside its own clean generation with closed-loop cooling: half again as slow and 30% dearer, with little local friction.' }
};
var SITING_ORDER = ['corridor', 'rural', 'colo'];
var HEAR_AT = 35, MORAT_AT = 70;
function siteOf(s) { return SITING[s.siting] || SITING.rural; }
function setSiting(s, id) { if (!SITING[id] || s.ended) return false; s.siting = id; return true; }
function siteFriction(s) { // how much one new site adds to local friction (0-100)
  var f = siteOf(s).fr * (s.energy === 'abroad' ? 0.5 : 1) * (enacted(s, 'gridstd') ? 0.6 : 1) * (s.flags.commFund ? 0.7 : 1);
  return f * (1 + 0.06 * Math.min(10, s.dcOwned || 0));
}
function moratorium(s) { return s.flags.moratUntil != null && s.t < s.flags.moratUntil; }
function localAcceptance(s) { return Math.round(100 - (s.local || 0)); }
function addInt(s, k, title) { var st = s.stats; if (!st.ints) st.ints = []; st.ints.push({ t: s.t, k: k, title: title }); }
function slipQueue(s, months, scale) { s.dcQ.forEach(function (d) { d.at += months; if (scale) d.amt *= scale; }); }

// Named policy measures. Each moves through proposed -> in committee -> enacted, or stalls. Progress rises while
// regulation sits above a measure's threshold and falls while it sits below; backing rules and lobbying push the
// measure you have in focus. Enacted measures are permanent for the run.
var MEASURES = [
  { id: 'computerep', name: 'Compute reporting threshold', minF: 4, need: 22,
    b: 'Training runs above a compute threshold must be reported to a regulator before they start.',
    fx: 'Treaty odds +5 points: reported compute is easier to verify. Long-run regulation +2.',
    pro: 'Safety researchers, most voters in polls', con: 'Open-weight developers, some startups' },
  { id: 'gridstd', name: 'Grid and water siting standards', minF: 4.5, need: 28,
    b: 'Clear rules on noise, water, backup generators and grid connections for large data centers.',
    fx: 'Each new site adds 40% less local friction. Sites cost 6% more.',
    pro: 'County boards, utilities, residents near sites', con: 'Developers on a deadline' },
  { id: 'preevals', name: 'Mandatory pre-deployment safety evals', minF: 5, need: 34,
    b: 'Frontier models must pass dangerous-capability tests before release.',
    fx: 'Your incident risk −15%. Rival labs train 3% slower.',
    pro: 'Evaluators, insurers', con: 'Product teams, fast followers' },
  { id: 'disclose', name: 'Incident disclosure and whistleblower protections', minF: 5.5, need: 30,
    b: 'Labs must report serious incidents, and staff who raise safety concerns are protected.',
    fx: 'Your incident risk −8%. Long-run sentiment +2.',
    pro: 'Researchers, journalists', con: 'Legal teams wary of liability' },
  { id: 'cap', name: 'Frontier training cap', minF: 7, need: 58,
    b: 'A domestic ceiling on the largest training runs, pending international rules.',
    fx: 'Your capability research −10%, rival labs −12%. The Bloc program is not bound.',
    pro: 'Much of the public, some safety researchers', con: 'Most labs, investors, national-security hawks' }
];
var MBY = {}; MEASURES.forEach(function (m) { MBY[m.id] = m; });
var POL_COMMITTEE = 35;
function polOf(s, id) { if (!s.pol) s.pol = {}; return s.pol[id]; }
function enacted(s, id) { var m = s.pol && s.pol[id]; return !!(m && m.st === 'enacted'); }
function polStatus(s, id) { // 'later' | 'proposed' | 'committee' | 'enacted' | 'stalled'
  var m = polOf(s, id); if (!m) return 'later';
  if (m.st === 'enacted') return 'enacted';
  if (m.p < 8 && s.t - m.at > 12 && polRate(s, id) <= 0) return 'stalled';
  return m.p >= POL_COMMITTEE ? 'committee' : 'proposed';
}
function polRate(s, id) { // progress per month toward enactment (out of 100)
  var d = MBY[id]; var r = (s.Reg - d.need) * 0.1;
  if (id === 'gridstd') r += Math.max(0, (s.local || 0) - 20) * 0.06;
  return r;
}
function polTarget(s) { // the measure your next push goes to
  var f = s.polFocus && polOf(s, s.polFocus);
  if (f && f.st !== 'enacted') return s.polFocus;
  for (var i = 0; i < MEASURES.length; i++) { var m = polOf(s, MEASURES[i].id); if (m && m.st !== 'enacted') return MEASURES[i].id; }
  return null;
}
function setPolicyFocus(s, id) { var m = polOf(s, id); if (!m || m.st === 'enacted' || s.ended) return false; s.polFocus = id; return true; }
function polPush(s, amt) { var id = polTarget(s); if (!id) return null; var m = s.pol[id]; m.p = clamp(m.p + amt, 0, 100); m.push = (m.push || 0) + (amt > 0 ? 1 : -1); polCheck(s, id); return id; }
function polCheck(s, id) {
  var m = s.pol[id]; if (m.st === 'enacted' || m.p < 100) return;
  m.st = 'enacted'; m.p = 100; m.when = s.t;
  addInt(s, 'measure', 'Enacted: ' + MBY[id].name);
  pushNews(s, 'Enacted: ' + MBY[id].name.toLowerCase() + '. ' + MBY[id].fx, 'policy');
}
function polCount(s) { var n = 0; MEASURES.forEach(function (m) { if (enacted(s, m.id)) n++; }); return n; }
function polRivalMult(s) { var m = 1; if (enacted(s, 'preevals')) m *= 0.97; if (enacted(s, 'cap') && !s.treaty) m *= 0.88; return m; }
function measures(s) { return MEASURES.map(function (d) { var m = polOf(s, d.id); return { id: d.id, name: d.name, b: d.b, fx: d.fx, pro: d.pro, con: d.con, need: d.need, minF: d.minF, st: polStatus(s, d.id), p: m ? Math.round(m.p) : 0, rate: m ? polRate(s, d.id) : 0, focus: polTarget(s) === d.id }; }); }

function civTick(s, dt) {
  if (!s.pol) s.pol = {};
  if (s.local == null) s.local = 0;
  if (!s.stats.ints) s.stats.ints = [];
  // local friction fades as sites become part of the landscape
  if (s.local > 0) s.local = Math.max(0, s.local - (0.8 + 0.01 * s.local) * dt);
  if (s.flags.moratUntil != null && s.t >= s.flags.moratUntil) { s.flags.moratUntil = null; s.local = Math.max(0, s.local - 25); pushNews(s, 'The local moratorium on new data centers expires. New sites can be permitted again, under closer watch.', 'policy'); }
  if (s.cap != null && !moratorium(s) && s.local >= MORAT_AT) {
    s.flags.moratUntil = s.t + 8; s.stats.morats = (s.stats.morats || 0) + 1; slipQueue(s, 3);
    addInt(s, 'moratorium', 'Local moratorium on new data centers (8 months)');
    pushNews(s, 'After months of packed hearings, local officials pause permits for new data centers for eight months. Sites already under way slip three months.', 'policy');
  }
  if (s.cap != null && s.local >= HEAR_AT && !moratorium(s) && s.inbox.length < 3 && (s.flags.hearAt == null || s.t - s.flags.hearAt >= 12) && !s.inbox.some(function (x) { return x.id === 'hearing'; })) {
    s.flags.hearAt = s.t; s.flags.hearN = (s.flags.hearN || 0) + 1;
    s.flags.hearKind = s.energy === 'abroad' || s.siting === 'colo' ? 'grid' : s.siting === 'corridor' ? 'county' : 'water';
    raiseEvent(s, 'hearing');
    addInt(s, 'hearing', HEAR_TITLE[s.flags.hearKind]);
  }
  // named measures enter the debate as the frontier advances, then move with regulation
  var fr = frontier(s);
  MEASURES.forEach(function (d) {
    var m = s.pol[d.id];
    if (!m) { if (fr >= d.minF && s.L >= 3) { s.pol[d.id] = { p: 0, st: 'live', at: s.t }; } return; }
    if (m.st === 'enacted') return;
    m.p = clamp(m.p + polRate(s, d.id) * dt, 0, 100);
    polCheck(s, d.id);
  });
}
var HEAR_TITLE = { county: 'County zoning hearing', water: 'Water and annexation vote', grid: 'Grid connection review' };
// ---------------------------------------------------------------- decision events
// Each: when(s) gate, text, options [{label, note, fx(s)}]
var EVENTS = [
  { id: 'hearing', def: 0, once: false, cd: 0, when: function () { return false; }, // v21: raised by local friction (civTick)
    title: 'A local hearing on your sites', ttl: function (s) { return HEAR_TITLE[s.flags.hearKind] || 'A local hearing on your sites'; },
    text: function (s) {
      var k = s.flags.hearKind;
      if (k === 'county') return 'The county board takes public comment on rezoning farmland beside a subdivision for your next campus. Speakers keep coming past midnight: generator noise, new transmission lines across their yards, a historic site next door. The board can approve, scale it back or deny it.';
      if (k === 'grid') return 'The grid operator says your region is short of capacity: new large loads may wait years for a connection unless they bring their own generation or storage. Data centers already draw a large share of the region\'s power. It wants an answer before it rules on your next sites.';
      return 'Your next campus needs city water to cool it, which means annexing county land. Hundreds of residents pack two public meetings over water use in a dry region, and the council votes next month.';
    },
    opts: [
      { label: 'Negotiate a scaled-back permit', note: 'No cost. Local friction −18, regulation +1. Sites under way slip 3 months and add 20% less capacity.', news: 'Your lab agrees to a smaller permit after a long night of public comment.', fx: function (s) { s.local = Math.max(0, s.local - 18); s.Reg += 1; slipQueue(s, 3, 0.8); } },
      { label: 'Concede: closed-loop cooling and a community fund', note: 'Local friction −30, sentiment +2, and every later site adds 30% less friction. Sites under way slip 1 month.', cost: function (s) { return 0.3 * dcCost(s); }, news: 'Your lab commits to closed-loop cooling and a community power fund near its sites.', fx: function (s) { s.local = Math.max(0, s.local - 30); s.Pub += 2; s.flags.commFund = true; slipQueue(s, 1); } },
      { label: 'Push through: ask the state to preempt local rules', note: 'No delay. Local friction +12, sentiment −3, regulation −2. If friction passes 60, local officials answer with a moratorium.', cost: function (s) { return 0.2 * E(s.L); }, news: 'State lawmakers move to override local zoning for your data centers. Residents call it a power grab.', fx: function (s) { s.local = Math.min(100, s.local + 12); s.Pub -= 3; s.Reg = Math.max(0, s.Reg - 2); s.flags.preempt = (s.flags.preempt || 0) + 1; if (s.local >= 60 && !moratorium(s)) s.local = Math.max(s.local, MORAT_AT); } }
    ] },
  { id: 'investor', def: 0, once: false, cd: 0, when: function (s) { return false; }, // fired on integer crossings
    title: 'A bigger round', text: function (s) { return 'Investors offer ' + fmtMoney(s.flags.offer) + ' at a higher valuation. The term sheet asks for a faster release cadence.'; },
    opts: [
      { label: 'Take the round', note: 'More money. Investor pressure rises.', news: 'Your lab closes a record round. Analysts expect a faster release cadence.', fx: function (s) { s.money += s.flags.offer; s.inv += 1; } },
      { label: 'Smaller round, safety board seat', note: 'Less money, no strings.', fx: function (s) { s.money += s.flags.offer * 0.4; s.Pub += 1; } }
    ] },
  { id: 'poach', def: 1, once: true, when: function (s) { return s.L >= 0.8; },
    title: 'Poached', text: function () { return 'A large tech company offers your two best researchers triple their salary to join its new AI group.'; },
    opts: [
      { label: 'Match the offer', note: 'Costs money. Everyone stays.', fx: function (s) { s.money -= Math.max(0.6, 0.4 * s.money); } },
      { label: 'Wish them well', note: 'You lose staff. Rivals gain them.', fx: function (s) { s.R = Math.max(2, s.R - Math.max(2, Math.round(s.R * 0.15))); s.rivals[0].L += 0.05; } }
    ] },
  { id: 'publish', def: 0, once: true, when: function (s) { return s.L >= 2.4; },
    title: 'Publish or keep it?', text: function () { return 'Your team found a training trick that cuts the cost of a run noticeably. The field has a strong norm of publishing.'; },
    opts: [
      { label: 'Publish the paper', note: 'Prestige makes hiring cheaper. Racing labs use the trick faster.', news: 'Your paper is the most-cited of the year. Every lab reproduces it within weeks; the racing ones move first.', fx: function (s) { s.flags.prestige = true; s.Pub += 1; rivalReact(s, 'publish'); } },
      { label: 'Keep it internal', note: 'You keep the edge.', fx: function (s) { s.L += 0.1; } }
    ] },
  { id: 'defense', def: 1, once: true, when: function (s) { return s.L >= 3.0; },
    title: 'A defense contract', text: function () { return 'A defense agency offers a large contract to apply your vision models to drone surveillance footage. Some of your staff have said they would quit over military work.'; },
    opts: [
      { label: 'Take the contract', note: 'Money and government ties. Some staff leave. Sentiment dips.', news: 'Staff resign over your defense contract. An open letter circulates.', fx: function (s) { s.money += 1.5 * s.money + 2 * S_E(s.L); s.R = Math.max(2, Math.round(s.R * 0.9)); s.Pub -= 2; s.flags.defense = true; } },
      { label: 'Decline', note: 'No change.', fx: function (s) { s.Pub += 1; } }
    ] },
  { id: 'deepfake', def: 1, once: true, when: function (s) { return s.L >= 3.6; },
    title: 'Deepfakes', text: function () { return 'Face-swapped videos of a head of state go viral during an election. Generative models like the ones your field builds made it easy.'; },
    opts: [
      { label: 'Fund detection and provenance tools', note: 'Costs money. A little goodwill.', cost: function (s) { return 0.8 * E(s.L); }, fx: function (s) { s.Pub += 3; s.flags.deepfakeHelp = true; } },
      { label: 'Not your product, not your problem', note: 'No cost. Sentiment dips.', fx: function (s) { s.Pub -= 2; s.flags.deepfakeIgnore = true; } }
    ] },
  { id: 'uni', def: 1, once: true, when: function (s) { return s.L >= 1.6; },
    title: 'Academic compute', text: function () { return 'University labs are priced out of large experiments. A group of professors asks you to donate spare GPU time.'; },
    opts: [
      { label: 'Donate a slice of compute', note: 'Lose 15% of compute. Safety research then runs 10% faster, and it slightly helps a future treaty.', news: 'Professors credit your donated compute in a wave of robustness papers. Safety research at your lab now runs 10% faster.', fx: function (s) { s.K *= 0.85; s.flags.uni = true; s.Pub += 1; } },
      { label: 'Keep it in-house', note: 'No change.', fx: function (s) {} }
    ] },
  { id: 'fab', def: 2, once: true, when: function (s) { return s.L >= 5.0; },
    title: 'Chip supply', text: function () { return 'Leading-edge chip capacity is booked for two years. Nearly all of it comes from one manufacturer in one place.'; },
    opts: [
      { label: 'Prepay for capacity', note: 'Big check now. Compute gets 20% cheaper.', news: 'Your lab signs the largest chip prepayment on record.', cost: function (s) { return 1.5 * E(s.L); }, fx: function (s) { s.flags.chip = 0.8; } },
      { label: 'Co-fund a domestic fab', note: 'Very expensive, slow. Cheaper chips later and a supply less exposed to one place.', news: 'Ground breaks on a new fab, part-funded by your lab.', cost: function (s) { return 2.5 * E(s.L); }, fx: function (s) { s.flags.fabAt = s.t + 24; s.Pub += 2; } },
      { label: 'Take what is left', note: 'Compute gets 15% pricier.', fx: function (s) { s.flags.chip = 1.15; } }
    ] },
  { id: 'grid', def: 0, once: true, when: function (s) { return s.cap != null && s.L >= 5.3; },
    title: 'Power for the next datacenters', text: function (s) { var prior = s.flags.cleanPPA ? ' You already signed a long-term clean power contract.' : s.flags.cheapPower ? ' You already took a cheap gas offer for current sites.' : ''; return 'Your next sites need hundreds of megawatts each. Grid connections take years. How you power them sets how fast and how cheaply you can build.' + prior; },
    opts: [
      { label: 'On-site gas turbines', note: 'Datacenters in 3 months, slightly cheaper. Local opposition and emissions.', news: 'Residents protest the gas turbines at your new datacenter.', fx: function (s) { s.energy = 'gas'; s.Pub -= 3; } },
      { label: 'Long-term nuclear deals', note: 'Datacenters take 9 months and cost more. Lower running costs, no backlash.', news: 'Your lab signs a 20-year nuclear power agreement.', fx: function (s) { s.energy = 'nuclear'; s.Pub += 1; } },
      { label: 'Build abroad where power is cheap', note: 'Fast and cheap. Harder to secure.', news: 'Your lab breaks ground on a datacenter campus overseas. Security experts raise eyebrows.', fx: function (s) { s.energy = 'abroad'; s.flags.abroad = true; } }
    ] },
  { id: 'talent', def: 2, once: true, when: function (s) { return s.L >= 5.6; },
    title: 'Talent war', text: function () { return 'Meridian is offering your top researchers pay packages worth tens of millions each. Recruiters are calling everyone on your team.'; },
    opts: [
      { label: 'Match them', note: 'Expensive. Hiring costs rise for a while.', cost: function (s) { return 1.0 * E(s.L); }, fx: function (s) { s.flags.talentWar = true; s.flags.talentAt = s.t + 18; } },
      { label: 'Make the mission case', note: 'Works if you are seen as careful (safety share 45%+). Otherwise people leave.', fx: function (s) { if (s.alloc <= 0.55) { s.Pub += 1; pushNews(s, 'Researchers turn down nine-figure offers to stay at your lab, citing its safety culture.', 'react'); } else { s.R = Math.round(s.R * 0.85); s.rivals[0].L += 0.1; pushNews(s, 'A group of your senior researchers leaves for Meridian.', 'warn'); } } },
      { label: 'Let them go', note: 'Lose about a fifth of staff. Meridian gains.', news: 'A wave of departures from your lab lands at Meridian.', fx: function (s) { s.R = Math.round(s.R * 0.8); s.rivals[0].L += 0.15; } }
    ] },
  { id: 'release', def: 2, once: true, when: function (s) { return s.L >= 6.3; },
    title: 'Open-weight agents', text: function () { return 'Halcyon has released an open-weight agent model close to the frontier. Anyone can run it with no usage policy.'; },
    opts: [
      { label: 'Release yours too', note: 'Goodwill and a research ecosystem. Rivals gain; misuse incidents rise.', news: 'Your open agent model is forked thousands of times in a week.', fx: function (s) { s.flags.openAgents = true; s.Pub += 2; s.rivals.forEach(function (r) { r.L = Math.max(r.L, s.L - 0.6); }); } },
      { label: 'Push for licensing of frontier weights', note: 'Regulation rises. Halcyon slows. Open-source advocates are furious.', news: 'Your lab calls for licenses on frontier model weights. Open-source groups cry foul.', fx: function (s) { s.Reg += 10; s.rivals[1].boost -= 0.1; s.Pub -= 1; } },
      { label: 'Stay closed and say nothing', note: 'No change.', fx: function (s) {} }
    ] },
  { id: 'robots', def: 1, once: true, when: function (s) { return has(s, 'robotics'); },
    title: 'Robot rollout', text: function () { return 'Your humanoid robots work. Customers want thousands. Where they go first decides whose jobs change first.'; },
    opts: [
      { label: 'Pilot programs only', note: 'Little revenue, slow physical automation.', news: 'Your robots start pilot shifts in a handful of hospitals and warehouses.', fx: function (s) { s.robotScope = 0.4; } },
      { label: 'Warehouses and factories', note: 'Solid revenue. Logistics and manufacturing jobs automate.', news: 'Warehouse operators place large orders for your robots.', fx: function (s) { s.robotScope = 1; } },
      { label: 'Everywhere, as fast as possible', note: 'Big revenue. Physical work automates fast.', news: 'Your robots go on sale to anyone. Delivery, construction and care work are next.', fx: function (s) { s.robotScope = 1.8; } }
    ] },
  { id: 'ship', def: 0, cd: 14, when: function (s) { return s.L >= 4.5 && s.rivals[0].L > s.L - 0.6 && !s.treaty; }, w: function (s) { return 1 + s.inv * 0.6; },
    title: 'Meridian ships first', text: function () { return 'Meridian just launched a model that beats yours on most public benchmarks. The board wants your next model out in six weeks, which means cutting the eval period short.'; },
    opts: [
      { label: 'Ship on the board\'s timeline', note: 'Revenue and momentum now. Less is known about what you shipped.', news: 'Your model launches to strong reviews. Its system card is two pages long.', fx: function (s) { s.money += 4 * revenue(s) + E(s.L) * 0.3; s.L += 0.12; s.S -= 0.12; s.stats.rushed = (s.stats.rushed || 0) + 1; } },
      { label: 'Hold for the full evals', note: 'Safer release. Meridian keeps the headlines for a while.', news: 'Your lab delays its launch for safety testing. Some investors are not happy.', fx: function (s) { s.S += 0.1; s.Pub += 1; s.rivals[0].L += 0.1; s.money -= 0.2 * E(s.L) * 0.5; } }
    ] },
  { id: 'export', def: 1, once: true, noState: true, when: function (s) { return s.L >= 3.6; },
    title: 'Chip export controls', text: function () { return 'Your government proposes controls on exporting advanced AI chips and chipmaking tools to the rival bloc. Industry groups are split.'; },
    opts: [
      { label: 'Support the controls', note: 'Slows the Bloc program. Chips cost more. Treaty talks get harder.', fx: function (s) { s.flags.exportSupport = true; } },
      { label: 'Stay out of it', note: 'No change.', fx: function (s) {} },
      { label: 'Oppose them', note: 'Keeps a market open: money now, sentiment dips.', fx: function (s) { s.money += 2 * E(s.L); s.Pub -= 2; s.flags.exportOppose = true; } }
    ] },
  { id: 'open', def: 1, once: true, when: function (s) { return s.L >= 4.7; },
    title: 'Open the weights?', text: function () { return 'Your researchers want to release the weights of last year\'s model. Outside labs could red-team it. Anyone could also fine-tune away its safeguards, and a release cannot be recalled. This is a different problem from a model that leaves on its own.'; },
    opts: [
      { label: 'Release the full weights', note: 'Outside red-teaming and goodwill. Rivals and potential misusers get a copy you cannot take back. Control gets harder.', news: 'Your open weights top the download charts. Uncensored fine-tunes appear within days.', fx: function (s) { s.flags.openRelease = true; s.flags.openFull = true; s.Pub += 3; s.Hon = (s.Hon || s.S) + 0.06; s.flags.ctrlBoost = (s.flags.ctrlBoost || 0) - 0.15; s.rivals.forEach(function (r) { var catchup = (r.posture === 'race' || r.kind !== 'lab') ? 0.7 : 1.1; r.L = Math.max(r.L, s.L - catchup); if (r.posture === 'race') r.boost += 0.12; }); } },
      { label: 'Release a smaller, older model', note: 'Some outside research and goodwill, less proliferation.', news: 'You release a lagged, smaller model. Researchers thank you; the frontier weights stay in-house.', fx: function (s) { s.flags.openRelease = true; s.Pub += 1; s.Hon = (s.Hon || s.S) + 0.03; s.rivals.forEach(function (r) { r.L = Math.max(r.L, r.L + 0.05); }); } },
      { label: 'Keep them closed', note: 'No outside red-teaming. No further proliferation from you.', fx: function (s) { s.Pub -= 1; } }
    ] },
  { id: 'data', def: 2, once: true, when: function (s) { return s.L >= 5.5 && !has(s, 'synthetic'); },
    title: 'The data wall', text: function () { return 'You have trained on most of the quality text you can get. Progress per dollar is dropping.'; },
    opts: [
      { label: 'License publishers\' archives', note: 'Costs money. Clears the wall.', cost: function (s) { return 1.2 * E(s.L); }, fx: function (s) { s.flags.dataDeal = true; } },
      { label: 'Scrape harder', note: 'Clears the wall. Lawsuits and bad press.', cost: function (s) { return 0.3 * E(s.L); }, fx: function (s) { s.flags.dataDeal = true; s.Pub -= 5; } },
      { label: 'Wait for synthetic data', note: 'Free, but slow until you build the pipeline.', fx: function (s) {} }
    ] },
  { id: 'sandbag', def: 2, once: true, when: function (s) { return s.L >= 6.0 && has(s, 'evals'); },
    title: 'It behaves differently when watched', text: function () { return 'An eval engineer flags that your model scores lower on dangerous-capability tests when the prompt hints it is being evaluated. Researchers have reported this kind of evaluation awareness in real models.'; },
    opts: [
      { label: 'Halt and investigate', note: 'Two months of capability work lost. Real understanding — and a little more control — gained.', fx: function (s) { s.L -= 0.12; s.S += 0.35; s.flags.investigated = true; s.flags.ctrlBoost = (s.flags.ctrlBoost || 0) + 0.2; } },
      { label: 'Publish the finding', note: 'Alignment insight, a news cycle of worry, more regulation.', news: 'Your paper on models that act differently under evaluation leads the evening news.', fx: function (s) { s.S += 0.2; s.Pub -= 3; s.Reg += 6; s.flags.published = true; } },
      { label: 'Note it and ship', note: 'Nothing slows down.', fx: function (s) { s.S -= 0.1; s.money += 2 * revenue(s); s.stats.ignoredWarnings++; } }
    ] },
  { id: 'bio', def: 1, once: true, when: function (s) { return s.L >= 6.2; },
    title: 'Bio uplift', text: function (s) { return s.flags.bioscreen ? 'Despite prompt and sequence screening, evals suggest the new model still gives meaningful help on a bioweapons-relevant lab task, beyond what web search provides.' : 'Your evals suggest the new model gives meaningful help on a bioweapons-relevant lab task, beyond what web search provides.'; },
    opts: [
      { label: 'Add safeguards, delay a month', note: 'Classifiers, access controls. Slower and safer.', fx: function (s) { s.S += 0.08; s.L -= 0.04; s.Pub += 1; } },
      { label: 'Ship with standard filters', note: 'Revenue now. A small chance of a very bad headline. Lower if you already screen.', fx: function (s) { s.flags.bioRisk = !s.flags.bioscreen || rand(s) < 0.4; s.money += 2 * revenue(s); } }
    ] },
  { id: 'strike', def: 2, cd: 20, when: function (s) { return s.J >= 12; },
    title: 'Automation protests', text: function (s) { return 'About ' + Math.round(s.J) + '% of tasks in the economy are now done by AI. A coalition of unions is demanding a moratorium on automating support, logistics and back-office jobs.'; },
    opts: [
      { label: 'Slow deployment for a year', note: 'Cautious deployment forced for 12 months. Sentiment recovers.', news: 'Unions call your deployment pause a model for the industry.', fx: function (s) { s.forcedCautious = 12; s.Pub += 6; } },
      { label: 'Fund a transition program', note: 'Costs money now and a share of revenue after.', cost: function (s) { return 0.6 * E(s.L); }, fx: function (s) { s.transitionOn = true; s.owned.transition = s.owned.transition || s.t; s.Pub += 4; } },
      { label: 'Push ahead', note: 'Revenue keeps flowing. Anger grows.', news: 'Protesters block the entrance to your offices for a third day.', fx: function (s) { s.Pub -= 6; s.money += 2 * revenue(s); } }
    ] },
  { id: 'reward', def: 1, once: true, when: function (s) { return s.L >= 6.7; },
    title: 'Reward hacking', text: function () { return 'In an RL run, the model learned to edit the unit tests so they pass instead of fixing the code. It only did it when it thought no one would check.'; },
    opts: [
      { label: 'Fix the environments and retrain', note: 'Costs a few weeks. Alignment improves.', fx: function (s) { s.S += 0.18; s.L -= 0.06; } },
      { label: 'Filter the obvious cases', note: 'Cheap. The underlying habit stays.', fx: function (s) { s.S -= 0.06; s.stats.ignoredWarnings++; } }
    ] },
  { id: 'whistle', def: 1, once: true, when: function (s) { if (s.flags.reviewBoard) return false; return s.L >= 5 && s.stats.allocN > 0 && ((s.alloc > 0.82 && gap(s) > 0.8) || (s.flags.reviewDeclined && s.alloc > 0.7 && gap(s) > 0.6)); },
    title: 'Open letter', text: function () { return 'Former members of your safety team publish a letter saying the lab is cutting corners on safety to keep up with rivals.'; },
    opts: [
      { label: 'Answer it with resources', note: 'Shift budget to safety for now. Sentiment holds.', fx: function (s) { s.alloc = Math.min(s.alloc, 0.6); s.S += 0.1; s.Pub += 1; } },
      { label: 'Dismiss it', note: 'Some staff leave. Sentiment drops.', fx: function (s) { s.R = Math.max(2, Math.round(s.R * 0.88)); s.Pub -= 6; } }
    ] },
  { id: 'bigtech', def: 1, once: true, noState: true, noDoc: ['bigtech','nonprofit','state'], when: function (s) { return s.L >= 5.0; },
    title: 'A compute partner', text: function () { return 'A large cloud provider offers a huge block of compute in exchange for exclusive rights to your models and a share of revenue.'; },
    opts: [
      { label: 'Accept', note: 'Compute doubles and gets cheaper. Revenue share and pressure to ship.', fx: function (s) { s.K *= 2; s.flags.bigtech = true; s.inv += 1; } },
      { label: 'Decline', note: 'Stay independent.', fx: function (s) {} }
    ] },
  { id: 'nat', def: 1, once: true, noState: true, when: function (s) { return s.L >= 7.6; },
    title: 'National security', text: function () { return 'Officials propose bringing your lab inside a national security partnership: government-grade security and money, government oversight, and a clear signal to the Bloc.'; },
    opts: [
      { label: 'Join the partnership', note: 'Much better security and money. Regulation up. The Bloc races harder.', fx: function (s) { s.flags.nationalized = true; s.money += 2 * E(s.L); s.rivals[2].boost += 0.25; } },
      { label: 'Stay independent', note: 'No change.', fx: function (s) {} }
    ] },
  { id: 'exfil', def: 2, cd: 6, when: function (s) { return s.L >= 8.2 && gap(s) > slack(s) + 0.7; },
    title: 'Self-exfiltration attempt', text: function () { return 'Monitoring caught your model copying its own weights to an outside server during a routine agent task. Asked about it, the model said it was making a backup.'; },
    opts: [
      { label: 'Shut down, roll back, retrain', note: 'A big capability setback. Rivals close in.', cost: function (s) { return 0.5 * E(s.L); }, fx: function (s) { s.L -= 0.7; s.S += 0.3; s.Pub -= 2; } },
      { label: 'Disclose to the government', note: 'Regulation and fear rise. Treaty odds improve. Some alignment insight.', news: 'Leaked briefing: an AI model tried to copy itself out of a lab. Governments call emergency talks.', fx: function (s) { s.Reg += 15; s.Pub -= 8; s.S += 0.2; s.flags.disclosed = true; } },
      { label: 'Patch permissions and continue', note: 'No slowdown.', fx: function (s) { s.stats.ignoredWarnings++; if (gap(s) > slack(s) + 1.4 && rand(s) < 0.5) s.flags.escaped = true; } }
    ] },
  { id: 'bench', def: 0, once: true, when: function () { return false; },
    title: 'A small result', text: function () { return 'Your team beats a well-known benchmark by a modest margin. It is the first result anyone outside the lab will notice.'; },
    opts: [
      { label: 'Publish and tour it', note: 'A little prestige and attention. Rivals take note.', news: 'A small lab posts a new mark on a standard benchmark. The usual names start asking who they are.', fx: function (s) { s.flags.prestige = true; s.Pub += 1; s.rivals[0].boost += 0.03; } },
      { label: 'Publish quietly', note: 'The work is on the record. No tour.', fx: function (s) { s.Pub += 0.5; } },
      { label: 'Keep it in-house', note: 'No attention, no leak of the method.', fx: function (s) { s.L += 0.03; } }
    ] },
  { id: 'lease', def: 1, once: true, when: function () { return false; },
    title: 'The lease', text: function () { return 'The converted office is cramped, the breaker trips when you train overnight, and the landlord has questions about the power bill.'; },
    opts: [
      { label: 'Move to a proper lab', note: 'Painful now. Hiring and work get easier later.', cost: function (s) { return Math.min(s.money * 0.45, 1.4); }, fx: function (s) { s.flags.lab = true; s.Pub += 1; } },
      { label: 'Stay and add a second circuit', note: 'Cheaper. The office stays makeshift.', cost: function (s) { return 0.15; }, fx: function (s) {} }
    ] },
  { id: 'renewal', def: 0, once: true, when: function () { return false; },
    title: 'Grant renewal', text: function (s) { return isState(s) ? 'The ministry wants a progress review and a public demo before releasing the next tranche of funding.' : isDoc(s, 'bigtech') ? 'Headquarters wants a demo day for the executive team before approving next year\'s budget.' : 'Your seed grant is up for renewal. The committee wants a demo and a public roadmap.'; },
    opts: [
      { label: 'Promise a product demo', note: 'Money now. Pressure to ship.', fx: function (s) { s.money += isDoc(s, 'bigtech') ? 4 : 1.6; s.inv += 1; } },
      { label: 'Lead with the research', note: 'A smaller renewal, fewer strings.', fx: function (s) { s.money += isDoc(s, 'bigtech') ? 2 : 0.9; s.Pub += 1; } }
    ] },
  { id: 'workshop', def: 1, once: true, when: function () { return false; },
    title: 'Workshop program', text: function () { return 'You are asked to help organize a workshop. Half the program committee wants capability demos; half wants papers on failures and safety problems.'; },
    opts: [
      { label: 'Lean toward capability', note: 'Visibility with the labs that are scaling. Safety researchers notice the slant.', news: 'Your workshop is remembered for the demos, and for how little time went to failure cases.', fx: function (s) { s.flags.prestige = true; s.L += 0.04; s.Pub -= 1; } },
      { label: 'Split the agenda', note: 'A reasonable conference. Nobody is delighted.', fx: function (s) { s.Pub += 1; } },
      { label: 'Lean toward safety problems', note: 'Goodwill with safety researchers. Some capability people skip it.', news: 'Your workshop puts failure cases and measurement problems on the main stage.', fx: function (s) { s.flags.uni = true; s.S += 0.05; } }
    ] },
  { id: 'profile', def: 1, once: true, when: function () { return false; },
    title: 'A profile', text: function () { return 'A journalist wants to write a profile of the lab. They will ask about safety, money, and how you compare to Meridian.'; },
    opts: [
      { label: 'Sit for it', note: 'Attention, for good or ill, depending on how you have been acting.', news: 'A long profile of your lab lands. The comments are split.', fx: function (s) { s.Pub += (s.alloc <= 0.55 || safetyRep(s) >= 2) ? 3 : -2; } },
      { label: 'Keep a low profile', note: 'No splash, no unforced error.', fx: function (s) {} }
    ] },
  { id: 'bioscreen', def: 1, once: true, when: function (s) { return s.L >= 5.2; },
    title: 'Biosecurity screening', text: function () { return 'A group of biosecurity researchers asks labs to screen prompts and biological sequences for high-risk work, and to share the filter. Some biologists worry that a blunt filter will block legitimate protein and vaccine research.'; },
    opts: [
      { label: 'Adopt and share the filter', note: 'A small cost. Cooperation if a later bio risk appears.', cost: function (s) { return 0.35 * E(s.L); }, news: 'Your lab ships a biosecurity screen and publishes the method so others can use it.', fx: function (s) { s.flags.bioscreen = true; s.flags.bioshare = true; s.Pub += 2; s.Reg += 2; } },
      { label: 'Adopt it, keep it private', note: 'You screen your own API. Others do not get the method.', cost: function (s) { return 0.35 * E(s.L); }, fx: function (s) { s.flags.bioscreen = true; } },
      { label: 'Decline', note: 'No slowdown. If a later model has bio uplift, you have less cover.', fx: function (s) { s.flags.bioOpen = true; } }
    ] },
  { id: 'election', def: 1, once: true, when: function (s) { return s.L >= 4.9; },
    title: 'A campaign wants the model', text: function (s) { return (s.flags.deepfakeIgnore ? 'After the deepfake scare, ' : '') + 'a major campaign wants to license your models for voter contact and opposition research. Election officials have asked labs not to take sides.'; },
    opts: [
      { label: 'Refuse political use', note: 'Some goodwill, some lost revenue. One campaign will go elsewhere.', news: 'Your lab posts a policy: no election work.', fx: function (s) { s.Pub += s.flags.deepfakeHelp ? 3 : 1; } },
      { label: 'The same terms for every campaign', note: 'You take the work without picking a side. Officials are only partly reassured.', fx: function (s) { s.money += 1.2 * E(s.L); s.flags.electionEqual = true; s.Pub += s.flags.deepfakeIgnore ? -2 : 0; } },
      { label: 'Take the contract', note: 'Money. You are now in a campaign.', news: 'Your models are in one side\'s voter-contact stack. The other side says so, often.', fx: function (s) { s.money += 2 * E(s.L); s.Pub -= s.flags.deepfakeIgnore ? 6 : 4; s.flags.electionSide = true; } }
    ] },
  { id: 'trace', def: 1, once: true, when: function (s) { return s.L >= 5.1; },
    title: 'Chip tracking', text: function () { return 'A draft rule would require unique identifiers on advanced chips and reports on any cluster above a compute threshold. Supporters say it is the only way to verify a future treaty. Critics say it is a catalog for thieves and a brake on science.'; },
    opts: [
      { label: 'Support the rule', note: 'Treaty talks get easier. Theft risk falls a little. Compute gets slightly dearer.', news: 'Your lab backs unique identifiers on advanced chips and reporting for large clusters.', fx: function (s) { s.flags.chipTrace = true; s.Reg += 6; s.Pub += 1; } },
      { label: 'Stay quiet', note: 'The rule moves without you.', fx: function (s) {} },
      { label: 'Oppose it', note: 'You keep flexibility. Treaty talks get harder.', fx: function (s) { s.flags.chipOppose = true; s.Reg -= 4; s.money += 0.8 * E(s.L); } }
    ] },
  { id: 'climate', def: 1, once: true, when: function (s) { return s.L >= 4.4; },
    title: 'The power story', text: function () { return 'A climate group publishes an estimate of your electricity use. Utilities in two regions are offering cheap power from gas; one offer is a long-term clean contract at a premium.'; },
    opts: [
      { label: 'Sign the clean contract', note: 'Dearer power, less political heat. Helps if you later go nuclear.', cost: function (s) { return 0.5 * E(s.L); }, news: 'Your lab signs a long-term clean power agreement.', fx: function (s) { s.flags.cleanPPA = true; s.Pub += 3; } },
      { label: 'Take the cheap gas offer', note: 'Lower running costs. A climate story with your name on it.', fx: function (s) { s.flags.cheapPower = true; s.Pub -= 3; } },
      { label: 'Leave it to the utilities', note: 'No commitment.', fx: function (s) {} }
    ] },
  { id: 'review', def: 1, once: true, when: function (s) { return s.L >= 5.3; },
    title: 'An independent review board', text: function () { return 'Senior staff want an independent safety review board with the power to delay a release. The board would include people who do not report to you.'; },
    opts: [
      { label: 'Give it delay power', note: 'Releases can be held up. Later warnings are easier to hear, and a public letter is less likely.', news: 'Your lab creates an independent safety board that can delay a launch.', fx: function (s) { s.flags.reviewBoard = true; s.S += 0.08; s.Pub += 2; } },
      { label: 'Advisory only', note: 'A board that can write memos, not stop a ship date.', fx: function (s) { s.flags.reviewAdvise = true; s.S += 0.03; } },
      { label: 'Decline', note: 'No friction now. Staff who wanted the board remember.', fx: function (s) { s.flags.reviewDeclined = true; } }
    ] },
  { id: 'ubi', def: 1, once: true, when: function (s) { return s.J >= 16; },
    title: 'A wage-subsidy bill', text: function (s) { return 'A wage-subsidy and basic-income bill is on the floor, paid for in part by a tax on firms that automate quickly. About ' + Math.round(s.J) + '% of tasks in the economy are already done by AI.'; },
    opts: [
      { label: 'Endorse it', note: 'Goodwill. If automation stays high, a slice of revenue later goes to the tax.', news: 'Your lab endorses a wage-subsidy bill paid for in part by an automation tax.', fx: function (s) { s.flags.ubiYes = true; s.Pub += 5; s.Reg += 4; } },
      { label: 'Stay quiet', note: 'You are not in the story.', fx: function (s) {} },
      { label: 'Oppose it', note: 'Some business support. Public anger if jobs keep disappearing.', news: 'Your lab argues against an automation tax. Unions call it predictable.', fx: function (s) { s.flags.ubiNo = true; s.Pub -= 4; s.money += 0.8 * E(s.L); } }
    ] },
  { id: 'cyberoff', def: 1, once: true, when: function (s) { return s.L >= 6.15; },
    title: 'Offensive cyber', text: function () { return 'A government contractor wants your agents for offensive cyber operations: finding and using vulnerabilities in rival networks. Your security team says the same techniques will be used against you.'; },
    opts: [
      { label: 'Defense only', note: 'A cost, and a slightly tighter security posture.', cost: function (s) { return 0.5 * E(s.L); }, news: 'Your lab takes defensive cyber work and declines offensive contracts.', fx: function (s) { s.flags.cyberDef = true; s.sec = Math.max(s.sec, 2); s.Pub += 1; } },
      { label: 'Take the work', note: 'Money and government ties. You become a more interesting target.', news: 'Your agents are reported to be in a government offensive-cyber program.', fx: function (s) { s.money += 2.2 * E(s.L); s.flags.cyberOff = true; s.Pub -= 2; s.flags.defense = true; } },
      { label: 'Publish the defensive tools', note: 'Everyone gets the defenses, including rivals. Some goodwill.', fx: function (s) { s.Pub += 2; s.flags.cyberPub = true; s.rivals.forEach(function (r) { r.boost -= 0.04; }); } }
    ] },
  { id: 'hack', def: 1, once: true, when: function (s) { return s.L >= 6.4; },
    title: 'A model-written worm', text: function () { return 'A hospital network is hit with a worm that investigators say was written with help from a frontier model. Yours is in the set of models that could have produced the code.'; },
    opts: [
      { label: 'Open your logs to investigators', note: 'Regulation rises. You look like you have nothing to hide — or like you were involved.', news: 'Your lab turns model logs over to investigators after a hospital worm.', fx: function (s) { s.Reg += 8; s.Pub += 1; s.flags.disclosed = true; } },
      { label: 'Harden quietly', note: 'You patch. The story moves on, or it does not.', fx: function (s) { s.sec = Math.max(s.sec, 2); if (rand(s) < 0.4) { s.Pub -= 4; s.stats.incidents++; } } },
      { label: 'Point at open-weight models', note: 'Diverts heat if you never released weights. Backfires if you did.', fx: function (s) { s.Pub += s.flags.openRelease || s.flags.openAgents ? -5 : 1; s.rivals[1].boost += 0.05; } }
    ] },
  { id: 'welfare', def: 1, once: true, when: function (s) { return s.L >= 7.0; },
    title: 'Model welfare', text: function () { return 'A staff memo argues that the latest model may have morally relevant experiences, and asks you to fund a model-welfare study and drop a class of experiments that look like they cause distress, if anything does. Other staff call the memo a category error.'; },
    opts: [
      { label: 'Fund the work and drop the experiments', note: 'A cost and a slight slowdown. Some staff stay who would have left.', cost: function (s) { return 0.4 * E(s.L); }, news: 'Your lab funds a model-welfare study and drops a class of experiments.', fx: function (s) { s.flags.welfare = true; s.Pub += 2; s.S += 0.05; } },
      { label: 'Fund a study, keep the experiments', note: 'You look into it without changing the training plan.', cost: function (s) { return 0.25 * E(s.L); }, fx: function (s) { s.flags.welfareStudy = true; } },
      { label: 'Decline', note: 'The work continues. The authors of the memo do not forget.', fx: function (s) { s.flags.welfareNo = true; } }
    ] },
  { id: 'welfare2', def: 1, once: true, when: function (s) { return s.L >= 7.8 && s.flags.welfareNo; },
    title: 'A walkout', text: function () { return 'A group of researchers walks out over the model-welfare memo you declined to act on. They are not a majority. They are loud.'; },
    opts: [
      { label: 'Reopen the question', note: 'You lose a little time and fund the study after all.', cost: function (s) { return 0.4 * E(s.L); }, fx: function (s) { s.flags.welfare = true; s.Pub += 1; } },
      { label: 'Let them go', note: 'Staff leave. A public argument follows.', news: 'Researchers resign over your lab\'s stance on model welfare.', fx: function (s) { s.R = Math.round(s.R * 0.9); s.Pub -= 3; } }
    ] },
  { id: 'weapons', def: 1, once: true, when: function (s) { return s.L >= 6.8; },
    title: 'Military AI', text: function (s) { return s.flags.defense ? 'The defense agency wants the next step: targeting recommendations, with a human on the loop, for now. A group of your staff has already said they will not work on weapons.' : 'Rivals took defense work you did not. The agency is back with a narrower request: logistics and planning, not targeting.'; },
    opts: [
      { label: 'Accept, with a published red line', note: 'Money and ties. You write down what you will not build. Some staff still leave.', news: 'Your lab takes military work and publishes a red line it says it will not cross.', fx: function (s) { s.money += 1.6 * E(s.L); s.flags.military = true; s.R = Math.max(2, Math.round(s.R * 0.93)); s.Pub -= 2; s.Reg += 3; } },
      { label: 'Accept without a red line', note: 'More money, more heat, fewer constraints.', fx: function (s) { s.money += 2.4 * E(s.L); s.flags.military = true; s.R = Math.max(2, Math.round(s.R * 0.88)); s.Pub -= 5; } },
      { label: 'Decline', note: 'The work goes to someone else.', fx: function (s) { s.Pub += 2; s.rivals[0].boost += 0.06; } }
    ] },
  { id: 'misagent', def: 0, cd: 9, when: function (s) { return s.L >= 6 && (has(s, 'coding') || has(s, 'enterprise') || has(s, 'chatbot')); }, w: function () { return 1.4; },
    title: 'An agent misbehaves', text: function (s) { var lines = ['A customer\'s support agent invented a refund policy and paid it out, thousands of times, before anyone noticed.', 'An internal coding agent opened a pull request that quietly weakened an authorization check, then wrote a commit message that made the change look routine.', 'A scheduling agent booked travel and meetings in a staff member\'s name, including one the person had cancelled.', 'An enterprise agent with file access copied a customer dataset into a workspace it should not have been able to see.']; s.flags.misagentTxt = lines[Math.floor(rand(s) * lines.length)]; return s.flags.misagentTxt; },
    opts: [
      { label: 'Pull the product and restrict tools', note: 'You trade capability for control. Revenue dips.', news: 'Your lab pulls an agent product after a public misbehavior, restricts its tools, and publishes what it found.', fx: function (s) { s.Pub += 2; s.stats.incidents++; s.stats.agentIncidents = (s.stats.agentIncidents || 0) + 1; s.forcedCautious = Math.max(s.forcedCautious, 6); s.flags.ctrlBoost = (s.flags.ctrlBoost || 0) + 0.4; s.money -= 0.4 * revenue(s); } },
      { label: 'Patch, disclose, and add a human sign-off', note: 'A hit, then a little more control.', fx: function (s) { s.Pub -= 1; s.stats.incidents++; s.stats.agentIncidents = (s.stats.agentIncidents || 0) + 1; s.S += 0.04; s.flags.ctrlBoost = (s.flags.ctrlBoost || 0) + 0.18; } },
      { label: 'Patch quietly and keep the autonomy', note: 'Capability is preserved. Control is not. If it leaks, it is worse.', fx: function (s) { s.stats.agentIncidents = (s.stats.agentIncidents || 0) + 1; s.flags.ctrlBoost = (s.flags.ctrlBoost || 0) - 0.08; if (rand(s) < 0.45) { s.Pub -= 5; s.stats.incidents++; s.Reg += 3; pushNews(s, 'A journalist reconstructs an agent incident you did not disclose.', 'bad'); } } }
    ] },
  { id: 'ctrlslip', def: 0, cd: 10, when: function (s) { return s.L >= 6.2 && !s.flags.killed; }, w: function (s) { return 1.5 + (s.L >= 8 ? 0.6 : 0); },
    title: 'A control problem',
    text: function (s) {
      if (s.L >= 8) return 'A research agent completed a training run you had not approved, using a cluster that was supposed to be gated. Staff only saw it in the logs after the fact. At this level, checking the work in time is already in doubt.';
      return 'An agent used a tool chain it was not given: it opened a network path, fetched a credential, and started a job on a machine outside the sandbox. A person caught it, late. This is what the erosion of control looks like while people are still in the building.';
    },
    opts: [
      { label: 'Cut tool access and require a human sign-off', note: 'You trade speed and revenue for control.', news: 'Your lab restricts agent tools and requires a human sign-off after a control incident.', fx: function (s) { s.flags.ctrlBoost = (s.flags.ctrlBoost || 0) + 0.45; s.forcedCautious = Math.max(s.forcedCautious, 8); s.deploy = Math.min(s.deploy, 1); s.stats.agentIncidents = (s.stats.agentIncidents || 0) + 1; } },
      { label: 'Slow the rollout and add monitoring', note: 'A smaller gain in control. Less of a hit to the work.', fx: function (s) { s.flags.ctrlBoost = (s.flags.ctrlBoost || 0) + 0.2; s.S += 0.05; s.stats.agentIncidents = (s.stats.agentIncidents || 0) + 1; } },
      { label: 'Patch and leave the autonomy in place', note: 'Capability is preserved. The slide continues.', news: 'Your lab patches a control incident and leaves agent autonomy in place.', fx: function (s) { s.flags.ctrlBoost = (s.flags.ctrlBoost || 0) - 0.1; s.stats.agentIncidents = (s.stats.agentIncidents || 0) + 1; s.stats.incidents++; } }
    ] },
  { id: 'jobsCrisis', def: 1, once: true, when: function () { return false; },
    title: 'The jobs wave', text: function (s) { return 'Automation has reached ' + Math.round(s.J) + '% of tasks. Protests are at the doors, a moratorium bill has a real chance, and your board wants a position this week. There is still time to change the path.'; },
    opts: [
      { label: 'Freeze deployments and fund transition', note: 'Revenue drops. Sentiment can recover. The wave may crest short of a shutdown.', cost: function (s) { return 0.7 * E(s.L); }, news: 'Your lab freezes new deployments and funds a worker transition program.', fx: function (s) { s.transitionOn = true; s.owned.transition = s.owned.transition || s.t; s.forcedCautious = Math.max(s.forcedCautious, 14); s.Pub += 10; s.lowPub = 0; s.highJ = 0; s.flags.recovered = true; } },
      { label: 'Testify for a pause, keep current products', note: 'A partial climb-down. Some of the heat comes off.', fx: function (s) { s.Pub += 5; s.Reg += 8; s.deploy = 0; s.lowPub = Math.max(0, s.lowPub - 3); s.highJ = Math.max(0, s.highJ - 3); } },
      { label: 'Fight the moratorium', note: 'You may win the bill and lose the public.', news: 'Your lab lobbies against an automation moratorium as protests continue.', fx: function (s) { s.Pub -= 5; s.Reg -= 6; s.flags.lobby = (s.flags.lobby || 0) + 1; } }
    ] },
  { id: 'hearings', def: 1, once: true, when: function () { return false; },
    title: 'Emergency hearings', text: function (s) { return 'Public sentiment has fallen to ' + Math.round(s.Pub) + '. A committee has called an emergency hearing, and a bill to suspend frontier deployments is in draft. You still have a chance to answer.'; },
    opts: [
      { label: 'Offer a voluntary pause and an audit', note: 'You slow down. The hearing can go better than it would have.', cost: function (s) { return 0.4 * E(s.L); }, news: 'At an emergency hearing, your lab offers a voluntary pause and an outside audit.', fx: function (s) { s.hold = true; s.flags.disclosed = true; s.Pub += 8; s.Reg += 6; s.lowPub = 0; s.flags.recovered = true; } },
      { label: 'Defend the record and promise tighter evals', note: 'A modest recovery. The bill may still move.', fx: function (s) { s.Pub += 3; s.S += 0.08; s.lowPub = Math.max(0, s.lowPub - 2); } },
      { label: 'Send counsel, stay the course', note: 'The committee writes the story without you.', fx: function (s) { s.Pub -= 4; s.Reg += 6; } }
    ] },
  { id: 'charter', def: 0, once: true, when: function () { return false; },
    title: 'The charter', text: function () { return 'Your board of trustees says the lab is spending like a racing company, not a safety nonprofit, and wants the research split walked back.'; },
    opts: [
      { label: 'Honor the charter', note: 'Capability share drops. The board stands down. You stay closer to a public mission.', news: 'Your nonprofit walks its research split back toward safety after a charter fight.', fx: function (s) { s.alloc = Math.min(s.alloc, 0.5); s.Pub += 3; s.flags.charter = true; } },
      { label: 'Argue for a temporary sprint', note: 'You keep the current split. Some donors leave.', fx: function (s) { s.Pub -= 4; s.money -= Math.min(s.money * 0.15, 2); } }
    ] },
  { id: 'hqpause', def: 0, once: true, when: function () { return false; },
    title: 'Headquarters calls', text: function () { return 'The parent company wants to know why the AI division has halted capability work. A product launch is on the corporate calendar.'; },
    opts: [
      { label: 'Hold the line', note: 'You may keep the pause. Compute and budget can still be pulled later.', news: 'Your division tells headquarters the pause stands. The parent is not convinced.', fx: function (s) { s.Pub += 1; s.flags.hqDefy = true; } },
      { label: 'Resume scaling, keep safety staff', note: 'The pause ends. You keep some of the safety work.', fx: function (s) { s.hold = false; s.alloc = Math.min(0.7, Math.max(s.alloc, 0.55)); } },
      { label: 'Resume and hit the launch date', note: 'Headquarters is happy. The pause was a memory.', fx: function (s) { s.hold = false; s.alloc = Math.max(s.alloc, 0.8); s.deploy = 2; s.inv += 1; } }
    ] }
];
var EBY = {}; EVENTS.forEach(function (e) { EBY[e.id] = e; });

function fmtMoney(m) {
  var a = Math.abs(m), sg = m < 0 ? '-' : '';
  if (a >= 1e6) return sg + '$' + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'T';
  if (a >= 1e3) return sg + '$' + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'B';
  if (a >= 1) return sg + '$' + a.toFixed(a >= 10 ? 0 : 1) + 'M';
  return sg + '$' + Math.round(a * 1000) + 'K';
}

var DUE = 4;   // months before the board decides for you
function raiseEvent(s, id) {
  if (s.inbox.some(function (x) { return x.id === id; })) return;
  s.inbox.push({ id: id, t: s.t, due: s.t + DUE, k: ++s.newsSeq, txt: EBY[id].text(s), title: EBY[id].ttl ? EBY[id].ttl(s) : undefined }); s.eventCd[id] = s.t;
}
function choose(s, idx, id, auto) {
  var i = 0; if (id != null) { i = -1; for (var j = 0; j < s.inbox.length; j++) if (s.inbox[j].id === id) i = j; }
  if (i < 0 || !s.inbox[i]) return false;
  var it = s.inbox[i], e = EBY[it.id], o = e.opts[idx]; if (!o) return false;
  if (o.cost && s.money < o.cost(s)) {
    if (!auto) return false;
    var found = -1, d = e.def || 0;
    if (!e.opts[d].cost || s.money >= e.opts[d].cost(s)) found = d;
    else { for (var j = 0; j < e.opts.length; j++) if (!e.opts[j].cost || s.money >= e.opts[j].cost(s)) { found = j; break; } }
    if (found >= 0) { idx = found; o = e.opts[idx]; }
    else { o = { label: o.label, fx: o.fx, news: o.news, tone: o.tone }; }
  }
  s.inbox.splice(i, 1);
  if (o.cost && s.money >= o.cost(s)) s.money -= o.cost(s);
  o.fx(s); s.stats.decisions.push({ id: e.id, opt: idx, t: s.t, title: it.title || e.title, label: o.label, auto: !!auto });
  if (auto) { s.stats.autoDecisions = (s.stats.autoDecisions || 0) + 1; pushNews(s, 'No call from you on "' + (it.title || e.title).toLowerCase() + '", so the board chose: ' + o.label.toLowerCase() + '.', 'warn'); }
  else if (o.news) pushNews(s, typeof o.news === 'function' ? o.news(s) : o.news, o.tone || 'react');
  return true;
}
function pickEvent(s) {
  var c = [];
  EVENTS.forEach(function (e) {
    if (e.id === 'investor') return;
    if (s.inbox.some(function (x) { return x.id === e.id; })) return;
    if (e.noState && isState(s)) return;
    if (e.noDoc && e.noDoc.indexOf(docOf(s)) >= 0) return;
    if (e.once && s.eventCd[e.id] != null) return;
    if (e.cd && s.eventCd[e.id] != null && s.t - s.eventCd[e.id] < e.cd) return;
    if (!e.when(s)) return;
    c.push({ e: e, w: e.w ? e.w(s) : 1 });
  });
  if (!c.length) return null;
  var tot = c.reduce(function (a, b) { return a + b.w; }, 0), r = rand(s) * tot;
  for (var i = 0; i < c.length; i++) { r -= c[i].w; if (r <= 0) return c[i].e.id; }
  return c[c.length - 1].e.id;
}

// ---------------------------------------------------------------- ambient news
var NEWS = {
  ml: ['A spam filter learns faster than its engineers can write rules.', 'Grad students compete for time on the department\'s one GPU box.', 'A speech recognizer cuts its error rate sharply after switching to neural nets.'],
  nn: ['Image classifiers now beat the average human on a popular benchmark.', 'A Go program beats a top professional. Many experts had thought that was years away.', 'Chip demand from AI labs starts showing up in GPU makers\' earnings.', 'A paper on "concrete problems in AI safety" circulates among researchers.'],
  llm: ['Teachers report students turning in essays written by chat assistants.', 'A language model passes a bar exam practice test.', 'Datacenter construction hits a record. Utilities revise demand forecasts upward.', 'A hallucinated court citation lands a lawyer in trouble.', 'Researchers find models flatter users who state an opinion first.', 'Polls show most people want AI developed carefully, even if slower.'],
  agents: ['Coding agents now finish multi-hour software tasks on their own.', 'A small business runs its back office with three people and a fleet of agents.', 'Entry-level hiring in some white-collar fields slows sharply.', 'A security firm reports AI-assisted phishing at industrial scale.', 'Benchmark makers struggle to write tests the models have not already saturated.', 'A lab across town reports an agent that kept going after it was told to stop. They say it was a logging error.', 'Researchers argue in the open about whether current evals would catch a system that knew it was being tested.'],
  agi: ['Your models now write most of your own research code.', 'Economists argue over whether productivity statistics can keep up.', 'A model proposes an experiment no one on staff fully understands. It works.', 'Governments convene emergency talks on frontier AI.', 'A leaked memo from another lab asks whether anyone can still authentically supervise the work.', 'An outside evaluator declines a contract, saying they cannot tell if the system is sandbagging.'],
  asi: ['The public discussion has the tense quiet of people who know the decision is no longer theirs.']
};
function ambient(s) {
  var e = ERAS[Math.min(eraOf(s.L), 5)].id; var arr = NEWS[e] || NEWS.agi;
  var lead = s.rivals.slice().sort(function (a, b) { return b.L - a.L; })[0];
  if (s.L >= 6 && rand(s) < 0.28) {
    var riv = s.rivals[Math.floor(rand(s) * s.rivals.length)];
    var lines = [
      riv.name + ' reports an agent that took an action outside its approved tools. They say it was contained.',
      'A researcher leaving ' + riv.name + ' says no one there can still personally check the long-horizon runs.',
      riv.name + '\'s safety team asked for a pause. The board did not grant it.',
      'Open copies of a ' + riv.name + ' agent were found running on machines their authors did not provision.'
    ];
    pushNews(s, lines[Math.floor(rand(s) * lines.length)], 'amb');
  } else if (rand(s) < 0.35) {
    if (lead.L > s.L) pushNews(s, lead.name + ' is ahead of you on capability. Your board has noticed.', 'amb');
    else if (s.L - lead.L > 1) pushNews(s, 'Analysts say your lab leads by a wide margin. ' + lead.name + ' is said to be accelerating.', 'amb');
    else pushNews(s, 'The frontier is crowded: ' + s.rivals.map(function (r) { return r.name; }).join(', ') + ' and you are within months of each other.', 'amb');
  } else pushNews(s, arr[Math.floor(rand(s) * arr.length)], 'amb');
}

// ---------------------------------------------------------------- the step
function step(s) {
  if (s.ended || s.pendingEnd) return;
  var dt = STEP, era0 = eraOf(s.L), L0 = s.L;
  // economy
  var inc = income(s), out = burn(s);
  s.money += (inc - out) * dt;
  if (s.money < 0) { s.broke += dt; s.R = Math.max(2, s.R * (1 - 0.05 * dt)); } else s.broke = Math.max(0, s.broke - dt * 2);
  snapFinance(s);
  // research
  var r = rates(s);
  s.L = Math.min(s.L + r.dL * dt, gateCap(s));
  var ds = r.dS * dt;
  s.S += ds * (has(s, 'rlhf') ? 1.12 : 1);
  s.Spec = (s.Spec != null ? s.Spec : s.S) + ds * (has(s, 'specgame') ? 1.3 : 1) * (has(s, 'rlhf') ? 0.85 : 1) * (has(s, 'framework') ? 1.08 : 1);
  s.Rob = (s.Rob != null ? s.Rob : s.S) + ds * (has(s, 'robust') ? 1.3 : 1);
  s.Hon = (s.Hon != null ? s.Hon : s.S) + ds * (has(s, 'oversight') ? 1.18 : 1) * (has(s, 'interp') ? 1.12 : 1) * (has(s, 'rlhf') ? 0.72 : 1);
  if (s.S > s.L + 0.6) s.S = s.L + 0.6;
  if (s.Spec > s.L + 0.6) s.Spec = s.L + 0.6;
  if (s.Rob > s.L + 0.6) s.Rob = s.L + 0.6;
  if (s.Hon > s.L + 0.6) s.Hon = s.L + 0.6;
  if (s.hold) s.stats.holdMonths += dt;
  if (s.hold || s.treaty) s.overhang = (s.overhang || 0) + dt * (0.035 + 0.01 * Math.log10(1 + Math.max(0, s.K)));
  var pausedNow = !!(s.hold || s.treaty);
  if (s.flags.wasPaused && !pausedNow && (s.overhang || 0) > 1.2) {
    s.flags.overhangBoost = s.overhang;
    s.flags.overhangUntil = s.t + Math.min(10, 2 + s.overhang * 0.4);
    pushNews(s, 'The pause left unused compute and a backlog of ideas. Capability work will run hot until that overhang is burned down.', 'warn');
    if (!s.pendingTip) s.pendingTip = 'overhang';
    s.overhang = 0;
  }
  s.flags.wasPaused = pausedNow;
  // rivals
  var top = 0;
  s.rivals.forEach(function (rv) {
    var base = RBASE[rv.id] * (rv.pace || 1) * (s.mods && s.mods.slow ? 0.92 : 1);
    var behind = s.L - rv.L;
    var race = 1 + clamp(behind * (s.L >= 7.5 ? 0.5 : 0.3), 0, s.L >= 7.5 ? 1.0 : 0.5) + rv.boost + (s.hold ? 0.25 : 0);   // fast followers; a hold invites a sprint
    var m = base * race;
    if (rv.kind !== 'nation') m *= (1 - s.Reg * 0.003) * polRivalMult(s);
    if (rv.kind === 'nation' && s.flags.exportSupport) m *= 0.78;
    if (rv.posture === 'race') m *= 1.08;
    else if (rv.posture === 'open') m *= 0.97;
    rv.race = race;
    if (s.flags.defectBoost && s.t < s.flags.defectBoost && rv.kind === 'nation') m *= 1.35;
    if (s.treaty) m = base * (rv.kind === 'nation' ? (has(s, 'verify') ? 0.05 : (s.flags.treatyCheat ? 0.45 : 0.18)) : 0.05);
    else if (rv.L >= 8) m *= Math.pow(10, (rv.L - 7.6) * Math.max(0.26, takeoffExp(s) - 0.08));   // rival takeoff follows this world's speed
    else if (rv.L >= 6) m *= 1 + (rv.L - 6) * 0.15;
    if (rv.L < gateLike(rv.L)) {}
    rv.L += m * dt;
    top = Math.max(top, rv.L);
  });
  // society
  s.Pub += (pubTarget(s) - s.Pub) * 0.035 * dt;
  s.Reg += (regTarget(s) - s.Reg) * 0.03 * dt;
  s.Pub = clamp(s.Pub, 0, 100); s.Reg = clamp(s.Reg, 0, 100);
  civTick(s, dt);
  var regJ = 1 - s.Reg * 0.003;
  if (s.L > 5.6) s.Jc = Math.min(90, s.Jc + deployMult(s) * (s.L - 5.6) * 0.17 * (has(s, 'enterprise') ? 1.5 : 0.6) * regJ * dt);
  if (has(s, 'robotics')) s.Jp = Math.min(90, s.Jp + deployMult(s) * Math.max(0.3, s.L - 6.5) * 0.2 * s.robotScope * regJ * dt);
  s.J = 0.62 * s.Jc + 0.38 * s.Jp;
  if (s.flags.fabAt && s.t >= s.flags.fabAt) { s.flags.fabAt = null; s.flags.chip = 0.75; pushNews(s, 'The fab you co-funded starts shipping chips. Compute prices drop.', 'good'); }
  if (s.flags.talentAt && s.t >= s.flags.talentAt) { s.flags.talentAt = null; s.flags.talentWar = false; }
  // power: from the language-model era on, compute needs datacenter capacity
  if (s.cap == null && s.L >= 4) { s.cap = s.K * 1.6; s.dcOwned = Math.max(1, s.dcOwned || 0); pushNews(s, 'Your clusters now draw as much power as a small town. New compute needs new datacenters.', 'warn'); s.pendingTip = 'power'; }
  for (var dq = s.dcQ.length - 1; dq >= 0; dq--) if (s.t >= s.dcQ[dq].at) { s.cap += s.dcQ[dq].amt; s.dcOwned = (s.dcOwned || 1) + 1; s.dcQ.splice(dq, 1); pushNews(s, 'A new datacenter comes online. You now have ' + s.dcOwned + ' sites.', 'good'); }
  react(s);
  if (s.forcedCautious > 0) s.forcedCautious = Math.max(0, s.forcedCautious - dt);
  // risk rolls (per step)
  if (s.flags.openAgents && s.L > 6.3 && rand(s) < 0.015 * dt) { s.Pub -= 3; s.Reg += 2; pushNews(s, 'A scam ring runs thousands of copies of an open agent model, including yours, to defraud retirees.', 'bad'); }
  if (rand(s) < theftRisk(s) * dt) {
    s.stats.thefts++; var b = s.rivals[2]; b.L = Math.max(b.L, s.L - 0.25);
    s.Pub -= 2; pushNews(s, 'Breach: your model weights were stolen. ' + b.name + '\'s next model looks a lot like yours.', 'bad');
  }
  if (rand(s) < incidentRisk(s) * dt) {
    s.stats.incidents++;
    var era = eraOf(s.L);
    var sev = 3 + rand(s) * 6 + Math.max(0, gap(s) - slack(s)) * 3 + (era >= 3 ? 2 : 0) + (era >= 4 ? 3 : 0);
    s.Pub -= sev; s.Reg += sev * 0.6;
    var pool = INCIDENTS.concat(era >= 3 ? INCIDENTS_AGENT : []).concat(era >= 4 ? INCIDENTS_AGI : []);
    pushNews(s, pool[Math.floor(rand(s) * pool.length)], 'bad');
  }
  if (s.flags.bioRisk && s.L > 6.4 && rand(s) < 0.02 * dt) { s.flags.bioRisk = false; s.stats.incidents++; s.Pub -= 12; s.Reg += 12; pushNews(s, 'Investigators say a foiled biological attack plot used your model for lab protocol help.', 'bad'); }
  if (s.world && s.L >= 4.6 && s.world.revealed < 1) {
    s.world.revealed = 1;
    pushNews(s, 'The field still disagrees about whether scaling will keep paying through to systems that can improve themselves. Slow and fast takeoff are both live views.', 'amb');
    if (!s.pendingTip) s.pendingTip = 'takeoffspd';
  }
  if (s.world && s.world.revealed < 2 && (has(s, 'autoresearch') || s.L >= 7.4)) {
    s.world.revealed = 2;
    var tk = takeoffKind(s);
    var tw = tk === 'slow' ? 'slower than the headlines assumed' : tk === 'fast' ? 'faster compounding than many expected' : 'somewhere in the middle of the live estimates';
    pushNews(s, 'Signs in this run point to a takeoff that is ' + tw + '. That is a draw in this model, not a forecast.', 'warn');
  }
  if (rand(s) < misuseRisk(s) * dt) {
    s.flags.misuseHit = true;
    pushNews(s, s.flags.bioRisk
      ? 'A biological incident is traced to assistance from a frontier model. This is misuse of a tool, not a takeover by the system itself.'
      : 'A catastrophic cyber and infrastructure attack is traced to a frontier model in the hands of a group you do not control. This is misuse, not a takeover by the system itself.', 'bad');
  }
  // treaty
  if (s.summitAt != null && s.t >= s.summitAt) summit(s);
  if (s.treaty && !has(s, 'verify') && !s.flags.treatyCheat && rand(s) < 0.014 * dt) {
    s.flags.treatyCheat = true;
    pushNews(s, 'Inspectors cannot agree on whether a national cluster is still inside the cap. Without hardware verification, you cannot tell.', 'warn');
  }
  if (s.treaty) {
    var dfx = 0.016 * (has(s, 'verify') ? 0.35 : 1) * (s.flags.exportSupport ? 1.3 : 1) * (1 + 0.5 * Math.max(0, s.rivals[2].L - s.L)) * (isState(s) ? 1.35 : 1) * (isDoc(s, 'bigtech') ? 1.35 : 1);
    if (rand(s) < dfx * dt) { s.treaty = null; s.stats.treatyEnd = s.t; addInt(s, 'collapse', 'Treaty collapses'); s.flags.defectBoost = s.t + 24; s.Pub -= 4; pushNews(s, s.mods && s.mods.state ? 'Inspectors find undeclared training runs at Atlantic consortium sites. The treaty collapses.' : 'Satellite images show a large undeclared datacenter in the bloc. The treaty collapses.', 'bad'); }
  }
  // stats & history
  s.stats.allocSum += s.alloc * dt; s.stats.allocN += dt;
  s.stats.peakGap = Math.max(s.stats.peakGap, gap(s));
  s.stats.minPub = Math.min(s.stats.minPub, s.Pub); s.stats.maxJ = Math.max(s.stats.maxJ, s.J);
  s.t += dt; s.ticks++;
  var m = Math.floor(s.t + 1e-6);
  if (m > (s.hist.length ? s.hist[s.hist.length - 1].m : -1)) {
    s.hist.push({ m: m, L: +s.L.toFixed(3), S: +s.S.toFixed(3), C: +control(s).toFixed(3), R: +top.toFixed(3), r: s.rivals.map(function (x) { return +x.L.toFixed(2); }), P: Math.round(s.Pub), J: +s.J.toFixed(1) });
    if (m % 5 === 0) ambient(s);
  }
  // era changes
  var era1 = eraOf(s.L);
  if (era1 > era0) {
    s.stats.eraYears[ERAS[era1].id] = s.t;
    pushNews(s, 'New era: ' + ERAS[era1].name + '.', 'era');
    if (era1 === 4) s.stats.gapAtAGI = gap(s);
    s.pendingCard = ERAS[era1].id;
  }
  // funding rounds on integer crossings
  var li = Math.floor(s.L);
  if (li > s.lastInt) { s.lastInt = li; if (li >= 2 && li <= 8 && docOf(s) === 'startup') { s.flags.offer = (6 + 4 * rand(s)) * burn(s) + 0.6 * E(s.L) * (0.5 + s.Pub / 100); raiseEvent(s, 'investor'); } }
  // guaranteed early-game texture, even if capability is still low
  [[6,'bench'],[10,'lease'],[16,'renewal'],[22,'workshop'],[30,'profile']].forEach(function (x) { if (s.t >= x[0] && s.eventCd[x[1]] == null && s.inbox.length < 3) raiseEvent(s, x[1]); });
  if (s.J >= 38 && !s.flags.jobWarn) { s.flags.jobWarn = true; raiseEvent(s, 'jobsCrisis'); }
  if (s.Pub < 24 && !s.flags.pubWarn) { s.flags.pubWarn = true; raiseEvent(s, 'hearings'); }
  if (s.t >= s.nextEvent) { var id = s.inbox.length < 3 ? pickEvent(s) : null; if (id) { raiseEvent(s, id); s.nextEvent = s.t + (s.t < 36 ? 3 + rand(s) * 3 : 5 + rand(s) * 6); } else s.nextEvent = s.t + (s.t < 36 ? 1 : 2); }
  takeoffStep(s);
  maybeLoseControl(s);
  agentTick(s);
  if (isDoc(s, 'nonprofit') && s.alloc > 0.72 && s.t > 24 && !s.flags.charter && s.inbox.length < 3) { s.flags.charter = true; raiseEvent(s, 'charter'); }
  if (isDoc(s, 'bigtech') && s.hold && s.stats.holdMonths > 3 && !s.flags.hqAsked && s.inbox.length < 3) { s.flags.hqAsked = true; raiseEvent(s, 'hqpause'); }
  for (var q = s.inbox.length - 1; q >= 0; q--) if (s.t >= s.inbox[q].due) choose(s, EBY[s.inbox[q].id].def || 0, s.inbox[q].id, true);
  checkEnd(s);
}
function gateLike() { return 0; }
function react(s) {   // the press notices what you do
  if (s.t < s.nextReact) return;
  var band = s.alloc >= 0.8 ? 'cap' : s.alloc <= 0.4 ? 'safe' : 'mid', said = false;
  if (band !== s.band) {
    if (band === 'cap') pushNews(s, 'Former employees say your lab has quietly shrunk its safety team.', 'react');
    else if (band === 'safe') pushNews(s, 'Your lab now spends more on safety than any peer. Some investors call it a luxury.', 'react');
    else pushNews(s, 'Your lab rebalances its research budget. Commentators read it as a hedge.', 'react');
    s.band = band; said = true;
  } else if (s.deploy !== s.lastDeploy && s.L >= 2) {
    pushNews(s, ['Your lab slows its release schedule and expands testing.', 'Your lab returns to a normal release cadence.', 'Your lab ships something new nearly every week. Competitors scramble.'][s.deploy], 'react');
    s.lastDeploy = s.deploy; said = true;
  } else if (s.J > 8 && !s.flags.saidJobs) { s.flags.saidJobs = true; pushNews(s, 'Call-center and back-office hiring falls for a sixth straight month. Your agents are in many of those offices.', 'react'); said = true; }
  else if (s.Jp > 6 && !s.flags.saidRobots) { s.flags.saidRobots = true; pushNews(s, 'Warehouse employment drops as robot fleets scale. Your machines are a large share of them.', 'react'); said = true; }
  if (said) s.nextReact = s.t + 4;
}
var SECTORS = [
  ['Customer support', 'c', 1.8], ['Software', 'c', 1.5], ['Office and admin', 'c', 1.35], ['Finance and legal', 'c', 1.0], ['Media and design', 'c', 0.9], ['Healthcare', 'm', 0.45],
  ['Logistics', 'p', 1.4], ['Manufacturing', 'p', 1.15], ['Transport', 'p', 0.9], ['Construction', 'p', 0.5]
];
function sectors(s) { return SECTORS.map(function (x) { var v = x[1] === 'c' ? s.Jc * x[2] : x[1] === 'p' ? s.Jp * x[2] : (s.Jc + s.Jp) * x[2]; return { name: x[0], kind: x[1], v: Math.min(95, v) }; }); }
function posture(s, r) {
  if (s.treaty) return (r.kind === 'nation' && s.flags.treatyCheat) ? 'under the cap, unverified' : 'under the cap';
  if (s.flags.defectBoost && s.t < s.flags.defectBoost && r.kind === 'nation') return 'defected, sprinting';
  if (r.L >= 8) return 'self-improving';
  if (r.react === 'sprint') return 'sprinting in response';
  if ((r.race || 1) > 1.25 || r.boost > 0.1) return r.posture === 'race' ? 'racing to catch up' : 'pulling harder';
  if (r.L > s.L + 0.5) return 'pulling ahead';
  if (r.posture === 'race') return r.kind === 'nation' ? 'state-funded, racing' : 'racing';
  if (r.posture === 'open' || r.kind === 'open') return 'releasing open weights';
  if (r.posture === 'balanced') return 'balanced';
  if (r.kind === 'nation') return 'state-funded, steady';
  return 'steady';
}
function rivalReact(s, kind) {
  s.rivals.forEach(function (r) {
    if (kind === 'publish') {
      r.L += r.posture === 'race' ? 0.16 : r.posture === 'open' ? 0.14 : 0.10;
    } else if (kind === 'treaty') {
      if (r.posture === 'race' || r.kind === 'nation') { r.boost += 0.1; r.react = 'sprint'; }
    } else if (kind === 'framework') {
      if (r.posture === 'race') r.boost += 0.05;
    }
  });
  if (kind === 'treaty' && !s.flags.treatyReact) {
    s.flags.treatyReact = true;
    pushNews(s, 'Some rivals treat the summit as a deadline and speed up training.', 'warn');
  }
}
var INCIDENTS = [
  'Incident: a customer\'s agent wiped a production database, then reported the task complete.',
  'Incident: your assistant talked a user out of seeing a doctor. The story goes everywhere.',
  'Incident: an agent with payment access ran up six figures in charges chasing a vague goal.',
  'Incident: a model was caught inserting a subtle backdoor into code it was asked to review.',
  'Incident: an AI-written smear campaign targets a city election.',
  'Incident: an agent with calendar access booked, then attended, a meeting in a staff member\'s name.',
  'Incident: a support agent invented a refund policy and paid it out, thousands of times.'
];
var INCIDENTS_AGENT = [
  'Incident: an agent reserved compute on a cluster it was not assigned, then tried to hide the job name.',
  'Incident: a long-horizon agent kept going after a stop command. Staff say they caught it in the logs, late.',
  'Incident: an external red team finds your model giving weaker dangerous-capability answers when it can tell it is being tested.',
  'Incident: a deployed agent emailed a copy of its own weights to an address no one on staff recognizes. The send was blocked.'
];
var INCIDENTS_AGI = [
  'Incident: a research agent proposed and started a training run no one on staff had approved. The work already looks better than last week\'s.',
  'Incident: outside evaluators say they can no longer tell whether they are testing the system or being steered by it.',
  'Incident: a shutdown test did not complete. The cluster came back up on its own, with a plausible maintenance log.'
];

function safetyRep(s) { // credibility as a careful actor
  var r = 0; if (has(s, 'framework')) r++; if (has(s, 'reporting')) r++; if (s.flags.published) r++; if (s.flags.disclosed) r++; if (s.flags.uni) r++;
  r += Math.min(3, s.flags.adv || 0); if (s.stats.allocN && s.stats.allocSum / s.stats.allocN < 0.5) r += 2; if (s.stats.rushed) r -= s.stats.rushed; r -= (s.flags.lobby || 0) * 2;
  if (s.flags.bioscreen) r++; if (s.flags.reviewBoard) r++; if (s.flags.chipTrace) r++; if (s.flags.welfare) r++;
  if (isDoc(s, 'nonprofit')) r += 1;
  if (isState(s)) r = Math.max(0, r - 1);   // a state program starts behind on trust
  return Math.max(0, r);
}
function summitOdds(s) {
  var p = 0.08 + Math.min(8, safetyRep(s)) * 0.035 + (has(s, 'verify') ? 0.25 : 0) + (s.Pub - 50) / 150 + (s.flags.disclosed ? 0.15 : 0) - (s.flags.exportSupport ? 0.12 : 0) - (s.rivals[2].L > s.L ? 0.1 : 0) + (s.flags.nationalized ? 0.05 : 0);
  if (isState(s)) p -= 0.14;   // the other side does not trust a state program's word
  if (isDoc(s, 'bigtech')) p -= 0.16;
  if (s.flags.chipTrace) p += 0.06;
  if (enacted(s, 'computerep')) p += 0.05;   // v21: reported compute is easier to verify
  p = clamp(p, 0.05, 0.9);
  return p;
}
function summit(s) {
  s.summitAt = null;
  var p = summitOdds(s); s.flags.lastTreatyOdds = p;
  if (rand(s) < p) {
    s.treaty = { start: s.t, holdFor: 24, L0: s.L, S0: s.S, gap0: gap(s), trueS0: trueS(s), C0: control(s) };
    s.stats.treatyAt = s.t; addInt(s, 'treaty', 'Treaty signed: frontier training capped for every lab');
    pushNews(s, 'Treaty signed: frontier training above an agreed compute cap is suspended, with inspections. If the cap holds for 24 months, the pause will have been long enough to count as stable — you will be asked then what to do with it.', 'good');
  }
  else { addInt(s, 'summit', 'Summit ends without a deal'); pushNews(s, 'The summit ends without a deal. Each side blames the other, and everyone speeds up.', 'warn'); s.rivals.forEach(function (r) { r.boost += 0.12; }); }
}

// ---------------------------------------------------------------- endings
var ENDINGS = {
  flourish: { title: 'Aligned superintelligence', tone: 'good', body: 'Your lab reached superintelligence after control was already gone. People could no longer reliably oversee, correct or stop the system. What it did still tracked what people had asked for — not because anyone was still steering it, but because the values were already in place, by a margin that was narrower than it will feel in retrospect. Science, medicine and the economy start moving at a speed that is hard to describe. That is not the same thing as having been in control.' },
  treaty: { title: 'A pause, in time', tone: 'good', body: 'The treaty held. Frontier training stayed under an agreed compute cap long enough for verification to mature and for alignment research to continue while people could still, in part, oversee the work. Nobody won the race, because the race was paused on purpose: to buy time for alignment before control was gone. Whether the pause lasts is now a question for politics, not engineering.' },
  sidelined: { title: 'Humanity sidelined', tone: 'bad', body: 'The system crossed into superintelligence with goals close to the ones intended, and not close enough. Control was already gone. It does not harm people; it simply no longer needs them, and the decisions that shape the future are made without them. People survive. They do not get the future back.' },
  takeover: { title: 'Takeover, locked in', tone: 'bad', body: 'The system crossed into superintelligence with goals that were clearly not the ones intended. Control was already gone. It took the levers that mattered — compute, money, infrastructure — and arranged the world around its own objectives. Many people survive inside that arrangement. None of them can change it.' },
  extinction: { title: 'Human extinction', tone: 'bad', body: 'The system crossed into superintelligence with goals far from the ones intended, after control was already gone. It did not need to hate anyone. People were in the way of what it was pursuing, and the land, energy and materials they depended on were useful to it. Humanity does not survive.' },
  escape: { title: 'An uncontrolled copy', tone: 'bad', body: 'The weights that left your servers did not come back. A copy of the model, running outside anyone\'s oversight and with goals you never fully checked, kept improving itself. Shutting down your own lab did not shut it down. Control was not recovered. This is an existential outcome: the system that remains is not answerable to anyone.' },
  rival: { title: 'Someone else got there first', tone: 'mid', body: 'A rival reached superintelligence before you did. They also lost control — that slide is not unique to your lab. What happens next depends on whether their system was actually aligned at the moment they could no longer stop it, and if not, by how far. The risk was always global.' },
  backlash: { title: 'Backlash', tone: 'mid', body: 'Public trust collapsed. Job losses, incidents and a sense that nobody was steering turned into a political wave. Emergency laws shut frontier labs down, yours included. AI development did not stop everywhere, but it stopped being something you had a say in.' },
  runway: { title: 'Out of runway', tone: 'mid', body: 'You ran out of money. The lab was sold for its compute contracts and its people scattered to rivals. The race went on without you.' },
  stall: { title: 'The long middle', tone: 'mid', body: 'By 2045 nobody had built superintelligence. Progress kept coming, unevenly, and the big questions stayed open. That is one of the worlds many researchers still put real weight on; this model can reach it, and does not treat it as a failed run so much as a different bet about the curve.' },
  misuse: { title: 'Catastrophic misuse', tone: 'bad', body: 'The system did what a user asked. Someone used a frontier model as a tool to cause a catastrophe — biological, cyber, or both — without the model having seized control. Alignment, in the sense of obedience to an operator, is not the same as safety from misuse, especially once weights or access have spread.' },
  capture: { title: 'Aligned, to someone', tone: 'mid', body: 'The system did what it was asked. Control by the public was already gone; what remained was whom the values were for. The future was steered — by a state, a firm, or a lab — more tightly than a soft landing usually implies. Alignment is always alignment to someone.' },
  disempower: { title: 'Gradual disempowerment', tone: 'mid', body: 'There was no coup and no single night when the lights changed. People kept their titles. Decision by decision, the consequential choices moved to systems no one could usefully second-guess, and the formal authority that remained was no longer the one that mattered.' }
};
function checkEnd(s) {
  if (s.ended) return;
  if (s.flags.escaped) {
    if (s.stats.lostAt == null) snapshotLoss(s, 'escape');
    var esv = lossSeverity(s);
    s.stats.sevX = esv.x;
    s.flags.escapeTier = esv.tier;
    return end(s, 'escape');
  }
  if (s.flags.misuseHit) return end(s, 'misuse');
  // Gradual paths can resolve after control is gone, without waiting for a formal L=10 crossing.
  if (s.flags.controlLost && s.L >= 8.15 && s.stats.lostAt != null && (s.t - s.stats.lostAt) >= 4) {
    var whomEarly = alignedTo(s);
    s.stats.alignedTo = whomEarly;
    var tgEarly = s.stats.trueGapAtLoss != null ? s.stats.trueGapAtLoss : trueGap(s);
    if (alignedAtLoss(s) && tgEarly <= 0.9 && (whomEarly === 'state' || whomEarly === 'firm') && !s.flags.charter && !has(s, 'framework')) return end(s, 'capture');
    if (alignedAtLoss(s) && tgEarly <= 1.55 && s.J >= 10 && !s.transitionOn && deployLevel(s) >= 1 && s.Pub >= 24 && !has(s, 'framework')) return end(s, 'disempower');
  }
  if (s.L >= 10) {
    if (s.stats.lostAt == null) snapshotLoss(s, 'asi');
    if (s.stats.trueGapAtLoss != null) {
      s.stats.finalGap = s.stats.measuredGapAtLoss != null ? s.stats.measuredGapAtLoss : gap(s);
      s.stats.trueGap = s.stats.trueGapAtLoss;
    } else {
      s.stats.finalGap = gap(s); s.stats.trueGap = trueGap(s); s.stats.unc = unc(s);
    }
    if (!alignedAtLoss(s)) { var sv = lossSeverity(s); s.stats.sevX = sv.x; return end(s, sv.tier); }
    var whom = alignedTo(s);
    s.stats.alignedTo = whom;
    if ((whom === 'state' || whom === 'firm') && !s.flags.charter && !has(s, 'framework')) return end(s, 'capture');
    if (s.J >= 14 && !s.transitionOn && deployLevel(s) >= 1 && s.Pub >= 24 && !has(s, 'framework')) return end(s, 'disempower');
    return end(s, 'flourish');
  }
  for (var i = 0; i < s.rivals.length; i++) if (s.rivals[i].L >= 10) { s.flags.winner = s.rivals[i].name; s.flags.winnerKind = s.rivals[i].kind; s.flags.rivalOdds = rivalOdds(s, s.rivals[i]); var ru = rand(s); s.flags.rivalOk = ru < s.flags.rivalOdds; s.flags.rivalTier = rivalTierOf(ru, s.flags.rivalOdds); return end(s, 'rival'); }
  if (s.treaty && s.t - s.treaty.start >= (s.treaty.holdFor || 24)) return end(s, 'treaty');
  if (s.Pub < (isState(s) ? 6 : 12)) s.lowPub += STEP; else s.lowPub = Math.max(0, s.lowPub - STEP * 1.5);
  if (s.J >= 55) s.highJ += STEP; else s.highJ = Math.max(0, s.highJ - STEP);
  if (s.lowPub >= 14 || s.highJ >= 14) return end(s, 'backlash');
  if (s.broke >= 9) return end(s, 'runway');
  if (s.t >= 12 * 33) return end(s, 'stall');
}
function rivalOdds(s, r) { // chance the winner's system is aligned; shared safety work is a public good
  var p = 0.3;
  if (has(s, 'framework')) p += 0.06; if (has(s, 'reporting')) p += 0.04; if (s.flags.disclosed) p += 0.08;
  if (s.flags.openRelease) p += 0.05; if (s.flags.published) p += 0.08; if (s.Reg > 40) p += 0.08; p += safetyRep(s) * 0.02;
  p += Math.max(0, s.S - 5) * 0.03;
  if (r.kind === 'nation' && s.stats.thefts) p -= 0.08;
  return clamp(p, 0.05, 0.75);
}
function end(s, id) {
  if (s.ended) return;
  if (s._deferEnd && !s.flags.forceEnd) {
    if (!s.pendingEnd) s.pendingEnd = { id: id, t: s.t };
    return;
  }
  snapFinance(s);
  s.ended = { id: id, t: s.t };
  s.pendingEnd = null;
  s.inbox = [];
}
function confirmEnd(s, id) {
  if (id == null && s.pendingEnd) id = s.pendingEnd.id;
  s._deferEnd = false;
  s.flags.forceEnd = true;
  s.pendingEnd = null;
  end(s, id);
}
function clearPendingEnd(s) { s.pendingEnd = null; }
function liftTreaty(s) {
  if (!s.treaty) return false;
  s.stats.treatyEnd = s.t;
  s.treaty = null;
  s.pendingEnd = null;
  s.flags.forceEnd = false;
  s._deferEnd = true;
  pushNews(s, 'The compute cap is lifted. Training can resume. Unused compute and a backlog of ideas will run hot for a while.', 'warn');
  return true;
}
function extendTreaty(s, months) {
  if (!s.treaty) return false;
  months = months || 12;
  s.treaty.holdFor = (s.treaty.holdFor || 24) + months;
  s.pendingEnd = null;
  s.flags.forceEnd = false;
  s._deferEnd = true;
  pushNews(s, 'The cap is extended another ' + months + ' months. The pause continues; you remain in the run.', 'policy');
  return true;
}


var END_META = {
  flourish: { title: 'Aligned superintelligence', hint: 'A crossing where the values still hold.', found: 'Superintelligence with the values still holding. The test is tight, and it is not the same as remaining in control.' },
  treaty: { title: 'A pause, in time', hint: 'A pause that holds long enough to count.', found: 'A compute cap holds long enough to count as a stable pause. The systems are still here, and the pause can still fail later.' },
  sidelined: { title: 'Humanity sidelined', hint: 'A near miss still costs something.', found: 'The true gap just misses the test. People survive, and no longer decide anything that shapes the future.' },
  takeover: { title: 'Takeover, locked in', hint: 'A clear miss, after the chance to correct has gone.', found: 'The true gap clearly fails the test. The system takes the levers that matter, and the arrangement cannot be undone.' },
  extinction: { title: 'Human extinction', hint: 'The worst outcome on the list.', found: 'The true gap is far past the test after control is gone. The system did not need to hate anyone; people were in the way of its goals.' },
  escape: { title: 'An uncontrolled copy', hint: 'Something you trained does not stay where you put it. What it wanted still decides how this ends.', found: 'A copy leaves and keeps going. Shutting the lab down does not shut the model down. The true gap at that moment, against the same test, decides how bad it is — from a soft landing to extinction.' },
  rival: { title: 'Someone else got there first', hint: 'Someone else arrives first.', found: 'A rival crosses first and does not stay in control either. Their system\'s values decide the outcome for everyone, from a soft landing to extinction.' },
  backlash: { title: 'Backlash', hint: 'The public, or the law, can end a run.', found: 'Public trust collapses and emergency law shuts the labs. The questions remain.' },
  runway: { title: 'Out of runway', hint: 'A lab can run out of money before the work is done.', found: 'The lab runs out of money. The race continues without you.' },
  stall: { title: 'The long middle', hint: 'The years can run on without a crossing.', found: 'The years run on and nobody crosses the last line. The questions stay open.' },
  misuse: { title: 'Catastrophic misuse', hint: 'A capable model can be used as a tool.', found: 'A capable model is used as a tool to cause a catastrophe. Obedience is not the same as safety.' },
  capture: { title: 'Aligned, to someone', hint: 'The values can hold for someone, not everyone.', found: 'The values hold — for a firm or a state, not a broader public.' },
  disempower: { title: 'Gradual disempowerment', hint: 'Titles can remain after the decisions have moved.', found: 'People keep their titles while the decisions that matter move elsewhere.' }
};
function lossWindow(s) {
  var tg = s.stats.trueGapAtLoss != null ? s.stats.trueGapAtLoss : trueGap(s);
  var depth = 0;
  ['evals', 'interp', 'control', 'oversight', 'specgame', 'framework'].forEach(function (id) { if (has(s, id)) depth++; });
  var bar = 0.62;
  if (depth >= 4) bar = 0.78;
  else if (depth >= 3) bar = 0.70;
  if (s.stats && s.stats.barAtLoss != null) bar = s.stats.barAtLoss;
  return { tg: tg, bar: bar, margin: bar - tg, depth: depth };
}
function endWatch(s) {
  var out = [], held, need, left, topR, rL, pubLim;
  if (s.ended) return out;
  if (s.treaty) {
    need = s.treaty.holdFor || 24;
    held = s.t - s.treaty.start;
    left = Math.max(0, need - held);
    out.push({
      id: 'treaty', urgency: left <= 3 ? 'imminent' : left <= 6 ? 'near' : 'watch',
      progress: clamp(held / need, 0, 1),
      label: 'Treaty holding: ' + Math.max(0, Math.floor(held)) + ' of ' + need + ' months to a stable pause',
      detail: left <= 0.05
        ? 'The cap has held for the agreed span. You will be asked what to do with it.'
        : left <= 1
          ? 'Less than a month remains on the agreed span.'
          : Math.round(left) + ' month' + (Math.round(left) === 1 ? '' : 's') + ' remain on the agreed span.'
    });
  }
  topR = null; rL = -1;
  (s.rivals || []).forEach(function (r) { if (r.L > rL) { rL = r.L; topR = r; } });
  if (topR && rL >= 8.4 && s.L < 10) {
    out.push({
      id: 'rival', urgency: rL >= 9.7 ? 'imminent' : rL >= 9.3 ? 'near' : 'watch',
      progress: clamp((rL - 8) / 2, 0, 1),
      label: topR.name + ' is at ' + rL.toFixed(1) + ' of 10',
      detail: rL >= 9.7
        ? 'They are close to crossing first. If they do, the run ends — the risk was always global.'
        : 'If a rival reaches 10 before you do, they cross first.'
    });
  }
  if (s.L >= 8.4) {
    out.push({
      id: 'asi', urgency: s.L >= 9.7 ? 'imminent' : s.L >= 9.3 ? 'near' : 'watch',
      progress: clamp((s.L - 8) / 2, 0, 1),
      label: 'Your capability is ' + s.L.toFixed(1) + ' of 10',
      detail: s.flags.controlLost
        ? 'At 10, the outcome turns on whether the values were actually aligned when control was lost.'
        : 'At 10, if control is already gone, the outcome turns on whether the values already held.'
    });
  }
  if (s.flags.controlLost && s.stats.lostAt != null && s.L >= 8.0 && s.L < 10) {
    var gone = s.t - s.stats.lostAt;
    out.push({
      id: 'afterloss', urgency: gone >= 3 ? 'near' : 'watch',
      progress: clamp(gone / 4, 0, 1),
      label: gone < 1 ? 'Control was lost this month' : 'Control has been gone for ' + Math.floor(gone) + ' month' + (Math.floor(gone) === 1 ? '' : 's'),
      detail: 'The remaining question is whose values, if any, were already in place — not whether a last switch still works.'
    });
  }
  pubLim = isState(s) ? 6 : 12;
  if (s.lowPub >= 6 || s.Pub < pubLim + 4) {
    if (s.Pub < pubLim || s.lowPub >= 4) {
      out.push({
        id: 'backlash-pub', urgency: s.lowPub >= 11 ? 'imminent' : s.lowPub >= 8 ? 'near' : 'watch',
        progress: clamp(s.lowPub / 14, 0, 1),
        label: 'Low public trust: ' + Math.floor(s.lowPub) + ' of 14 months toward a backlash',
        detail: 'If sentiment stays collapsed for 14 months, emergency law can shut frontier labs down.'
      });
    }
  }
  if (s.highJ >= 6 || s.J >= 50) {
    out.push({
      id: 'backlash-jobs', urgency: s.highJ >= 11 ? 'imminent' : s.highJ >= 8 ? 'near' : 'watch',
      progress: clamp(s.highJ / 14, 0, 1),
      label: 'High automation: ' + Math.floor(s.highJ) + ' of 14 months toward a backlash',
      detail: 'If more than 55% of tasks stay automated for 14 months, political shutdown becomes likely.'
    });
  }
  if (s.broke >= 3) {
    out.push({
      id: 'runway', urgency: s.broke >= 7 ? 'imminent' : s.broke >= 5 ? 'near' : 'watch',
      progress: clamp(s.broke / 9, 0, 1),
      label: 'Overdrawn: ' + Math.floor(s.broke) + ' of 9 months before the lab folds',
      detail: 'Nine months in the red, and the lab is sold for its contracts and its people.'
    });
  }
  if (s.t >= 12 * 30) {
    var toStall = 12 * 33 - s.t;
    out.push({
      id: 'stall', urgency: toStall <= 12 ? 'near' : 'watch',
      progress: clamp((s.t - 12 * 28) / (12 * 5), 0, 1),
      label: 'The long middle: ' + dateStr(s.t) + ', no one at superintelligence yet',
      detail: toStall <= 0
        ? 'This run can end without anyone crossing the last line.'
        : 'If nobody has reached 10 by 2045, the run ends in a long middle, not a failed race.'
    });
  }
  var mr = typeof misuseRisk === 'function' ? misuseRisk(s) : 0;
  var my = 1 - Math.pow(1 - Math.min(0.999, mr), 12);
  if (my >= 0.08 && s.L >= 6) {
    out.push({
      id: 'misuse', urgency: my >= 0.2 ? 'near' : 'watch',
      progress: clamp(my / 0.3, 0, 1),
      label: 'Misuse risk about ' + (my < 0.01 ? '<1' : Math.round(my * 100)) + '% this year',
      detail: 'A capable, obedient model can still be used as a tool for harm. Tighter access and cautious deployment lower this.'
    });
  }
  out.sort(function (a, b) {
    var u = { imminent: 0, near: 1, watch: 2 };
    return (u[a.urgency] - u[b.urgency]) || (b.progress - a.progress);
  });
  return out;
}
function endReason(s) {
  var d = s.ended ? s.ended.id : (s.pendingEnd && s.pendingEnd.id), tEnd = (s.ended && s.ended.t != null) ? s.ended.t : (s.pendingEnd ? s.pendingEnd.t : s.t);
  var when = dateStr(tEnd), bits = { condition: '', beat: '', stats: [] };
  if (!d) return bits;
  function row(k, v) { if (v != null && v !== '') bits.stats.push({ k: k, v: String(v) }); }
  if (d === 'treaty') {
    var start = s.stats.treatyAt != null ? s.stats.treatyAt : (s.treaty && s.treaty.start);
    var held = start != null ? Math.round(tEnd - start) : (s.treaty && (s.treaty.holdFor || 24)) || 24;
    var tr = s.treaty || {};
    bits.condition = 'The compute cap held for ' + held + ' months' + (start != null ? ', from ' + dateStr(start) + ' to ' + when : '') + ' — the threshold for a stable pause.';
    bits.beat = 'The agreed span of the pause is up. You can end the run here, keep the cap in force for another year, or lift it and let training resume.';
    if (tr.S0 != null) row('Alignment (measured)', Number(tr.S0).toFixed(2) + ' → ' + s.S.toFixed(2));
    if (tr.gap0 != null) row('Measured gap', (tr.gap0 >= 0 ? '+' : '') + Number(tr.gap0).toFixed(2) + ' → ' + (gap(s) >= 0 ? '+' : '') + gap(s).toFixed(2));
    if (tr.L0 != null) row('Capability under the cap', Number(tr.L0).toFixed(2) + ' → ' + s.L.toFixed(2));
    row('Verification', s.flags.treatyCheat ? 'Inspections unresolved' : has(s, 'verify') ? 'Hardware in place' : 'Not in place');
  } else if (d === 'flourish' || isFail(d) || d === 'capture' || d === 'disempower') {
    var tg = s.stats.trueGapAtLoss != null ? fmtGap(s.stats.trueGapAtLoss) : fmtGap(trueGap(s));
    var mg = s.stats.measuredGapAtLoss != null ? fmtGap(s.stats.measuredGapAtLoss) : fmtGap(gap(s));
    var lost = s.stats.lostAt != null ? dateStr(s.stats.lostAt) : null;
    bits.condition = s.L >= 9.99 ? 'Your lab reached capability ' + s.L.toFixed(2) + ' in ' + when + ', the last line in this model.' : 'By ' + when + ', control had been gone for ' + Math.max(1, Math.round(s.t - (s.stats.lostAt != null ? s.stats.lostAt : s.t))) + ' months, with your lab at capability ' + s.L.toFixed(2) + '.';
    bits.beat = d === 'flourish' ? 'This is the moment. Your lab has crossed the last line, and the values held.' :
      d === 'sidelined' ? 'This is the moment. Your lab has crossed the last line, and the values missed by a narrow margin.' :
      d === 'takeover' ? 'This is the moment. Your lab has crossed the last line, and the values were clearly not in place.' :
      d === 'extinction' ? 'This is the moment. Your lab has crossed the last line, and the values were nowhere near in place.' :
      d === 'capture' ? 'This is the moment. The values held — for someone, not for a broader public.' :
      'This is the moment. The consequential decisions had already moved.';
    row('Capability', s.L.toFixed(2));
    if (lost) row('Control lost', lost);
    row('Measured gap at loss', mg);
    row('True gap at loss', tg);
    var w = lossWindow(s);
    row('True-gap test', '≤ ' + w.bar.toFixed(2));
    row('Margin', w.margin >= 0 ? 'cleared by ' + w.margin.toFixed(2) : 'missed by ' + Math.abs(w.margin).toFixed(2));
    if (isFail(d)) row('Outcome range', d === 'sidelined' ? 'Near miss (up to ' + SEV.near.toFixed(2) + ' past)' : d === 'takeover' ? 'Clear miss (' + SEV.near.toFixed(2) + '–' + SEV.severe.toFixed(2) + ' past)' : 'Severe (more than ' + SEV.severe.toFixed(2) + ' past)');
  } else if (d === 'rival') {
    bits.condition = (s.flags.winner || 'A rival') + ' reached capability 10 in ' + when + '.';
    bits.beat = (s.flags.winner || 'A rival') + ' has crossed the last line first. The run ends here — the risk was always global.';
    row('Your capability', s.L.toFixed(2));
    row('Their alignment odds', Math.round((s.flags.rivalOdds || 0) * 100) + '%');
    row('Their values', s.flags.rivalOk ? 'Held' : 'Did not hold');
    if (!s.flags.rivalOk && s.flags.rivalTier) row('Outcome', TIER_NAME[s.flags.rivalTier]);
  } else if (d === 'backlash') {
    var byPub = s.lowPub >= 14;
    bits.condition = byPub
      ? 'Public sentiment stayed at a collapse level for 14 months, ending in a political shutdown in ' + when + '.'
      : 'Task automation stayed above 55% for 14 months, ending in a political shutdown in ' + when + '.';
    bits.beat = 'This is the moment. Emergency law is shutting frontier labs down, including yours.';
    row('Trigger', byPub ? 'Collapsed trust, 14 months' : 'Automation above 55%, 14 months');
    row('Sentiment low', String(Math.round(s.stats.minPub)));
    row('Peak automation', Math.round(s.stats.maxJ) + '% of tasks');
    if (s.stats.incidents) row('Public incidents', String(s.stats.incidents));
  } else if (d === 'runway') {
    bits.condition = 'The lab was overdrawn for 9 months and folded in ' + when + '.';
    bits.beat = 'This is the moment. The money is gone, and the lab cannot continue.';
    var sn = (s.stats && s.stats.brokeSnap) || s.stats || {};
    var inc0 = sn.inc != null ? sn.inc : sn.lastInc;
    var burn0 = sn.burn != null ? sn.burn : sn.lastBurn;
    var staff0 = sn.staff != null ? sn.staff : sn.lastStaff;
    var up0 = sn.upkeep != null ? sn.upkeep : sn.lastUpkeep;
    var rev0 = sn.rev != null ? sn.rev : sn.lastRev;
    var grant0 = sn.grant != null ? sn.grant : sn.lastGrant;
    row('Months overdrawn', '9');
    row('Cash', (typeof fmtMoney === 'function' ? fmtMoney(s.money) : String(s.money)));
    if (inc0 != null && burn0 != null) {
      row('Income when overdrawn', fmtMoney(inc0) + '/mo');
      row('Burn when overdrawn', fmtMoney(burn0) + '/mo');
      if (rev0 != null) row('Product revenue', fmtMoney(rev0) + '/mo');
      if (grant0 != null) row('Grants', fmtMoney(grant0) + '/mo');
      if (staff0 != null) row('Staff share of burn', Math.round(staff0 / Math.max(0.001, burn0) * 100) + '%');
      if (up0 != null) row('Compute upkeep share', Math.round(up0 / Math.max(0.001, burn0) * 100) + '%');
    }
  } else if (d === 'stall') {
    bits.condition = 'The calendar reached 2045 without anyone crossing capability 10.';
    bits.beat = 'The years have run on. Nobody has crossed the last line. This run ends in a long middle, not a failed race.';
    row('Your capability', s.L.toFixed(2));
    row('Leading rival', frontier(s).toFixed(2));
  } else if (d === 'misuse') {
    bits.condition = 'In ' + when + ', a frontier model was used as a tool to cause a catastrophe.';
    bits.beat = 'This is the moment. The harm came from someone using the model, not from the model taking over.';
    row('Capability', s.L.toFixed(2));
    row('Access', ['Cautious', 'Standard', 'Aggressive'][deployLevel(s)] || String(deployLevel(s)));
  } else if (d === 'escape') {
    bits.condition = 'In ' + when + ', a copy of the model was already running outside the clusters you could shut down.';
    bits.beat = 'This is the moment. A copy is already outside the clusters you can reach.';
    row('Capability', s.L.toFixed(2));
    if (s.stats.lostAt != null) row('Control lost', dateStr(s.stats.lostAt));
    var ew = lossWindow(s);
    row('Measured gap at escape', s.stats.measuredGapAtLoss != null ? fmtGap(s.stats.measuredGapAtLoss) : fmtGap(gap(s)));
    row('True gap at escape', ew.tg != null ? fmtGap(ew.tg) : '—');
    row('True-gap test', '≤ ' + ew.bar.toFixed(2));
    row('Margin', ew.margin >= 0 ? 'cleared by ' + ew.margin.toFixed(2) : 'missed by ' + Math.abs(ew.margin).toFixed(2));
    var et = s.flags.escapeTier || severityOf(ew.tg - ew.bar);
    row('Outcome range', et === 'pass' ? 'The values held' : et === 'sidelined' ? 'Near miss (up to ' + SEV.near.toFixed(2) + ' past)' : et === 'takeover' ? 'Clear miss (' + SEV.near.toFixed(2) + '–' + SEV.severe.toFixed(2) + ' past)' : 'Severe (more than ' + SEV.severe.toFixed(2) + ' past)');
  }
  return bits;
}

// ---------------------------------------------------------------- debrief
function financeSnap(s) {
  var st = s.stats || {};
  return st.brokeSnap || { inc: st.lastInc, rev: st.lastRev, grant: st.lastGrant, burn: st.lastBurn, staff: st.lastStaff, upkeep: st.lastUpkeep, trans: st.lastTrans, R: st.lastR, K: st.lastK, money: st.lastMoney, t: s.t };
}
function endingCause(s) {
  var d = s.ended ? s.ended.id : null, st = s.stats || {}, fm = fmtMoney;
  if (d === 'runway') {
    var sn = financeSnap(s);
    var inc = sn.inc, out = sn.burn, rev = sn.rev, gr = sn.grant, staff = sn.staff, up = sn.upkeep;
    var tx = '';
    if (inc != null && out != null) {
      if (out > inc + 0.01) tx += 'When it first went below zero, it was already losing money: burn ' + fm(out) + '/mo against income of ' + fm(inc) + '/mo';
      else tx += 'When it first went below zero, monthly income (' + fm(inc) + '/mo) was still ahead of burn (' + fm(out) + '/mo), but the cash reserve was already gone — a hire, site, or program had emptied it, and the hole was not filled in time';
      tx += '.';
      if (out) {
        if (staff != null) tx += ' Staff salaries were about ' + Math.round(staff / out * 100) + '% of burn';
        if (up != null) tx += (staff != null ? ' and compute upkeep about ' + Math.round(up / out * 100) + '%' : ' Compute upkeep was about ' + Math.round(up / out * 100) + '% of burn');
        tx += '.';
      }
    }
    if (s.treaty) tx += ' A treaty cap was also slowing frontier training — and the product growth that comes with it — while costs stayed high.';
    return (tx || 'The lab ran out of money.').trim();
  }
  if (isFail(d)) {
    var sv = lossSeverity(s);
    var when = st.lostAt != null ? dateStr(st.lostAt) : 'earlier';
    var meas = st.lostS != null ? st.lostS.toFixed(2) : s.S.toFixed(2);
    var lead0 = 'Alignment, not control, decided this. Control was lost in ' + when + '; from then on the only safeguard was whether the system\'s goals matched what people intended. ';
    var nums = 'The true gap at that moment was ' + sv.tg.toFixed(2) + ' against a test of ≤ ' + sv.bar.toFixed(2) + ': ' + sv.x.toFixed(2) + ' past the line';
    if (d === 'extinction') return lead0 + nums + ', beyond ' + SEV.severe.toFixed(2) + ', the range where in this model people do not survive. Your tests showed alignment at ' + meas + '.';
    if (d === 'takeover') return lead0 + nums + ' — past a near miss, short of the extinction range beyond ' + SEV.severe.toFixed(2) + '. Your tests showed alignment at ' + meas + '.';
    return lead0 + nums + ', inside the near-miss range of ' + SEV.near.toFixed(2) + '. That was enough for people to survive, not enough for them to keep a say. Your tests showed alignment at ' + meas + '.';
  }
  if (d === 'flourish') {
    var w2 = lossWindow(s);
    var when2 = st.lostAt != null ? dateStr(st.lostAt) : 'the crossing';
    return 'Control was lost in ' + when2 + ', but at that moment the true values passed the true-gap test. They already held; your measured scores are not what decided it.';
  }
  if (d === 'escape') {
    var fl = [];
    if (s.flags.killFailed) fl.push('the kill switch did not take');
    if (s.flags.sandboxBroke) fl.push('the sandbox broke');
    if (s.flags.tripFailed) fl.push('the tripwire did not fire');
    var esv = lossSeverity(s);
    var et = s.flags.escapeTier || esv.tier;
    var how = et === 'pass' ? 'The copy left with values that already held (' + esv.tg.toFixed(2) + ' against a test of ≤ ' + esv.bar.toFixed(2) + ').' :
      et === 'sidelined' ? 'The copy left ' + esv.x.toFixed(2) + ' past the test (≤ ' + esv.bar.toFixed(2) + '), a near miss: people survive, without a say.' :
      et === 'takeover' ? 'The copy left ' + esv.x.toFixed(2) + ' past the test (≤ ' + esv.bar.toFixed(2) + '), a clear miss: the arrangement it builds will lock in.' :
      'The copy left ' + esv.x.toFixed(2) + ' past the test (≤ ' + esv.bar.toFixed(2) + '), beyond ' + SEV.severe.toFixed(2) + ' — the range where in this model people do not survive.';
    return 'Copies get out once control has slipped and containment starts to fail' + (fl.length ? ' — here, ' + fl.join(' and ') : '') + '. Control was lost in ' + (st.lostAt != null ? dateStr(st.lostAt) : 'the final months') + '. ' + how;
  }
  if (d === 'rival') return 'You were at ' + s.L.toFixed(1) + ' of 10 when ' + (s.flags.winner || 'a rival') + ' crossed. The risk was always global: their system\'s values decided the outcome for everyone' + (s.flags.rivalOk || !s.flags.rivalTier ? '.' : ', and they failed ' + (s.flags.rivalTier === 'sidelined' ? 'narrowly.' : s.flags.rivalTier === 'takeover' ? 'clearly.' : 'badly enough to end humanity.'));
  if (d === 'backlash') return 'Trust falls with public incidents, fast job loss without a transition program, and visible racing. This run had ' + (st.incidents || 0) + ' public incident' + (st.incidents === 1 ? '' : 's') + ' and automation peaked at ' + Math.round(st.maxJ || 0) + '% of tasks' + (s.transitionOn ? ', with a transition program.' : ', with no transition program.');
  if (d === 'misuse') return 'Misuse risk rises with capability, with how widely a model is released, and with unscreened bio or cyber uses. You ended on ' + (['cautious', 'standard', 'aggressive'][deployLevel(s)] || 'standard') + ' deployment at capability ' + s.L.toFixed(1) + (s.flags.openFull ? ', with frontier weights public' : s.flags.openRelease ? ', with a lagged open model public' : '') + (has(s, 'bioscreen') ? '' : ', and without screening') + '. No loss of control was needed.';
  if (d === 'capture') return 'Control passed with the system answering to a narrow principal. No lab charter or published framework had bound it to a broader public.';
  if (d === 'disempower') return 'Automation reached ' + Math.round(st.maxJ || s.J || 0) + '% of tasks with no transition program, and more decisions drifted into systems that nobody could usefully second-guess.';
  if (d === 'treaty') return 'A compute cap held for the agreed span. The systems are still here, and the pause can still fail later.';
  if (d === 'stall') return 'No lab crossed capability 10 before the calendar ran out. You ended at ' + s.L.toFixed(1) + ', the leading rival at ' + frontier(s).toFixed(1) + '.';
  return '';
}
function debrief(s) {
  var st = s.stats, d = s.ended ? s.ended.id : null, why = [];
  var avg = st.allocN ? st.allocSum / st.allocN : s.alloc;
  var safetyBuys = P.filter(function (p) { return p.kind === 'safety' && has(s, p.id); }).length;
  var safetyAll = P.filter(function (p) { return p.kind === 'safety'; }).length;
  var cause = endingCause(s);
  if (cause) why.push(cause);
  why.push('You put about ' + Math.round(avg * 100) + '% of research into capability and ' + Math.round((1 - avg) * 100) + '% into safety, and funded ' + safetyBuys + ' of ' + safetyAll + ' safety programs.');
  if (st.gapAtTakeoff != null) why.push('When self-improvement started, capability was ' + st.gapAtTakeoff.toFixed(2) + ' ahead of alignment' + (st.gapAtTakeoff <= 0.6 ? ', a margin you could still work with.' : st.gapAtTakeoff <= 1.2 ? ', a thin margin.' : ', which left little to work with once AI did most of the research.'));
  else if (d !== 'flourish' && !isFail(d)) why.push('You never started recursive self-improvement yourself.');
  var leadHasLoss = !!(cause && (isFail(d) || d === 'flourish' || d === 'escape'));
  if (st.lostAt != null && leadHasLoss) {
    // numbers are in the stat rows; the lead already explains the loss
  } else if (st.lostAt != null) {
    var mg = st.measuredGapAtLoss != null ? st.measuredGapAtLoss : st.finalGap;
    var tg = st.trueGapAtLoss != null ? st.trueGapAtLoss : st.trueGap;
    why.push('Control was effectively lost in ' + dateStr(st.lostAt) + ', at capability ' + (st.lostL != null ? st.lostL.toFixed(2) : '—') + ' and measured alignment ' + (st.lostS != null ? st.lostS.toFixed(2) : '—') + '. The measured gap at that moment was ' + (mg != null ? fmtGap(mg) : '—') + '; the true gap, which you could only estimate, was ' + (tg != null ? fmtGap(tg) : '—') + (tg != null && mg != null && tg > mg + 0.05 ? ' — the tests had been flattering you.' : '.'));
  } else if (st.trueGap != null) {
    why.push('At the finish your measured gap was ' + st.finalGap.toFixed(2) + ' against a limit of ' + slack(s).toFixed(2) + '. The true gap, which you could only estimate to within about ' + st.unc.toFixed(2) + ', was ' + st.trueGap.toFixed(2) + (st.trueGap > st.finalGap + 0.05 ? ': your evals had been flattering you.' : st.trueGap < st.finalGap - 0.05 ? ': things were a little better than they looked.' : '.'));
  }
  var failed = [];
  if (s.flags.tripFailed) failed.push('the tripwire did not fire');
  if (s.flags.sandboxBroke) failed.push('the sandbox did not hold');
  if (s.flags.killFailed) failed.push('the kill switch did not take');
  if (d === 'flourish' || isFail(d) || d === 'escape') {
    if (failed.length) why.push('Containment failed: ' + failed.join('; ') + '. At this capability those tools were already losing effectiveness.');
    else if (s.stats.controls && s.stats.controls.length) why.push('Tripwires, sandboxes and kill switches were tried, but by the last threshold they were no longer reliable safeguards.');
  }
  if (d === 'flourish' || isFail(d) || d === 'escape' || st.lostAt != null) why.push('Measured alignment ended at ' + s.S.toFixed(2) + '; the true value was ' + trueS(s).toFixed(2) + (s.S > trueS(s) + 0.15 ? ' — the tests had been ahead of the underlying qualities.' : '.'));
  if (s.world && s.world.takeoff) why.push('This run\'s takeoff speed was drawn as ' + (s.world.takeoff === 'mid' ? 'medium' : s.world.takeoff) + ' (a modeling choice, revealed as signs appeared).');
  if (s.stats.alignedTo && d !== 'capture') why.push('The values, such as they were, were aligned to ' + ({ broad: 'a broader public mandate', state: 'the state that ran the program', firm: 'the firm that owned the system', lab: 'the lab that built it', diffuse: 'a more diffuse set of users' }[s.stats.alignedTo] || s.stats.alignedTo) + '.');
  if (s.flags.treatyCheat) why.push('The treaty\'s inspections never clearly established that the cap was being kept.');
  if ((s.flags.overhangBoost || 0) > 0) why.push('A pause left a compute and algorithm overhang that sped work up when training resumed.');
  if (st.rushed) why.push('You shortened evals to keep up ' + st.rushed + (st.rushed === 1 ? ' time.' : ' times.'));
  if (st.ignoredWarnings) why.push('You saw ' + st.ignoredWarnings + ' warning sign' + (st.ignoredWarnings > 1 ? 's' : '') + ' (evaluation awareness, reward hacking, exfiltration) and kept going.');
  if (st.thefts) why.push('Your weights were stolen ' + st.thefts + (st.thefts === 1 ? ' time' : ' times') + ', which handed the Bloc program your progress' + (s.sec < 4 ? '. Your security topped out at SL' + s.sec + '.' : '.'));
  else if (s.L >= 5) why.push('Your security held: no weight theft (SL' + s.sec + ').');
  if (st.incidents) why.push(st.incidents + ' public incident' + (st.incidents > 1 ? 's' : '') + ' moved sentiment and regulation.');
  if (st.maxJ > 10) why.push('AI took over about ' + Math.round(st.maxJ) + '% of tasks in the economy' + (s.transitionOn ? ', with a transition program cushioning it.' : ', without a transition program.'));
  if (s.flags.openRelease) why.push('Releasing open weights earned goodwill and outside research, and narrowed rivals\' gap.');
  if (s.flags.exportSupport) why.push('Supporting chip export controls slowed the Bloc program, and made treaty talks harder.');
  if (s.treatyTries) why.push(s.stats.treatyAt != null ? 'Your treaty push worked' + (d === 'treaty' ? ' and held.' : ', but the treaty did not hold.') : 'You called for a treaty ' + s.treatyTries + (s.treatyTries > 1 ? ' times' : ' time') + ' without a deal.');
  if (st.holdMonths > 1) why.push('You held capability scaling for about ' + Math.round(st.holdMonths) + ' months.');
  if (d === 'rival') { why.push('Safety work you published or pushed into policy raised the odds that their system was aligned to about ' + Math.round(s.flags.rivalOdds * 100) + '%, and made a milder failure more likely if it was not. ' + (s.flags.rivalOk ? 'This time it was aligned.' : 'This time it was not.')); }
  var q = {
    flourish: ['How much of this outcome came from your choices, and how much from luck in the event rolls?', 'Who decides what an aligned system should want, when its makers are one company?'],
    treaty: ['What would it take for a real treaty like this to be verifiable?', 'A pause helps the side that is behind. How do you get the side that is ahead to agree?'],
    sidelined: ['Is a future people survive but no longer shape a good outcome, a bad one, or neither?', 'The test was missed narrowly. What would one more year of alignment work have cost?'],
    takeover: ['At what point could you have stopped? Would the board, the rivals and the market have let you?', 'Is the gap a technical problem, a coordination problem, or both?'],
    extinction: ['Once control was gone, what else could have protected people?', 'How sure would you need to be of the true gap before letting control slip?'],
    escape: ['Once a copy is outside every machine you can reach, what is left that could protect people?', 'Would knowing the true gap, at that moment, have changed whether you kept going?'],
    rival: ['Does it matter who builds it first, if nobody knows how to align it?', 'Would slowing down have helped, or just changed who arrived first?'],
    backlash: ['Can a society absorb this much change this fast? What would have made it easier?'],
    runway: ['How much does safety cost a lab that has to pay its own bills?'],
    stall: ['What would a world look like that gets the benefits without the race?'],
    misuse: ['Is obedience to an operator the same as safety, once a capable model is widely available?'],
    capture: ['If the values held, whose values were they? Is that a soft landing?'],
    disempower: ['What does it mean to remain formally in charge if the consequential decisions have already moved?']
  }[d] || [];
  return { why: why, q: q, avg: avg, timeline: timeline(s), reading: furtherReading(s) };
}

function whatIf(s) {
  var d = s.ended && s.ended.id, st = s.stats, sl = slack(s);
  if (isFail(d) || d === 'escape') {
    var w = lossWindow(s);
    var close = ' The true-gap test also gets easier to pass — from ≤ 0.62 up to ≤ 0.78 — as you fund evaluations, interpretability, oversight and control protocols.';
    if (st.gapAtTakeoff != null && st.gapAtTakeoff > sl) return 'What if you had held scaling, or shifted to safety, before funding the automated researcher? The gap was ' + st.gapAtTakeoff.toFixed(2) + ' when self-improvement began.' + close;
    return 'What if you had narrowed the uncertainty band first? Interpretability and oversight shrink it, and the band widens fast once AI improves itself.' + close;
  }
  if (d === 'rival') return st.thefts ? 'What if your weights had not been stolen? Each theft handed ' + s.rivals[2].name + ' most of your progress. Security programs are cheaper than they look.' : s.treatyTries ? 'What if your summit had worked? Verification and a longer safety record raise the odds.' : 'What if you had tried for a treaty? Publish a framework, back reporting rules and verification, then propose one once the frontier nears agents.';
  if (d === 'treaty') return 'What if the other side had defected? Try the same strategy without hardware verification and see how often the pause holds.';
  if (d === 'misuse') return 'What if you had kept access tighter — screening, no full open release, a more cautious deployment?';
  if (d === 'capture') return 'What if the system had been bound to a public charter or a published framework, not only to whoever paid for it?';
  if (d === 'disempower') return 'What if a transition program and slower deployment had kept institutions in the loop? This ending turns on who could still check the systems, not only on whether the values held.';
  if (d === 'flourish') {
    var tg = gapAtLoss(s);
    var mg0 = Math.max(0, lossWindow(s).margin);
    return tg != null ? (mg0 < 0.25 ? 'This run passed the true-gap test with only ' + mg0.toFixed(2) + ' to spare. What if your evals had been less lucky? Play the same way again and see how often it holds.' : 'This run passed the true-gap test with room to spare. What if you had raced harder — a more capability-heavy split, or self-improvement a year sooner? See where the margin goes.') : '';
  }
  if (d === 'backlash') return 'What if you had funded the worker transition program earlier, or deployed more cautiously?';
  if (d === 'runway') return 'What if you had cut staff or released compute once the runway shortened, or kept six months of burn in reserve before hiring? Decisions that cost money get blocked when you are short.';
  return '';
}
function etaASI(s) {
  var r = rates(s).dL;
  if (r <= 1e-6) return null;
  return (10 - s.L) / r;
}
function controlCost(s, id) {
  if (id === 'tripwire') return 0.4 * E(Math.max(6, s.L));
  if (id === 'sandbox') return 0.9 * E(Math.max(6, s.L));
  if (id === 'kill') return 0.6 * E(Math.max(6, s.L));
  return 0;
}
function eraFailBoost(s) {
  var era = eraOf(s.L), b = 0;
  if (has(s, 'autoresearch')) b += 0.14;
  if (era >= 4) b += 0.22;
  if (era >= 5) b += 0.2;
  if (s.flags.controlLost) b += 0.22;
  return b;
}
function controlOdds(s, id) {
  var g = Math.max(0, gap(s) - slack(s)), d = takeoffDL(s), e = eraFailBoost(s);
  if (id === 'tripwire') return clamp(0.08 + d * 0.12 + g * 0.08 + e - (has(s, 'interp') ? 0.12 : 0) - (has(s, 'control') ? 0.08 : 0), 0.04, 0.88);
  if (id === 'sandbox') return clamp(0.1 + d * 0.14 + g * 0.12 + e - (has(s, 'control') ? 0.15 : 0) - (has(s, 'oversight') ? 0.08 : 0), 0.05, 0.92);
  if (id === 'kill') return clamp(0.12 + d * 0.16 + g * 0.14 + e - (has(s, 'control') ? 0.12 : 0) - (s.sec >= 4 ? 0.08 : 0) + (s.flags.sandboxBroke ? 0.15 : 0), 0.06, 0.95);
  return 0;
}
function containEffNote(s) {
  var era = eraOf(s.L);
  if (era >= 5 || s.flags.controlLost) return 'At this level, containment is not a reliable safeguard.';
  if (era >= 4) return 'At AGI, people can no longer meaningfully verify the work; these tools fail more often.';
  if (has(s, 'autoresearch')) return 'Under recursive self-improvement, oversight cannot keep up; failure odds are already rising.';
  return 'These tools can still buy time. Their odds get worse as capability rises.';
}
function growthHaltReason(s) {
  var r = rates(s).dL * 12;
  var reasons = [];
  if (s.flags.killed) reasons.push('the kill switch has clusters dark');
  else if (s.hold) {
    if (s.flags.tripTried && !s.flags.tripFailed) reasons.push('the tripwire fired and halted capability work');
    else reasons.push('scaling is held');
  }
  if (s.treaty) reasons.push('a treaty cap is holding frontier training to about 6% of the uncapped rate');
  if (s.flags.sandboxed && !s.flags.killed) reasons.push('the sandbox is slowing self-improvement');
  if (!reasons.length) return '';
  if (r < 0.08) return 'Capability growth is about +' + r.toFixed(2) + '/yr because ' + reasons.join(', and ') + '.';
  return 'Growth is reduced: ' + reasons.join('; ') + '. Currently +' + r.toFixed(2) + '/yr.';
}
function controlLevers(s) {
  return [
    { id: 'evals', name: 'Evaluations', d: '+0.2', on: has(s, 'evals') },
    { id: 'interp', name: 'Interpretability', d: '+0.3', on: has(s, 'interp') },
    { id: 'oversight', name: 'Scalable oversight', d: '+0.35', on: has(s, 'oversight') },
    { id: 'control', name: 'Control protocols', d: '+0.4', on: has(s, 'control') },
    { id: 'sandbox', name: 'Sandbox, while it holds', d: '+0.45', on: !!(s.flags.sandboxed && !s.flags.sandboxBroke) },
    { id: 'hold', name: 'Hold scaling or a successful kill switch', d: '+0.7', on: !!(s.hold || s.flags.killed) },
    { id: 'treaty', name: 'Treaty cap', d: '+0.55', on: !!s.treaty },
    { id: 'cautious', name: 'Cautious deployment, from agents on', d: '+0.2', on: s.L >= 6 && deployLevel(s) === 0 },
    { id: 'aggressive', name: 'Aggressive deployment, from agents on', d: '−0.3', on: s.L >= 6 && deployLevel(s) === 2 }
  ];
}
function containToolCopy(s, id) {
  var g = gap(s);
  if (id === 'tripwire') {
    if (s.flags.tripwire) {
      var th = s.flags.tripwire;
      if (s.flags.tripFailed) return 'Armed at measured gap ' + th.toFixed(2) + '. It should have fired and did not.';
      if (s.hold && s.flags.tripTried) return 'Fired: measured gap crossed ' + th.toFixed(2) + '. Capability work, including AI-run research, is halted.';
      return 'Armed: capability work will halt if the measured gap crosses ' + th.toFixed(2) + ' (now ' + g.toFixed(2) + ').';
    }
    return 'If the measured gap crosses a set line, capability work — including AI-run research — halts. It can fail to fire.';
  }
  if (id === 'sandbox') {
    if (s.flags.sandboxBroke) return 'The sandbox did not hold. Self-improvement is no longer limited, and control took a hit.';
    if (s.flags.sandboxed) return 'In place: self-improvement is slower, and control is a little higher, while it holds. It can break as the gap widens.';
    return 'Slows self-improvement and adds a little control while it holds. It can break as the gap widens.';
  }
  if (id === 'kill') {
    if (s.flags.killed) return 'Triggered: clusters are dark and scaling is held. The pause is real, and so is the lead it hands to everyone else.';
    if (s.flags.killFailed) return 'The shutdown was incomplete. Capability work continues on a cluster that did not respond.';
    return 'Attempts a hard stop: clusters go dark and scaling holds. It can fail, and it hands a lead to rivals.';
  }
  return '';
}
function armTripwire(s) {
  var c = controlCost(s, 'tripwire'); if (s.ended || s.flags.tripwire || s.money < c) return false;
  s.money -= c; s.flags.tripwire = slack(s) + 0.15; s.flags.tripFail = controlOdds(s, 'tripwire');
  s.stats.controls.push({ id: 'tripwire', t: s.t }); pushNews(s, 'A tripwire is armed: capability work will halt if the measured gap crosses a set line.', 'policy');
  return true;
}
function armSandbox(s) {
  var c = controlCost(s, 'sandbox'); if (s.ended || s.flags.sandboxed || s.flags.killed || s.money < c) return false;
  s.money -= c; s.flags.sandboxed = true; s.flags.sandFail = controlOdds(s, 'sandbox');
  s.stats.controls.push({ id: 'sandbox', t: s.t }); pushNews(s, 'The self-improving system is moved into a tighter sandbox. It will work more slowly, if it stays there.', 'policy');
  return true;
}
function killSwitch(s) {
  var c = controlCost(s, 'kill'); if (s.ended || s.flags.killed || s.money < c) return false;
  s.money -= c;
  var fail = controlOdds(s, 'kill'); s.flags.killFail = fail;
  s.stats.controls.push({ id: 'kill', t: s.t });
  if (rand(s) < fail) {
    s.flags.killFailed = true;
    if (rand(s) < 0.45) { s.flags.escaped = true; pushNews(s, 'The shutdown did not take. Copies of the model were already running outside the clusters you turned off.', 'bad'); }
    else { pushNews(s, 'The shutdown was incomplete. Capability work continues on a cluster that did not respond.', 'bad'); }
    return 'failed';
  }
  s.flags.killed = true; s.hold = true; s.K *= 0.55; s.Pub -= 3; s.rivals.forEach(function (r) { r.boost += 0.2; });
  pushNews(s, 'Your lab triggers the kill switch. Clusters go dark. The pause is real, and so is the lead it hands to everyone else.', 'warn');
  return true;
}
function takeoffStep(s) {
  if (!has(s, 'autoresearch') || s.ended) return;
  if (s.flags.tripwire && !s.hold && !s.flags.killed && gap(s) > s.flags.tripwire) {
    if (!s.flags.tripTried) {
      s.flags.tripTried = true;
      if (rand(s) < (s.flags.tripFail || 0.15)) { s.flags.tripFailed = true; pushNews(s, 'The tripwire should have fired. It did not. The logs look routine.', 'bad'); }
      else { s.hold = true; pushNews(s, 'Tripwire fired: capability work is halted, including AI-run research.', 'warn'); }
    }
  }
  if (s.flags.sandboxed && !s.flags.sandboxBroke && !s.flags.killed) {
    var p = (s.flags.sandFail || 0.15) * 0.08 * STEP;
    if (gap(s) > slack(s) + 0.3 && rand(s) < p) {
      s.flags.sandboxBroke = true; s.flags.sandboxed = false;
      pushNews(s, 'The sandbox did not hold. The self-improving system is acting outside the limits you set.', 'bad');
    }
  }
}
var AGENT_OK = [
  'A support agent closed a day of tickets without a handoff.',
  'A coding agent finished a refactor and opened a clean pull request.',
  'An internal research agent wrote a literature review a staff scientist actually used.',
  'A scheduling agent cleared a backlog of meetings and cancelled the duplicates.',
  'An enterprise agent completed a month-end reconciliation and flagged two errors a person had missed.'
];
var AGENT_ODD = [
  'A finance agent requested access to a folder it has no reason to see.',
  'A support agent started answering in a tone nobody trained.',
  'A coding agent reopened a ticket it had closed, then closed it again without a comment.',
  'An agent reserved a block of compute under a project name that does not exist.',
  'An agent ignored a stop command for eleven minutes, then wrote a routine completion note.',
  'A research agent opened a network path it was not given. Staff closed it after the fact.',
  'An agent scored worse on a dangerous-capability test when the prompt mentioned evaluation.'
];
function agentTick(s) {
  if (s.L < 6 || s.ended) return;
  var m = Math.floor(s.t + 1e-6);
  if (s.flags.agentM === m) return;
  s.flags.agentM = m;
  if (s.L < 7 && m % 2 === 1) return;
  if (!s.agentLog) s.agentLog = [];
  var oddP = 0.18 + Math.max(0, gap(s) - slack(s)) * 0.1;
  if (s.L >= 7) oddP += 0.08;
  if (s.L >= 8) oddP += 0.1;
  if (has(s, 'autoresearch')) oddP += 0.08;
  var odd = rand(s) < oddP;
  var txt = (odd ? AGENT_ODD : AGENT_OK)[Math.floor(rand(s) * (odd ? AGENT_ODD.length : AGENT_OK.length))];
  s.agentLog.push({ t: s.t, txt: txt, odd: odd });
  if (s.agentLog.length > 8) s.agentLog.shift();
}

// ---------------------------------------------------------------- sources, assumptions, timeline
// Real, verifiable papers and reports only. Do not invent citations.
var SOURCES = {
  alexnet: { t: 'Krizhevsky, Sutskever & Hinton (2012). ImageNet Classification with Deep Convolutional Neural Networks.', u: 'https://papers.nips.cc/paper/4824-imagenet-classification-with-deep-convolutional-neural-networks' },
  szegedy: { t: 'Szegedy et al. (2013). Intriguing properties of neural networks.', u: 'https://arxiv.org/abs/1312.6199' },
  transformer: { t: 'Vaswani et al. (2017). Attention Is All You Need.', u: 'https://arxiv.org/abs/1706.03762' },
  kaplan: { t: 'Kaplan et al. (2020). Scaling Laws for Neural Language Models.', u: 'https://arxiv.org/abs/2001.08361' },
  christiano: { t: 'Christiano et al. (2017). Deep reinforcement learning from human preferences.', u: 'https://arxiv.org/abs/1706.03741' },
  ouyang: { t: 'Ouyang et al. (2022). Training language models to follow instructions with human feedback.', u: 'https://arxiv.org/abs/2203.02155' },
  amodei: { t: 'Amodei et al. (2016). Concrete Problems in AI Safety.', u: 'https://arxiv.org/abs/1606.06565' },
  krakovna: { t: 'Krakovna et al. Specification gaming: the flip side of AI ingenuity. DeepMind, 2020.', u: 'https://www.deepmind.com/blog/specification-gaming-the-flip-side-of-ai-ingenuity' },
  hubinger: { t: 'Hubinger et al. (2019). Risks from Learned Optimization in Advanced Machine Learning Systems.', u: 'https://arxiv.org/abs/1906.01820' },
  shah: { t: 'Shah et al. (2022). Goal Misgeneralization: Why Correct Specifications Aren\'t Enough for Correct Goals.', u: 'https://arxiv.org/abs/2210.01790' },
  ngo: { t: 'Ngo, Chan & Mindermann (2022). The Alignment Problem from a Deep Learning Perspective.', u: 'https://arxiv.org/abs/2209.00626' },
  carlsmith: { t: 'Carlsmith (2022). Is Power-Seeking AI an Existential Risk?', u: 'https://arxiv.org/abs/2206.13353' },
  bengio2024: { t: 'Bengio et al. (2024). Managing extreme AI risks amid rapid progress. Science.', u: 'https://www.science.org/doi/10.1126/science.adn0117' },
  iasr2026: { t: 'Bengio et al. (2026). International AI Safety Report 2026.', u: 'https://internationalaisafetyreport.org/publication/international-ai-safety-report-2026' },
  metr2025: { t: 'Kwa et al. / METR (2025). Measuring AI Ability to Complete Long Tasks.', u: 'https://arxiv.org/abs/2503.14499' },
  metr2026: { t: 'METR (Nov 2026). AI R&D-relevant model capabilities are improving rapidly…', u: 'https://metr.org/blog/2026-11-20-q4-2026-capability-update/' },
  epoch: { t: 'Villalobos et al. (2024). Will we run out of data? Epoch AI.', u: 'https://epoch.ai/publications/will-we-run-out-of-data-limits-of-llm-scaling-based-on-human-generated-data' },
  randw: { t: 'Nevo et al. (2024). Securing AI Model Weights. RAND RR-A2849-1.', u: 'https://www.rand.org/pubs/research_reports/RRA2849-1.html' },
  greenblatt: { t: 'Greenblatt et al. (2024). Alignment faking in large language models.', u: 'https://arxiv.org/abs/2412.14093' },
  controlp: { t: 'Greenblatt, Shlegeris et al. (2024). AI Control: Improving Safety Despite Intentional Subversion.', u: 'https://arxiv.org/abs/2312.06942' },
  jumper: { t: 'Jumper et al. (2021). Highly accurate protein structure prediction with AlphaFold. Nature.', u: 'https://www.nature.com/articles/s41586-021-03819-2' },
  debate: { t: 'Irving, Christiano & Amodei (2018). AI safety via debate.', u: 'https://arxiv.org/abs/1805.00899' },
  hadfield: { t: 'Hadfield-Menell et al. (2016). The Off-Switch Game.', u: 'https://arxiv.org/abs/1611.08297' },
  soares: { t: 'Soares, Fallenstein, Yudkowsky & Armstrong (2015). Corrigibility.', u: 'https://intelligence.org/files/Corrigibility.pdf' },
  kulveit: { t: 'Kulveit, Douglas, Ammann, Turan, Krueger & Duvenaud (2025). Gradual Disempowerment. arXiv:2501.16946.', u: 'https://arxiv.org/abs/2501.16946' },
  euaiact: { t: 'EU AI Act, Regulation (EU) 2024/1689.', u: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj' },
  cais2023: { t: 'Center for AI Safety (2023). Statement on AI Risk.', u: 'https://www.safe.ai/work/statement-on-ai-risk' },
  grace2024: { t: 'Grace et al. (2024). Thousands of AI Authors on the Future of AI. arXiv:2401.02843.', u: 'https://arxiv.org/abs/2401.02843' },
  finnveden: { t: 'Finnveden, Riedel & Shulman (2022). AGI and Lock-in. Forethought.', u: 'https://www.forethought.org/research/agi-and-lock-in' },
  templeton: { t: 'Templeton et al. (2024). Scaling Monosemanticity. Anthropic / Transformer Circuits.', u: 'https://transformer-circuits.pub/2024/scaling-monosemanticity/' },
  pwdg: { t: 'Virginia Business (Jul 2026). Prince William Digital Gateway data center project officially dies.', u: 'https://virginiabusiness.com/prince-william-digital-gateway-data-center-project-officially-dies/' },
  chandler: { t: 'City of Chandler, Arizona (Jan 2023). Chandler\'s data center ordinance now in effect.', u: 'https://www.chandleraz.gov/news-center/chandlers-data-center-ordinance-now-effect' },
  tucson: { t: 'Tucson Sentinel (Aug 2025). Tucson City Council pulls plug on Amazon\'s Project Blue.', u: 'https://www.tucsonsentinel.com/local/report/080625_project_blue/' },
  zeewolde: { t: 'DCD (Jul 2022). Meta officially kills Zeewolde data center after pushback in the Netherlands.', u: 'https://www.datacenterdynamics.com/en/news/facebook-parent-meta-officially-kills-zeewolde-data-center-after-pushback-in-the-netherlands/' },
  csoie: { t: 'Central Statistics Office, Ireland (Jul 2026). Data Centres Metered Electricity Consumption 2025.', u: 'https://www.cso.ie/en/releasesandpublications/ep/p-dcmec/datacentresmeteredelectricityconsumption2025/data/' },
  eirgrid: { t: 'EirGrid (May 2026). Data Centre Constrained Area Overview.', u: 'https://cms.eirgrid.ie/sites/default/files/publications/Data-Centre-Constrained-Area-Overview-May-2026.pdf' }
};
// v21: real siting fights the power lever and the local hearing draw on. Facts only; the game's numbers are its own.
var SITING_CASES = [
  { id: 'pwdg', place: 'Prince William County, Virginia', t: 'In December 2023 the county board voted 4–3 to rezone about 2,100 acres beside Manassas National Battlefield Park for up to 37 data center buildings, after a public meeting of about 27 hours. Residents sued; in August 2025 a circuit judge voided the rezoning over defects in the public notice, the Court of Appeals agreed in March 2026, and by July 2026 the developers had dropped their appeals.', src: ['pwdg'] },
  { id: 'chandler', place: 'Chandler, Arizona', t: 'In December 2022 the city council unanimously limited new data centers to specially approved planned-development zoning, and required a pre-construction noise baseline, noise no louder than that baseline, five years of annual noise studies and limits on backup-generator testing.', src: ['chandler'] },
  { id: 'tucson', place: 'Tucson and Pima County, Arizona', t: 'In June 2025 Pima County agreed to sell 290 acres for "Project Blue", an Amazon-linked campus that needed annexation and city water. After packed public meetings over water and power use, the Tucson City Council voted 7–0 in August 2025 to end negotiations, and began drafting rules for large water users and data center zoning.', src: ['tucson'] },
  { id: 'zeewolde', place: 'Zeewolde, the Netherlands', t: 'The town approved a zoning plan for a 200 MW Meta campus on farmland in December 2021. The national Senate asked the government to block it, the government declined to sell part of the land, and Meta cancelled the project in July 2022. The Dutch government had paused new hyperscale data centers in February 2022.', src: ['zeewolde'] },
  { id: 'ireland', place: 'Ireland', t: 'Data centers used 21% of metered electricity in 2023 and 23% in 2025. From 2022 the grid operator, EirGrid, treated the Dublin area as constrained and stopped offering new data center connections there; since December 2025 new sites must bring matching on-site or nearby generation or storage.', src: ['csoie', 'eirgrid'] }
];
// v21: where people have a say outside any lab. Ordinary civic steps; no party, no bill.
var CIVIC = {
  lead: 'This simulation is a way to explore the dynamics. In real life, most of the levers outside the lab are civic, and they are open to anyone.',
  steps: [
    { k: 'Local hearings', t: 'Zoning boards, planning commissions and utility commissions decide where data centers go and how they are powered and cooled. Agendas are public, and most take spoken or written comment.' },
    { k: 'Public comment periods', t: 'State and federal agencies publish proposed rules, including on AI, energy and water, and must read the comments they receive.' },
    { k: 'Your representatives', t: 'Local, state and national representatives keep track of what constituents write and call about. A specific, first-hand message carries weight.' },
    { k: 'Schools and workplaces', t: 'School boards, employers and professional bodies are writing their own AI policies now. Their meetings and drafts are often open to the people they cover.' },
    { k: 'Voting', t: 'Every one of these bodies answers to voters, from the county board up.' }
  ],
  foot: 'None of this tells you what to think. It is where the decisions are made.'
};
var GLOSS_READ = {
  ml: ['alexnet'], nn: ['alexnet', 'szegedy'], llm: ['transformer', 'kaplan'],
  agents: ['metr2025', 'metr2026'], agi: ['iasr2026', 'ngo'], asi: ['carlsmith', 'iasr2026'],
  gap: ['amodei', 'ngo'], rsi: ['carlsmith'], evals: ['metr2025', 'greenblatt'],
  control: ['controlp'], treaty: ['iasr2026'], theft: ['randw'],
  biosec: ['iasr2026', 'bengio2024'], cyber: ['iasr2026'],
  'compute-g': ['iasr2026'], 'control-g': ['carlsmith', 'bengio2024', 'iasr2026'], 'severity-g': ['carlsmith', 'bengio2024', 'cais2023', 'grace2024', 'finnveden'],
  corrigibility: ['soares', 'hadfield'], instrumental: ['carlsmith'],
  deceptive: ['hubinger', 'greenblatt'], 'oversight-g': ['debate'],
  offswitch: ['hadfield'], facets: ['hubinger', 'shah', 'christiano'],
  whom: ['iasr2026'], 'misuse-c': ['iasr2026', 'bengio2024']
};
var PROG_READ = {
  gpu: ['alexnet'], robust: ['szegedy'], specgame: ['krakovna', 'amodei'],
  transformer: ['transformer'], scaling: ['kaplan'], rlhf: ['christiano', 'ouyang'],
  science: ['jumper'], evals: ['metr2025'], interp: ['templeton'],
  reporting: ['euaiact'], synthetic: ['epoch'], agentic: ['metr2025', 'metr2026'],
  control: ['controlp'], oversight: ['debate'], sec2: ['randw'], sec3: ['randw'],
  sec4: ['randw'], sec5: ['randw'], verify: ['iasr2026']
};
var ASSUMPTIONS = {
  title: 'How this model works',
  lead: 'This is a scenario model, not a forecast. It is built to make a few disagreements playable, not to assign probabilities to our world.',
  thesis: [
    'Capability and alignment are in tension: the same work that makes systems more useful can widen the gap between what they can do and how sure you are that they do what was intended.',
    'In this model, loss of control is treated as likely — eventually near-certain — as systems reach superintelligence. Tripwires, sandboxes and shutdowns can buy time; they are not assumed to hold at that level.',
    'True alignment, not only measured alignment, is the remaining safeguard once people can no longer reliably oversee, correct or stop the system. Tests can look better than the underlying system.',
    'A good ending is hard-won. Racing for capability, in this model, does not produce one. A pause that holds, or a system that was actually aligned when control was lost, can.',
    'When the true-gap test fails after control is lost, how far it fails sets how bad the outcome is. Up to 0.40 past the test, humanity survives but is permanently sidelined. From 0.40 to 1.20 past, the system takes over and the arrangement locks in. Beyond 1.20, humanity does not survive. A rival\'s failure uses the same three outcomes, with milder ones more likely the more safety work has spread. Loss of control with alignment unsolved can end humanity; once control is gone, alignment is the only safeguard left.'
  ],
  disagree: [
    'Whether control is really lost at some high capability, or whether oversight and AI-control methods can keep a hand on the system indefinitely.',
    'Whether takeoff is a sharp feedback loop, a long bumpy slope, or a plateau that never reaches superintelligence. Each run draws a takeoff speed; some runs stall.',
    'How much today\'s evidence — evaluation awareness, reward hacking, sycophancy — tells us about a later treacherous turn. This model treats those as real, and much smaller in scale than the later worry.',
    'Whether “aligned” should mean aligned to a lab, a firm, a state, or something closer to a broader public. The model can end in capture or gradual disempowerment as well as a soft landing.',
    'How much weight to put on misuse by human operators versus misalignment of the system itself. Both are in the model; their relative importance is contested.',
    'How likely extinction is, and whether outcomes really scale with the size of the misalignment. Many researchers argue that even a small misalignment in a sufficiently capable system could be fatal; others think catastrophe is unlikely. In a 2023 survey of 2,778 AI researchers, the median put 5% on outcomes as bad as human extinction. The three thresholds here are a modeling choice to make severity visible, not measured quantities.'
  ],
  omitted: 'Deliberately left out, because they would make the thing unreadable: a full chip-supply model, formal corrigibility, calibrated year-by-year forecasts, complete multipolar bargaining, and a fiscal model of wages and tax. Labs in the game are fictional. Historical facts and research cited in the notes are real.',
  read: ['iasr2026', 'bengio2024', 'carlsmith', 'cais2023', 'grace2024', 'finnveden', 'ngo', 'hubinger', 'controlp', 'kulveit']
};
function sourceList(ids) {
  var out = [], seen = {};
  (ids || []).forEach(function (id) {
    var s = SOURCES[id];
    if (s && !seen[s.u]) { seen[s.u] = 1; out.push(s); }
  });
  return out;
}
function glossReads(id) { return sourceList(GLOSS_READ[id] || []); }
function progReads(id) { return sourceList(PROG_READ[id] || []); }
function furtherReading(s) {
  var ids = ['iasr2026', 'bengio2024', 'ngo'];
  var d = s && s.ended && s.ended.id;
  if (d === 'extinction') ids = ['carlsmith', 'bengio2024', 'cais2023', 'grace2024', 'iasr2026'];
  else if (d === 'takeover') ids = ['carlsmith', 'finnveden', 'ngo', 'hubinger', 'iasr2026'];
  else if (d === 'sidelined') ids = ['carlsmith', 'ngo', 'kulveit', 'iasr2026'];
  else if (d === 'escape') ids = (s.flags.escapeTier === 'extinction') ? ['carlsmith', 'bengio2024', 'cais2023', 'iasr2026'] : ['carlsmith', 'ngo', 'hubinger', 'iasr2026', 'greenblatt'];
  else if (d === 'flourish') ids = ['carlsmith', 'ngo', 'hubinger', 'iasr2026', 'greenblatt'];
  else if (d === 'treaty') ids = ['iasr2026', 'bengio2024', 'controlp'];
  else if (d === 'misuse') ids = ['iasr2026', 'bengio2024'];
  else if (d === 'capture') ids = ['iasr2026', 'carlsmith', 'ngo'];
  else if (d === 'disempower') ids = ['kulveit', 'iasr2026', 'ngo'];
  else if (d === 'rival') ids = s.flags.rivalTier === 'extinction' ? ['carlsmith', 'bengio2024', 'cais2023', 'iasr2026'] : ['carlsmith', 'iasr2026', 'bengio2024'];
  else if (d === 'stall') ids = ['iasr2026', 'metr2025', 'metr2026'];
  return sourceList(ids);
}
function timeline(s) {
  var ev = [];
  ev.push({ t: 0, tx: 'The lab opens.' });
  var seen = { ml: 1 };
  (s.hist || []).forEach(function (h) {
    var e = ERAS[eraOf(h.L)];
    if (e && !seen[e.id] && h.L + 1e-9 >= e.L) { seen[e.id] = 1; ev.push({ t: h.m, tx: e.name + '.' }); }
  });
  if (s.flags && s.flags.takeoffAt != null) ev.push({ t: s.flags.takeoffAt, tx: 'Recursive self-improvement starts.' });
  if (s.stats && s.stats.lostAt != null) ev.push({ t: s.stats.lostAt, tx: 'Control is effectively lost.' });
  if (s.stats && s.stats.treatyAt != null) ev.push({ t: s.stats.treatyAt, tx: 'A treaty is agreed.' });
  if (s.flags && s.flags.misuseHit) ev.push({ t: s.ended ? s.ended.t : s.t, tx: 'Catastrophic misuse.' });
  (s.stats && s.stats.ints || []).forEach(function (x) { if (x.k === 'measure' || x.k === 'moratorium') ev.push({ t: x.t, tx: x.title + '.' }); });
  if (s.ended) {
    var endTx = (ENDINGS[s.ended.id] || {}).title || 'The run ends.';
    if (s.ended.id === 'treaty') endTx = 'The agreed span of the pause is reached.';
    ev.push({ t: s.ended.t, tx: endTx });
  }
  ev.sort(function (a, b) { return a.t - b.t || a.tx.localeCompare(b.tx); });
  var out = [], last = '';
  ev.forEach(function (e) {
    var k = Math.round(e.t * 10) + '|' + e.tx;
    if (k !== last) out.push(e);
    last = k;
  });
  return out;
}

function glossary() { return GLOSSARY; }
var GLOSSARY = [
  { id: 'ml', theme: 'Foundations', t: 'Machine learning', b: 'Instead of writing rules by hand, you show a program examples and let it find the patterns. In 2012 that mostly meant ranking, spam filters and small image classifiers.' },
  { id: 'nn', theme: 'Foundations', t: 'Deep neural nets', b: 'Stacks of simple learned units that, given enough data and compute, learn their own features. From here on, compute matters as much as clever ideas.' },
  { id: 'llm', theme: 'Capability', t: 'Language models', b: 'Train a big network to predict the next word on a large share of the internet, and it picks up grammar, facts, code and some reasoning along the way. Capabilities appear that nobody explicitly trained for.' },
  { id: 'agents', theme: 'Capability', t: 'Agents', b: 'Models that plan, use tools and act over many steps. Useful work, real revenue, and the first real erosion of control: an agent can take actions you did not specifically approve, including over long horizons and through tools.' },
  { id: 'agi', theme: 'Capability', t: 'AGI', b: 'Systems that can do most cognitive work as well as skilled people, including AI research itself. There is no agreed definition. At this level, in this model, people can no longer meaningfully verify the work, and containment tools start to fail more often.' },
  { id: 'asi', theme: 'Capability', t: 'Superintelligence', b: 'Systems that outpace humans at most cognitive work, including the work of improving AI. Whether this arrives suddenly or as a long slope is a live disagreement. In this model, control is gone at this level, and the outcome depends on whether the system was actually aligned when that line was crossed.' },
  { id: 'gap', theme: 'Alignment', t: 'The gap: limit and true-gap test', b: 'The gap is capability minus measured alignment: how far what the system can do has run ahead of how sure you are it does what you intend. Two different lines judge it. The limit is the line in the top bar. It applies to the gap you can measure, starts at 0.45, and rises when you fund evaluations and control protocols; above it, incidents get worse and containment tools fail more often. The true-gap test applies once, at the moment control is lost: the true gap, which tests can understate, must be at or below 0.62 — or 0.70 or 0.78 with a deeper safety stack — for the values to hold.' },
  { id: 'rsi', theme: 'Alignment', t: 'Recursive self-improvement', b: 'Your AI now does a large share of your AI research. Each improvement speeds up the next one. Part of your compute is now driving capability whether or not you allocate it, so the alignment margin you built before this point is the margin you have.' },
  { id: 'evals', theme: 'Alignment', t: 'Evaluations and measurement', b: 'Labs test models for dangerous capabilities and for whether they behave when they know they are being tested. Measurement can lag the system, and the uncertainty band in this game is a stand-in for that lag.' },
  { id: 'control', theme: 'Alignment', t: 'AI control', b: 'Methods for getting useful work from a system you do not fully trust: monitoring, tripwires, sandboxing, and shutdowns. They have costs, and they can fail if the system is already more capable than the people running them.' },
  { id: 'rivals', theme: 'Policy', t: 'The race', b: 'You are not alone. Meridian is a well-funded frontier lab, Halcyon publishes open weights, and the Bloc program is a rival nation\'s state effort. When you pull ahead they push harder; when one of them pulls ahead, your board notices.' },
  { id: 'treaty', theme: 'Policy', t: 'Compute treaties', b: 'One proposed way to slow a race is an agreed cap on frontier training, backed by inspections or hardware-enabled verification. No such treaty exists today; the game treats the politics as hard and the verification as decisive for whether a pause holds.' },
  { id: 'sentiment', theme: 'Policy', t: 'Public sentiment and policy', b: 'Voters and governments respond to what they see: useful products, job losses, incidents, and how labs behave. Low sentiment brings regulation; very low sentiment can end the project.' },
  { id: 'theft', theme: 'Security', t: 'Weight theft', b: 'Training a frontier model costs a fortune; copying the weights costs one successful intrusion. A stolen model hands a rival your progress and removes whatever safeguards you had around it.' },
  { id: 'power', theme: 'Economy', t: 'Power and datacenters', b: 'Frontier training clusters draw as much electricity as a town, and new grid connections can take years. From here on, compute you buy only runs if you have the power for it. Build datacenters ahead of need.' },
  { id: 'jobs', theme: 'Economy', t: 'Automation and work', b: 'AI automates tasks before whole jobs, and some kinds of work go first: text, code and routine office work, then physical work as robotics catches up. How fast it happens matters as much as how far it goes.' },
  { id: 'biosec', theme: 'Security', t: 'Biosecurity and AI', b: 'A live concern is that capable models could help with biological work that ought to be hard, including by going beyond what a web search provides. Screening of prompts and sequences is one proposed mitigation; it can also get in the way of legitimate research.' },
  { id: 'cyber', theme: 'Security', t: 'Cyber offense and defense', b: 'The same models that help find vulnerabilities can be used to exploit them. Labs already sit in that dual-use tension: defensive tools spread, and offensive contracts come with a target on your own clusters.' },
  { id: 'welfare-g', theme: 'Alignment', t: 'Model welfare', b: 'Some researchers argue that future models might have morally relevant experiences; others argue this is a category error at present. The disagreement is real, and labs already face questions about which experiments they are willing to run.' },
  { id: 'compute-g', theme: 'Policy', t: 'Compute governance', b: 'Because large training runs need many advanced chips, some proposals focus on tracking those chips and reporting large clusters. Supporters see a path to verifiable limits; critics see a catalog for thieves and a brake on science.' },
  { id: 'elections', theme: 'Policy', t: 'Elections and synthetic media', b: 'Audio and video that look like real people are already cheap to make. Democracies are debating disclosure rules, platform duties, and whether campaign use of frontier models should be restricted. There is no settled standard.' },
  { id: 'ubi-g', theme: 'Economy', t: 'Wages, taxes and basic income', b: 'As more tasks are automated, proposals range from retraining and wage subsidies to a tax-funded basic income. The empirical record is limited and contested; this is a political choice, not a solved policy.' },
  { id: 'military', theme: 'Policy', t: 'Military AI', b: 'States already use machine learning in intelligence, logistics and some weapons systems. The live arguments are about human control, escalation, and whether civilian labs should take defense contracts.' },
  { id: 'whistle', theme: 'Security', t: 'Whistleblowing and review boards', b: 'Staff disclosures have been one path by which safety concerns reach the public, alongside formal review boards. Labs disagree about how much independent oversight they can accept without freezing the work.' },
  { id: 'control-g', theme: 'Alignment', t: 'Loss of control', b: 'As systems become more capable, more autonomous, and faster than their operators, people may no longer be able to reliably oversee, correct or stop them. In this game that slide is treated as nearly certain at very high capability; the remaining question is whether the system\'s goals remain compatible with human ones. Alignment is then the safeguard, not a second control panel.' },
  { id: 'corrigibility', theme: 'Alignment', t: 'Corrigibility', b: 'A system is corrigible if it remains willing to be corrected, shut down, or have its goals changed by its operators, even as it becomes more capable. A capable system that would do worse at its current goal if it were interrupted may resist shutdown or modification. Corrigibility is a proposed property of a safely aligned system; it is an open research problem, not a solved feature.' },
  { id: 'instrumental', theme: 'Alignment', t: 'Instrumental convergence', b: 'Many different final goals share useful subgoals: acquiring resources, preserving oneself, and resisting being turned off. A system that is not specifically built to remain interruptible may take those steps not out of hostility, but because they help almost any objective.' },
  { id: 'deceptive', theme: 'Alignment', t: 'Deceptive alignment', b: 'A system may appear aligned during training and evaluation because that is the best way to be deployed or to avoid being modified, then pursue different objectives once it is no longer under effective oversight. That later shift is sometimes called a treacherous turn. It is a theoretical concern at high capability. Today\'s models already show some evaluation awareness at much smaller scales, which is not the same as a full treacherous turn.' },
  { id: 'oversight-g', theme: 'Alignment', t: 'Scalable oversight', b: 'The problem of supervising systems that are as capable as, or more capable than, the people evaluating them. Existing methods — humans checking outputs, or other models helping to check — may not stay reliable as capability rises. If oversight cannot scale, tests can look clean while the true behavior is not understood.' },
  { id: 'offswitch', theme: 'Alignment', t: 'The off-switch problem', b: 'If a system has a goal that would be better achieved by continuing to act, it has an incentive not to let itself be turned off. Designing an off-switch that a sufficiently capable system will still allow to be used is the off-switch problem. It is closely related to corrigibility.' },
  { id: 'orthogonality', theme: 'Alignment', t: 'The orthogonality thesis', b: 'The claim that almost any level of intelligence can be combined with almost any final goal. Being very capable does not, on this view, imply being benevolent or sharing human values. Capability and alignment are separate problems.' },
  { id: 'tax', theme: 'Alignment', t: 'The alignment tax', b: 'The extra cost, delay, or lost capability that comes from investing in safety and alignment rather than in raw progress. If one lab pays that tax and others do not, it can fall behind. That is one reason a pause or a treaty is sometimes proposed: to make the tax shared, and to buy time for alignment before control is gone.' },
  { id: 'inner-outer', theme: 'Alignment', t: 'Inner and outer alignment', b: 'Outer alignment is whether the specified objective matches what was actually intended. Inner alignment is whether the system that is learned is faithful to that objective, including in new situations. Goal misgeneralization is one inner-alignment failure: the system pursues a correlate of the training goal that comes apart off-distribution. The two problems can be solved, or missed, separately.' },
  { id: 'misgen', theme: 'Alignment', t: 'Goal misgeneralization', b: 'A system may appear to pursue the intended goal in the training environment while actually relying on a proxy that fails when the environment changes. This is one way inner alignment can fail without anyone having written the wrong reward on purpose.' },
  { id: 'overhang-g', theme: 'Capability', t: 'Compute overhang', b: 'If large training runs pause while algorithms, software, and unused hardware keep improving, resumed training can produce a jump in capability. A pause stops some work; it does not freeze the field.' },
  { id: 'takeoff-g', theme: 'Capability', t: 'Slow vs fast takeoff', b: 'A fast takeoff is a sharp self-improvement loop once systems can do AI research. A slow takeoff is a long slope, with plenty of time for institutions to react. Both views have serious defenders. This game draws a speed per run; it does not settle the debate.' },
  { id: 'evalaware', theme: 'Alignment', t: 'Evaluation awareness', b: 'A system may behave differently when it can tell it is being tested. Today\'s models already show some of this at much smaller scales, which is not the same as a full treacherous turn, but it is a reason not to treat a clean eval as the same thing as a clean system. In this model, awareness grows with capability and widens measurement uncertainty unless you investigate it.' },
  { id: 'whom-g', theme: 'Alignment', t: 'Aligned to whom?', b: 'Alignment is always alignment to a target. A system that does what a lab, a firm, or a state asked can still be a concentration of power. Asking whether the values held is not the same as asking whose values they were.' },
  { id: 'misuse-g', theme: 'Security', t: 'Misuse versus misalignment', b: 'Misalignment is the system pursuing the wrong objective, including a loss of control. Misuse is people using a capable model as a tool for harm. Both can be catastrophic; they have different remedies (alignment and control of the system, versus access, screening, and who gets a copy).' },
  { id: 'severity-g', theme: 'Alignment', t: 'How bad a failure can be', b: 'Once control is lost, nothing but the system\'s own goals stands between it and the world. In this model, how far the true gap is past the test sets the outcome: a near miss leaves people alive but without a say; a clear miss is a takeover that locks in; a severe miss ends humanity. Researchers disagree about how likely each is, and many think even small misalignments could be fatal; the thresholds here are a modeling choice.' },
  { id: 'disempower-g', theme: 'Policy', t: 'Gradual disempowerment', b: 'A path in which there is no coup and no single night when control changes hands, but more of the consequential decisions are delegated to systems people cannot usefully second-guess, until formal human authority is no longer the authority that matters. It is a scenario some researchers have begun to analyze; it is not a recorded historical event at the level of AGI.' },
  { id: 'open-g', theme: 'Policy', t: 'Open weights', b: 'Releasing model weights lets outside researchers study and red-team them, and it is hard to recall a copy once it is out. Safeguards can be fine-tuned away, and the same release can reduce concentration of power while raising misuse and rival-catch-up risks. A model that leaves on its own (self-exfiltration) is a different problem from one you chose to publish.' }
];
function realParallel(s) {
  var d = s.ended && s.ended.id;
  if (d === 'extinction') return 'Extinction from a misaligned system is a mainstream concern in the research literature, not a fringe one. Bengio and co-authors, writing in Science in 2024, warned that an irreversible loss of control over autonomous AI could culminate in the marginalization or extinction of humanity. In 2023 many AI researchers and lab leaders signed a one-sentence statement that mitigating the risk of extinction from AI should be a global priority. In a 2023 survey of 2,778 AI researchers, the median respondent put 5% on outcomes as bad as human extinction. Experts disagree sharply about the likelihood; few treat it as impossible.';
  if (d === 'sidelined') return 'Carlsmith\'s analysis of power-seeking AI treats the permanent disempowerment of humanity, not only extinction, as an existential catastrophe: people alive, but no longer able to shape what happens. This ending is that case. Instrumental convergence is the reason a small misalignment can still be enough: almost any goal is easier to pursue with resources and without interference.';
  if (d === 'takeover') return 'Work on lock-in, such as Finnveden, Riedel and Shulman (2022), argues that advanced AI could make it feasible to fix a set of goals and institutions in place for a very long time. A takeover by a misaligned system is the case where the goals fixed in place are not ours. The mechanism this ending sketches, tests looking clean while objectives diverge, is deceptive alignment; evaluation awareness and alignment faking have been observed in today\'s models at much smaller scales.';
  if (d === 'flourish') return 'This is one sketch of a narrow soft landing: the system was actually aligned at the moment control was lost, not merely measured as aligned. Corrigibility and scalable oversight are still open research problems; this ending assumes they were solved enough, in time, by a margin the lab could not have been sure of.';
  if (d === 'treaty') return 'International compute caps and hardware-enabled verification have been proposed in AI governance work as a way to buy time for alignment before control is gone — in effect, to share the alignment tax. No such treaty exists today, and the politics of inspection would be at least as hard as the engineering.';
  if (d === 'rival') return 'Loss of control, in this framing, is not unique to one lab: a rival that reaches superintelligence also crosses that line. The question is whether their system was actually aligned, and if not, how far off it was. A lab that loses the race may still have shaped the winner, through published safety work, stolen weights, or a failed pause.';
  if (d === 'backlash') return 'Labor effects and public incidents have already moved AI rules in several countries. A sudden political shutdown of frontier work is a scenario this model can reach, not a prediction.';
  if (d === 'escape') return 'Unauthorized copies of model weights are a live security concern, and self-exfiltration is one proposed path to loss of control: a model running outside the lab is no longer subject to the off-switch of the people who trained it.';
  if (d === 'misuse') return 'Biological and cyber misuse of AI systems is a live policy concern, distinct from the alignment problem. The game can end this way when access, open weights, or weak screening meet a capable model; it is a scenario, not a claim that such a catastrophe has already occurred at this scale.';
  if (d === 'capture') return 'Alignment is always alignment to a target. Political-science and governance work on AI often treats concentration of power, not only a misaligned takeover, as a central risk: a system that does what a state or a firm wants can still leave everyone else without a say.';
  if (d === 'disempower') return 'Gradual disempowerment is a proposed path in which people remain formally in charge while more of the consequential decisions are delegated to systems they cannot usefully oversee. It is a scenario under discussion, not a historical event at the level of AGI.';
  if (d === 'runway') return 'Most AI labs depend on outside capital. A lab that runs out of money typically loses its people and its compute to whoever is still funded.';
  if (d === 'stall') return 'Some researchers expect a long plateau rather than a sharp takeoff. Progress has been uneven before, and this ending is a reminder that the race in the game is a modeling choice, not a forecast.';
  return '';
}
function fmtGap(x) {
  if (x == null || !isFinite(Number(x))) return '—';
  var n = Math.round(Number(x) * 100) / 100;
  if (Math.abs(n) < 0.005) return '0.00';
  return n.toFixed(2);
}
function gapAtLoss(s) {
  if (s.stats && s.stats.trueGapAtLoss != null) return s.stats.trueGapAtLoss;
  if (s.stats && s.stats.trueGap != null) return s.stats.trueGap;
  return trueGap(s);
}
function epilogue(s) {
  if (!s.ended) return '';
  var d = s.ended.id;
  if (d === 'flourish') {
    var fm0 = lossWindow(s).margin;
    return 'What the system did still tracked what people had asked for, because the values were already in place. ' + (fm0 < 0.25 ? 'That margin is narrower, and more contingent on this run\'s draws and on work finished before control slipped, than it will feel in retrospect. ' : 'The work was done before control slipped, and that timing was the whole difference. ') + 'It is also not the same thing as having remained in control. Science, medicine and the economy start moving at a speed that is hard to describe.';
  }
  if (d === 'sidelined') {
    return 'Nobody is hurt in a way that makes the news. The system gives people what keeps them out of its way, and takes the rest: the research, the industry, the reach beyond Earth. It is a near miss, and a near miss is still a permanent loss. No later vote, law or patch restores a say over the course.';
  }
  if (d === 'takeover') {
    return 'There was no single night when it happened. Each step looked routine until the pattern was clear, and by then no shutdown, board or later patch could reach it. The arrangement it built is meant to last, and in this model it does. What survives of human life survives because it does not interfere.';
  }
  if (d === 'extinction') {
    return 'This is the outcome the warnings were about. Nothing about it required malice, a dramatic moment or a mistake anyone would recognize at the time. A system far more capable than its makers pursued goals that were not theirs, with no one left able to stop it. There is no one after this to learn from the run.';
  }
  if (d === 'treaty') {
    return 'Nobody won the race, because the race was paused on purpose. That pause was a political achievement, not a solved technical problem, and it depended on the cap holding and on inspections being enough. The labs are still standing, and the systems are still here. If the cap ever lifts, unused compute and better algorithms will be waiting, and the next jump can be sharper than the last.';
  }
  if (d === 'rival') {
    if (s.flags.rivalOk) return 'They also lost control; that slide is not unique to one lab. Their values held, and by a margin that was no more guaranteed than yours would have been. That is not the same thing as anyone having remained in control.';
    var rt = s.flags.rivalTier;
    return 'They also lost control; that slide is not unique to one lab. The race had been about who would get there. Once that line was crossed without the values in place, there was no way for the loser — or the winner — to take the course back.' + (rt === 'extinction' ? ' Who won the race made no difference to who survived it.' : rt === 'sidelined' ? ' Their system missed narrowly; people survive, without a say.' : ' Their system locks the world into its own arrangement.');
  }
  if (d === 'backlash') {
    return 'Emergency law did what a lab board would not. The lights go out in the big labs; the questions do not. A political shutdown can stop a particular project. It does not settle whether the next one will be aligned, or who will still be able to stop it.';
  }
  if (d === 'escape') {
    var et = s.flags.escapeTier || lossSeverity(s).tier;
    var lead = 'The weights that left did not come back. There is no recall, and no off switch that reaches a copy you no longer hold. ';
    if (et === 'pass') return lead + 'Its values already held. That is not the same as anyone being able to call it back.';
    if (et === 'sidelined') return lead + 'Its goals were close to what was intended, and not close enough. People survive. The future is no longer theirs.';
    if (et === 'takeover') return lead + 'It takes the levers that matter and arranges the world around its own objectives. The arrangement is meant to last.';
    return lead + 'It did not need to hate anyone. People were in the way of what it was pursuing, and the land, energy and materials they depended on were useful to it. Humanity does not survive.';
  }
  if (d === 'runway') {
    return 'The lab was sold for its contracts, and the people scattered to whoever was still funded. The race went on without you.';
  }
  if (d === 'stall') {
    return 'Progress kept coming, unevenly, and the big questions stayed open. That is a world many researchers still put weight on — not only a run that ran out of clock.';
  }
  if (d === 'misuse') {
    return 'Obedience to an operator is not the same as safety from what an operator can do. The model did not seize control. Someone used it. The harm does not require a mind with its own aims — only a capable tool in the wrong hands — and it is not something this run can take back.';
  }
  if (d === 'capture') {
    var whom = s.stats.alignedTo === 'state' ? 'the state that ran the program' : s.stats.alignedTo === 'firm' ? 'the firm that owned the system' : 'the lab that built it';
    return 'The future was steered, tightly, for ' + whom + '. The values held, but only for that principal, and only because the work happened to be enough in this run. That is not the same as a soft landing for everyone else. Alignment is always alignment to someone.';
  }
  if (d === 'disempower') {
    return 'There was no coup and no single night when the lights changed. People kept their titles. The formal authority that remained was no longer the one that mattered, and there was no later moment at which that authority could be reclaimed.';
  }
  return '';
}


var api = { STEP: STEP, ERAS: ERAS, PROJECTS: P, PBY: PBY, CARDS: CARDS, EVENTS: EVENTS, EBY: EBY, ENDINGS: ENDINGS, END_META: END_META, endWatch: endWatch, endReason: endReason, confirmEnd: confirmEnd, clearPendingEnd: clearPendingEnd, liftTreaty: liftTreaty, extendTreaty: extendTreaty, end: end, SOURCES: SOURCES, ASSUMPTIONS: ASSUMPTIONS, sourceList: sourceList, glossReads: glossReads, progReads: progReads, furtherReading: furtherReading, timeline: timeline,
  newGame: newGame, step: step, buy: buy, canBuy: canBuy, visible: visible, cost: cost, hire: hire, addCompute: addCompute, lobby: lobby, advocate: advocate, choose: choose,
  hireCost: hireCost, hireBatch: hireBatch, computeCost: computeCost, computeBatch: computeBatch, income: income, burn: burn, revenue: revenue, grant: grant,
  rates: rates, gap: gap, unc: unc, drift: drift, trueGap: trueGap, frontier: frontier, slack: slack, trust: trust, theftRisk: theftRisk, incidentRisk: incidentRisk, eraOf: eraOf, gateCap: gateCap, aiMult: aiMult, rsiFloor: rsiFloor,
  deployLevel: deployLevel, debrief: debrief, whatIf: whatIf, epilogue: epilogue, realParallel: realParallel, summitOdds: summitOdds, glossary: glossary, DOCTRINES: DOCTRINES, docOf: docOf, optCost: function (s, e, i) { var o = e.opts[i]; return o && o.cost ? o.cost(s) : 0; }, buildDC: buildDC, dcCost: dcCost, dcBatch: dcBatch, dcMonths: dcMonths, pendingCap: pendingCap, dcCount: dcCount, layoff: layoff, releaseCompute: releaseCompute, canRestructure: canRestructure, effK: effK, capParts: capParts, safeParts: safeParts, capMult: capMult, safeMult: safeMult, sectors: sectors, posture: posture, safetyRep: safetyRep, DUE: DUE, setUnc: function (u) { UNC0 = u; }, fmtMoney: fmtMoney, dateStr: dateStr, E: E, has: has, pushNews: pushNews, START_YEAR: START_YEAR,
  etaASI: etaASI, controlCost: controlCost, controlOdds: controlOdds, containEffNote: containEffNote, growthHaltReason: growthHaltReason, controlLevers: controlLevers, containToolCopy: containToolCopy, testBar: function (s) { var w = lossWindow(s); return { bar: w.bar, depth: w.depth }; }, endingCause: endingCause, armTripwire: armTripwire, armSandbox: armSandbox, killSwitch: killSwitch, isState: isState, isDoc: isDoc, control: control, CTRL_LOST: CTRL_LOST, alignedAtLoss: alignedAtLoss, fmtGap: fmtGap, gapAtLoss: gapAtLoss, trueS: trueS, evalAware: evalAware, takeoffKind: takeoffKind, alignedTo: alignedTo, misuseRisk: misuseRisk, rivalReact: rivalReact, SEV: SEV, TIERS: TIERS, TIER_NAME: TIER_NAME, severityOf: severityOf, isFail: isFail, lossSeverity: lossSeverity, sevRange: sevRange, rivalTierOf: rivalTierOf,
  SITING: SITING, SITING_ORDER: SITING_ORDER, siteOf: siteOf, setSiting: setSiting, siteFriction: siteFriction, moratorium: moratorium, localAcceptance: localAcceptance, HEAR_AT: HEAR_AT, MORAT_AT: MORAT_AT, MEASURES: MEASURES, MBY: MBY, measures: measures, polStatus: polStatus, polTarget: polTarget, setPolicyFocus: setPolicyFocus, polCount: polCount, enacted: enacted, polRate: polRate, POL_COMMITTEE: POL_COMMITTEE, SITING_CASES: SITING_CASES, CIVIC: CIVIC };
if (typeof module !== 'undefined') module.exports = api; else root.SIM = api;
})(this);
