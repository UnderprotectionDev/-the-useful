type SetupClient = "codex" | "claude";

const quote = (argument: string) => `'${argument.replaceAll("'", "'\\''")}'`;

const launch = [
  "set +x",
  "client=$1 server=$2 key_env=$3 endpoint=$4",
  "shift 4",
  'command -v "$client" >/dev/null || { printf "%s is not installed.\\n" "$client" >&2; exit 1; }',
  // Bash 3 can print the read prompt before applying its silent flag.
  "tty_state=$(stty -g </dev/tty) || exit 1",
  `trap 'stty "$tty_state" </dev/tty' EXIT`,
  "trap 'exit 1' HUP INT TERM",
  "stty -echo </dev/tty || exit 1",
  'IFS= read -r -p "Paste the connection credential, then press Enter: " "$key_env" </dev/tty || exit 1',
  'stty "$tty_state" </dev/tty || exit 1',
  "trap - EXIT HUP INT TERM",
  'printf "\\n"',
  `[ -n "\${!key_env}" ] || { printf "A connection credential is required.\\n" >&2; exit 1; }`,
  'export "$key_env"',
  // Never keep a same-named entry that points elsewhere without saying so.
  'if current=$("$client" mcp get "$server" 2>/dev/null); then case $current in *"$endpoint"*) ;; *) printf "%s has another endpoint. Remove it with: %s mcp remove %s\\n" "$server" "$client" "$server" >&2; exit 1 ;; esac; else "$client" mcp "$@" || exit $?; fi',
  'exec "$client"',
].join("; ");

export const connectionSetupCommand = (
  client: SetupClient,
  endpoint: string,
  connectionId: string
) => {
  const suffix = connectionId.replaceAll(/[^a-z0-9]/giu, "").toLowerCase();
  const server = `useful-parts-${suffix}`;
  const keyEnv = `TUP_AGENT_KEY_${suffix.toUpperCase()}`;
  const args =
    client === "codex"
      ? ["add", server, "--url", endpoint, "--bearer-token-env-var", keyEnv]
      : [
          "add-json",
          "--scope",
          "local",
          server,
          JSON.stringify({
            type: "http",
            url: endpoint,
            headers: { Authorization: `Bearer \${${keyEnv}}` },
          }),
        ];

  return `bash -c ${[
    launch,
    "useful-parts-setup",
    client,
    server,
    keyEnv,
    endpoint,
    ...args,
  ]
    .map(quote)
    .join(" ")}`;
};
