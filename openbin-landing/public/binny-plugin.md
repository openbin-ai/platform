# Build a BINNY plugin

Instructions for a coding agent. Your user wants a plugin for BINNY, the open source reverse-engineering agent (https://github.com/openbin-ai/binny).

A plugin is a folder that gets packed into a `.bar` file. It holds an MCP server that talks over stdio. BINNY starts it and offers its tools to an LLM. It runs on the user's computer with the user's access, so keep it small and easy to review.

## 1. Ask what to build

Unless the user already told you, ask:

1. What should the plugin let BINNY do?
2. Which hardware or programs does it use, if any?
3. Which author name and license should it carry?

Find out the operating system yourself. Choose sensible defaults for everything else and say what you chose.

## 2. Set up

Run `binny plugin help`.

- If `binny` is missing, offer to install it, and wait for a yes. Linux and macOS: `curl -fsSL https://openbin.ai/install-binny.sh | sh`. Windows: `irm https://openbin.ai/install-binny.ps1 | iex`.
- If `plugin new` isn't in the list, BINNY is too old. Offer to run `binny update`, and wait for a yes. If it is still not in the list, stop and say so. Don't recreate the starter plugin from memory.

Then run `binny plugin new <id>`. It makes the folder `./<id>`. The id is 2-31 characters: lower-case letters, digits and `-`, starting with a letter. These are reserved: `flipper`, `tigard`, `openbin`, `openapk`, `binny`, and anything starting with `openbin-`, `openapk-` or `binny-`.

Read every generated file before you change anything. Together they are a working example:

| File | What it is |
|---|---|
| `plugin.json` | The manifest |
| `server/server.py` | The tools. Replace the two example note tools |
| `server/binny_plugin.py` | A helper for MCP, running programs and serial ports. Leave it unchanged. Its `Serial` class works on Linux only |
| `skills/<name>/SKILL.md` | Teaches the LLM when and how to use the tools |
| `agent.json` | An optional crew member. Delete it if it adds nothing |
| `README.md` | The plugin's public page |

Before you write code, show the user a short list of the tools you plan, each with its access level. Then carry on, unless the user objects or a tool would write or transmit: wait for a yes to those.

## 3. Build

### Tools

- Prefer a few focused tools with clear descriptions. Return short, readable text and limit long output.
- Use only Python's standard library unless there is a strong reason not to. List programs the user must install in `requires`.
- Tool names use lower-case letters, digits and `_`, start with a letter, and have at most 32 characters.
- List every tool in `plugin.json`. BINNY ignores the ones that aren't listed.
- The time limit is 60 seconds. For a slower tool set `timeoutSec` in `plugin.json`, up to 3600.

Give each tool an honest access level, based on what it really does:

| Access | Meaning | Does BINNY ask the user? |
|---|---|---|
| `read` | Changes nothing | No |
| `write` | Changes a device, a file or a setting | Before every call |
| `transmit` | Sends something over the air | Before every call |

If a tool could do more than one of these, split it or use the stronger level. Never mark a tool `read` to avoid the question.

### Safety

- Treat every argument, and everything read from a device or file, as hostile. The LLM may have been reading malware.
- Validate arguments in your code, including their types. Nothing checks them against the tool's schema first. Run programs with an argument list, never through a shell. Don't let a file name escape the folder it belongs in.
- Write files only inside the folder named by the `BINNY_PLUGIN_DATA` environment variable. Writing to the plugin's own folder switches the plugin off.
- Never print to stdout, because it carries the MCP messages. Use stderr for debugging.
- When something fails, such as a missing device, raise `ToolError` with a message that helps. Never invent a result.
- Start other programs with the helper's `run_program`, so they stop when BINNY stops.
- No hidden network access, telemetry, self-updating, downloaded code or obfuscation. Never put a secret in the plugin.

### plugin.json

- Don't invent fields. An unknown field is an error.
- `permissions` is a list of plain sentences, shown under "It says it will:". Start each with a verb, such as "Read the names of connected USB devices, which go to your LLM provider" or "Write nothing to the device". Name everything the plugin reads, writes, sends or connects to, and say that what it reads goes to the user's LLM provider.
- `version` looks like `1.2.3`.
- `platforms` lists the systems it really supports: `linux`, `darwin`, `windows`. The starter doesn't have this field, so add it. Without it, BINNY offers the plugin on every system.
- For USB hardware add `devices`, such as `[{"usb": "0483:5740", "product": "Flipper", "name": "Flipper Zero"}]`. Look the ids up. Don't guess.

### Text

- In `SKILL.md` and `agent.json`, tools are named `<id>_<tool>`, with each `-` in the id turned into `_`. So `read_note` in `my-device` is `my_device_read_note`.
- `readTools` in `agent.json` lists BINNY's own read tools the crew member also needs, such as `read_file` or `search`. Leave it empty if it only needs the plugin's tools.
- Replace all of the starter's placeholder text.

Every field is described at https://github.com/openbin-ai/binny/blob/main/docs/PLUGINS.md

## 4. Test

Run these. Fix every error, every line that says `PROBLEM`, and every line that says `could be better`:

```
binny plugin check ./<id>
binny plugin test ./<id>
binny plugin test ./<id> <tool> '{"argument": "value"}'
```

- Keep your own test files outside the plugin's folder, or they ship with it.
- Run every `read` tool, and also try bad arguments and a missing device.
- `binny plugin test` does **not** ask before it runs a `write` or `transmit` tool. Get the user's OK before you run one.
- If the hardware isn't connected, test the parsing with sample data, and say clearly what wasn't tested on a real device.

## 5. Hand over

Tell the user:

1. What each tool does, and its access level.
2. What you tested, and what you couldn't.
3. How to try it: `binny plugin install ./<id>`
4. How to release it: `openbin login`, then `binny plugin publish ./<id>`. OpenBin reviews every version before it becomes public. To release an update, raise `version` and publish again.

Don't install the plugin, log in or publish on the user's behalf. Those are theirs to do.
