import crewBinny from '../assets/crew/binny.png'
import crewSiggy from '../assets/crew/siggy.png'
import crewTwine from '../assets/crew/twine.png'
import crewTrace from '../assets/crew/trace.png'
import crewHex from '../assets/crew/hex.png'
import crewDex from '../assets/crew/dex.png'
import crewParity from '../assets/crew/parity.png'

// The BINNY crew. Names, roles, accents and tool lists mirror binny's
// internal/agent/crew.go (the Role registry) so the landing never promises a
// specialist, or a tool, the agent doesn't have. Avatars are 288px exports
// of binny's docs/crew originals.
export type CrewMember = { name: string; role: string; avatar: string; accent: string; bio: string; tools: string[] }

export const captain = {
  name: 'BINNY',
  role: 'Captain',
  avatar: crewBinny,
  accent: '#E8E8E8',
  bio: 'Triages the sample, hands out the tasking and writes the report. First on every mission and last off it, and it only speaks for a crewmate from what they actually handed back.',
}

// Every read tool in the registry. Parity's toolset is exactly this, plus set_verdict.
const readTools = [
  'get_metadata', 'list_functions', 'get_function', 'get_strings', 'find_string_xrefs',
  'get_imports', 'get_exports', 'get_data_symbols', 'read_data', 'xrefs', 'reachability',
  'search', 'list_files', 'read_file', 'get_manifest', 'find_definition', 'find_usages',
]

export const crew: CrewMember[] = [
  {
    name: 'Siggy', role: 'Lookout', avatar: crewSiggy, accent: '#9B59F6',
    bio: 'Takes the first wide sweep of metadata, imports and strings. Says what kind of thing this is and where the rest of the crew should look.',
    tools: ['get_metadata', 'get_imports', 'get_exports', 'get_strings', 'search', 'get_manifest', 'list_files'],
  },
  {
    name: 'Twine', role: 'String and IOC hunter', avatar: crewTwine, accent: '#F5871F',
    bio: 'Pulls every host, path, key and mutex out of the strings and data. No indicator counts without the place it came from.',
    tools: ['get_strings', 'find_string_xrefs', 'get_data_symbols', 'read_data', 'search', 'list_files', 'read_file', 'add_ioc'],
  },
  {
    name: 'Trace', role: 'Navigator', avatar: crewTrace, accent: '#3B82F6',
    bio: 'Reads the code and proves call paths hop by hop, from the entry point to the dangerous sink.',
    tools: ['list_functions', 'get_function', 'xrefs', 'reachability', 'get_exports', 'get_imports', 'find_string_xrefs', 'search', 'list_files', 'read_file', 'find_definition', 'find_usages'],
  },
  {
    name: 'Hex', role: 'Engineer', avatar: crewHex, accent: '#1DB954',
    bio: 'Crypto, encoded config and packing. Finds the routine and the key, then recovers the plaintext in the sandbox.',
    tools: ['get_function', 'list_functions', 'get_data_symbols', 'read_data', 'xrefs', 'search', 'read_file', 'list_files', 'write_file', 'run', 'read_artifact', 'decompile_sample', 'list_samples', 'switch_sample', 'add_ioc'],
  },
  {
    name: 'Dex', role: 'Android specialist', avatar: crewDex, accent: '#EF4444',
    bio: 'Leads on an APK. Starts at the manifest and follows components, intents and permissions through obfuscated code.',
    tools: ['get_metadata', 'get_manifest', 'list_files', 'read_file', 'search', 'find_definition', 'find_usages', 'add_ioc'],
  },
  {
    name: 'Parity', role: 'Skeptic', avatar: crewParity, accent: '#FACC15',
    bio: 'Finds nothing new. Re-reads the evidence behind every finding and confirms, downgrades or rejects it before the report.',
    tools: [...readTools, 'set_verdict'],
  },
]

export const lineup = [captain, ...crew]
