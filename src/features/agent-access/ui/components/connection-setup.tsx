import { Copy } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";

import { connectionSetupCommand } from "./connection-setup-command";

const clients = [
  { id: "codex", label: "Codex" },
  { id: "claude", label: "Claude Code" },
] as const;

const copy = async (value: string, fallback: string) => {
  try {
    await navigator.clipboard.writeText(value);
    toast.add({ title: "Copied", type: "success" });
  } catch {
    toast.add({ title: "Copy failed", description: fallback, type: "error" });
  }
};

export const ConnectionSetup = ({
  connectionId,
  credential,
  endpoint,
}: {
  connectionId: string;
  credential: string;
  endpoint: string;
}) => {
  const credentialId = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-4">
      <Tabs defaultValue="codex">
        <TabsList aria-label="MCP client">
          {clients.map(({ id, label }) => (
            <TabsTrigger key={id} value={id}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {clients.map(({ id, label }) => {
          const command = connectionSetupCommand(id, endpoint, connectionId);
          return (
            <TabsContent key={id} value={id} className="space-y-2">
              <p>
                Run the setup command in a terminal in your project. It uses
                Bash to configure and open {label}.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void copy(command, "Open View command to copy it manually.");
                }}
              >
                <Copy aria-hidden="true" /> Copy setup command
              </Button>
              <Collapsible>
                <CollapsibleTrigger
                  render={<Button type="button" variant="ghost" />}
                >
                  View command
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <CodeBlock size="sm" className="mt-2">
                    <CodeBlockContent wrap>{command}</CodeBlockContent>
                  </CodeBlock>
                </CollapsibleContent>
              </Collapsible>
            </TabsContent>
          );
        })}
      </Tabs>
      <div className="space-y-2">
        <Label htmlFor={credentialId}>Connection credential</Label>
        <p className="text-sm">
          Paste the credential at the terminal prompt and press Enter. It is
          shown only once. Save both the command and the credential securely
          before closing this dialog so you can use them again.
        </p>
        <div className="flex gap-2">
          <Input
            id={credentialId}
            type={visible ? "text" : "password"}
            value={credential}
            readOnly
            autoComplete="off"
            className="min-w-0 font-mono"
          />
          <Button
            type="button"
            variant="outline"
            aria-label={visible ? "Hide credential" : "Show credential"}
            onClick={() => {
              setVisible(!visible);
            }}
          >
            {visible ? "Hide" : "Show"}
          </Button>
          <Button
            type="button"
            variant="outline"
            aria-label="Copy credential"
            onClick={() => {
              void copy(credential, "Show the credential to copy it manually.");
            }}
          >
            <Copy aria-hidden="true" /> Copy
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Never paste the credential in an agent prompt, commit it, or include it
        in logs. Use HTTPS for remote connections. Keep client approval prompts
        enabled and consult the Library only when explicitly requested by the
        user.
      </p>
      <p className="text-sm text-muted-foreground">
        With Read permission, agents can explore Collections and search the
        Library.
      </p>
    </div>
  );
};
