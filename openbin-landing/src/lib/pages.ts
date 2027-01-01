import type { SitePage } from '../../../shared/seo/sites'

/** Search tags per page: applied in the browser and written into the built HTML. */
export const PAGES = {
  home: {
    path: '/',
    title: 'OpenBin — Free AI Decompiler & Online Reverse Engineering Platform',
    description:
      'Free, open-source AI platform for reverse engineering and decompilation. Analyze malware in native binaries, Android APKs, npm & PyPI packages, PowerShell and shell scripts — right in your browser. Collaborate with researchers, publish findings, bring your own LLM key.',
  },
  binny: {
    path: '/binny',
    title: 'BINNY — open source AI agent for reverse engineering | OpenBin',
    description:
      'BINNY is an open source agent harness for reverse engineering: tools, playbooks, a sealed sandbox and local Ghidra. Bring Claude, GPT, Gemini or a local model. Terminal and desktop app for macOS, Linux and Windows.',
  },
  crew: {
    path: '/crew',
    title: 'Meet the crew — BINNY\'s specialist agents | OpenBin',
    description:
      'BINNY is a captain with a crew of six specialist agents: Siggy, Twine, Trace, Hex, Dex and Parity. Each has one job and only the tools that job needs.',
  },
  plugins: {
    path: '/plugins',
    title: 'BINNY plugins: give the agent new hardware and tools | OpenBin',
    description:
      'Browse free plugins for BINNY, the open source reverse-engineering agent. Each one adds tools, skills and sometimes a new crew member.',
  },
  about: {
    path: '/about',
    title: 'About — The Open Binary Project | OpenBin',
    description:
      'OpenBin is a free, open source (AGPL) platform for collaborative reverse engineering. Meet the founder, the core team, the OBA CTF team and the researchers who make it safer.',
  },
  contact: {
    path: '/contact',
    title: 'Contact — OpenBin',
    description:
      'Get in touch with the Open Binary Project: sponsorship, partnerships, press and general questions.',
  },
} satisfies Record<string, SitePage>

export const pages: SitePage[] = Object.values(PAGES)
