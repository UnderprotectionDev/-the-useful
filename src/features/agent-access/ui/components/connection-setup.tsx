import { Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";

const copyCredential = async (credential: string) => {
  try {
    await navigator.clipboard.writeText(credential);
    toast.add({ title: "Copied", type: "success" });
  } catch {
    toast.add({
      title: "Copy failed",
      description: "Select the credential to copy it manually.",
      type: "error",
    });
  }
};

export const ConnectionSetup = ({
  credential,
  endpoint,
}: {
  credential: string;
  endpoint: string;
}) => (
  <div className="space-y-4">
    <p className="text-sm">
      Keep this credential private. It is shown only once. Save it securely
      before closing this dialog.
    </p>
    <div className="space-y-2">
      <Label htmlFor="connection-credential">Connection credential</Label>
      <div className="flex gap-2">
        <Input
          id="connection-credential"
          value={credential}
          readOnly
          autoComplete="off"
          className="min-w-0 font-mono"
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void copyCredential(credential);
          }}
        >
          <Copy aria-hidden="true" /> Copy
        </Button>
      </div>
    </div>
    <p className="text-sm text-muted-foreground">
      Supply the credential as <code>TUP_AGENT_KEY</code> in the local client
      environment using your secret manager. Never paste it in an agent prompt,
      commit it, or include it in logs. Use HTTPS when connecting remotely.
    </p>
    <div className="space-y-2">
      <h3 className="font-semibold">Codex</h3>
      <pre className="rounded-md border bg-muted p-3 text-xs wrap-anywhere whitespace-pre-wrap">
        {`codex mcp add useful-parts --url ${endpoint} --bearer-token-env-var TUP_AGENT_KEY`}
      </pre>
      <p className="text-sm text-muted-foreground">
        Start Codex with the variable available in its environment.
      </p>
    </div>
    <div className="space-y-2">
      <h3 className="font-semibold">Claude Code</h3>
      <p className="text-sm text-muted-foreground">
        Add this server entry to the project’s <code>.mcp.json</code> (merge
        with existing servers), then start Claude Code with the variable set.
      </p>
      <pre className="rounded-md border bg-muted p-3 text-xs wrap-anywhere whitespace-pre-wrap">
        {JSON.stringify(
          {
            mcpServers: {
              "useful-parts": {
                type: "http",
                url: endpoint,
                headers: { Authorization: `Bearer \${TUP_AGENT_KEY}` },
              },
            },
          },
          null,
          2
        )}
      </pre>
    </div>
    <p className="rounded-md border bg-card p-3 text-sm">
      Tell your agent to consult the Library only when explicitly requested by
      the user. Keep normal client approval prompts enabled. This connection
      currently offers permission test operations only; they do not read or
      change Library data.
    </p>
  </div>
);
