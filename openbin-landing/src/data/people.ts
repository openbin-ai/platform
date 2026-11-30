// Everyone the About page thanks. Handles are X handles; each card links to
// x.com/<handle>. Order matters inside each list.

export const founder = { handle: '@oneandonlyhusam', name: 'Bytecode Assassin', role: 'Founder' }

// The people who run the project day to day alongside the founder.
// Pwnie is deliberately first.
export const coreTeam: { handle: string; name: string; role: string; what: string }[] = [
  {
    handle: '@0xpwnie', name: 'Pwnie', role: 'Core team',
    what: 'Built the Discord and brought a huge share of the community in. Whatever the project needs that day, Pwnie is usually the one doing it.',
  },
  {
    handle: '@JuluisKStar', name: 'Choppery', role: 'CTF lead · OBA captain',
    what: 'Organizes every OpenBin CTF and captains OBA, the OpenBin CTF team.',
  },
  {
    handle: '@LxlxIxlxlxL', name: 'rootkittie', role: 'OBA team MVP',
    what: 'A volunteer since beta and the standout player on OBA, the OpenBin CTF team.',
  },
]

// OBA, the OpenBin CTF team. Captain first.
export const obaTeam: { handle: string; name?: string; badge?: string }[] = [
  { handle: '@JuluisKStar', name: 'Choppery', badge: 'Captain' },
  { handle: '@oneandonlyhusam', name: 'Bytecode Assassin' },
  { handle: '@0xpwnie', name: 'Pwnie' },
  { handle: '@MyuraASM' },
  { handle: '@shellexpert1' },
  { handle: '@LxlxIxlxlxL', name: 'rootkittie', badge: 'MVP' },
]

// Researchers who privately reported a vulnerability that we then fixed.
// Add a row per report, newest first. `x` and `github` are bare usernames.
// Keep `what` to the bug class and the date: no exploit detail.
export const securityThanks: { handle: string; x?: string; github?: string; what: string }[] = [
  {
    handle: 'rootsud0',
    x: 'rootsud0',
    what: 'Found and privately reported an account takeover vulnerability. Fixed November 2026.',
  },
  {
    handle: 'athm32',
    x: 'athm32',
    github: 'athm32',
    what: 'Found and privately reported a critical path traversal bug in the platform API. Fixed November 2026.',
  },
]

// The beta researchers who carried the community: answering questions in
// Discord and publishing public research. The core team above came out of
// this list and is not repeated here.
export const hallOfFame: { handle: string; name: string }[] = [
  { handle: '@Loserlarping', name: 'Larp' },
  { handle: '@kernelstub', name: 'Prepakis Georgios' },
  { handle: '@noth1ng_real', name: 'http' },
]

export const xUrl = (handle: string) => `https://x.com/${handle.replace(/^@/, '')}`
