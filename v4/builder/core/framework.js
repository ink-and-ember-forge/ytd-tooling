// The Leadership and Management Framework, and the rules for mapping a programme to it. The ids are what a page's HTML holds, so they
// never change; the wording can (it is provisional until the framework's owner confirms it).
// Must every programme on the pathways directory be mapped before its code can be taken? Not yet: set this to true when the team
// is ready. (A hub never needs it.)
export const FRAMEWORK_REQUIRED = false;

export const STAGES = [["0", "Fundamentals"], ["1", "Stage 1"], ["2", "Stage 2"], ["3", "Stage 3"], ["4", "Stage 4"]];
export const stageName = (id) => STAGES.find(([s]) => s === id)?.[1] ?? "";

const domain = (id, name, ...competencies) => ({ id, name, competencies: competencies.map((text, i) => [`${id}-${i + 1}`, text]) });
export const AREAS = [
  { name: "Personal impact", domains: [
    domain("productivity", "Personal productivity and wellbeing", "Prioritise for personal productivity", "Develop personal safety and wellbeing strategies", "Commit to continuing professional development"),
    domain("communicating", "Communicating well", "Communicate with clarity and purpose", "Encourage open dialogue and feedback", "Influence, negotiate and manage upwards"),
    domain("integrity", "Responsibility and integrity", "Take accountability for my actions", "Be visible, transparent and present", "Manage with civility and compassion"),
  ] },
  { name: "Managing people and resources", domains: [
    domain("teams", "Building teams", "Build engagement", "Make sure people feel safe in the workplace", "Manage challenges"),
    domain("performance", "Performance and delivery", "Provide clear purpose, vision and deliverables", "Manage and measure performance", "Manage conflict and sensitive conversations"),
    domain("efficiency", "Efficiency and effectiveness", "Allocate and optimise the use of resources", "Maximise outputs and get best value for public money", "Use data, evidence and critical thinking"),
  ] },
  { name: "Delivering across health and care", domains: [
    domain("quality", "Improving quality", "Respond to safety concerns, needs and preferences", "Personalise care", "Implement policies and ensure good governance"),
    domain("innovation", "Innovation and improvement", "Drive continuous improvement and innovation", "Transform through technology and innovation", "Support others through change"),
    domain("collaboration", "Working collaboratively", "Build relationships", "Lead a collaborative team", "Share good practice"),
  ] },
];
export const COMPETENCIES = AREAS.flatMap((a) => a.domains.flatMap((d) => d.competencies.map(([id]) => id)));

const inOrder = (ids) => COMPETENCIES.filter((id) => (ids ?? []).includes(id));

// Up to two secondary stages, and with the primary they make one unbroken run (2 and 3, or 1, 2 and 3; never 1 and 3).
function run(primary, secondary) {
  const wanted = new Set((secondary ?? []).map(Number));
  const taken = [];
  let low = Number(primary), high = low, grew = true;
  while (grew && taken.length < 2) {
    grew = false;
    for (const next of [low - 1, high + 1]) {
      if (taken.length < 2 && wanted.has(next)) {
        taken.push(next);
        low = Math.min(low, next);
        high = Math.max(high, next);
        grew = true;
      }
    }
  }
  return taken.sort((a, b) => a - b).map(String);
}

// A programme's mapping, tidied so the rules always hold. A secondary stage has the primary's competencies less the ones dropped
// for it, and never none: that is why only the dropped ones are remembered (tick a primary one again and it comes back).
export function mapping(v) {
  const primary = STAGES.some(([s]) => s === v.stagePrimary) ? v.stagePrimary : "";
  if (!primary) return { primary: "", secondary: [], competencies: [], stages: {} };
  const competencies = inOrder(v.competencies);
  const secondary = run(primary, v.stageSecondary);
  const stages = Object.fromEntries(secondary.map((s) => {
    const kept = competencies.filter((id) => !(v.dropped?.[s] ?? []).includes(id));
    return [s, kept.length ? kept : competencies];
  }));
  return { primary, secondary, competencies, stages };
}
export const isMapped = (v) => { const m = mapping(v); return !!m.primary && m.competencies.length > 0; };

// Can this secondary stage be ticked or unticked without breaking the run or passing two?
export function canToggleSecondary(primary, secondary, stage) {
  if (!primary || stage === primary) return false;
  const next = secondary.includes(stage) ? secondary.filter((s) => s !== stage) : [...secondary, stage];
  return next.length <= 2 && run(primary, next).length === next.length;
}
