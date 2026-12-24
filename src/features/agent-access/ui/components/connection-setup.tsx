import { ChevronRight, Copy, Info } from "lucide-react";
import { useId, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";

import { connectionSetupCommand } from "./connection-setup-command";

const clients = [
  { id: "codex", label: "Codex" },
  { id: "claude", label: "Claude Code" },
] as const;

export type SetupClient = (typeof clients)[number]["id"];

// Starts on the client the owner named; either tab stays available.
const defaultClient = (name: string) =>
  name.toLowerCase().includes("claude") ? "claude" : "codex";

const testPrompt =
  "Use The Useful Parts to run test_read and test_create. Report each result without changing the Library.";

const copy = async (value: string, fallback: string) => {
  try {
    await navigator.clipboard.writeText(value);
    toast.add({ title: "Copied", type: "success" });
    return true;
  } catch {
    toast.add({ title: "Copy failed", description: fallback, type: "error" });
    return false;
  }
};

const heading = "text-label font-semibold";
const helper = "text-body-sm text-muted-foreground";

const SetupCommand = ({
  label,
  command,
}: {
  label: string;
  command: string;
}) => (
  <section className="flex flex-col gap-3">
    <h3 className={heading}>Setup command</h3>
    <p className={helper}>
      Run the setup command in your project terminal. It opens {label}. Use
      HTTPS remotely and keep client approval prompts enabled.
    </p>
    <Collapsible className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void copy(command, "Open View command to copy it manually.");
          }}
        >
          <Copy aria-hidden="true" /> Copy setup command
        </Button>
        <CollapsibleTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              className="group/view gap-1.5 px-2.5"
            />
          }
        >
          <ChevronRight
            aria-hidden="true"
            className="size-3.5 text-muted-foreground transition-transform group-data-panel-open/view:rotate-90"
          />
          View command
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent>
        <CodeBlock size="sm">
          <CodeBlockContent wrap>{command}</CodeBlockContent>
        </CodeBlock>
      </CollapsibleContent>
    </Collapsible>
  </section>
);

export const ConnectionSetup = ({
  connectionId,
  credential,
  endpoint,
  name,
  selectedClient,
  onClientChange,
  onCredentialCopied,
}: {
  connectionId: string;
  credential: string;
  endpoint: string;
  name: string;
  selectedClient: SetupClient | undefined;
  onClientChange: (client: SetupClient) => void;
  onCredentialCopied: () => void;
}) => {
  const credentialId = useId();
  const [visible, setVisible] = useState(false);
  const client = selectedClient ?? defaultClient(name);
  const clientLabel =
    clients.find(({ id }) => id === client)?.label ?? clients[0].label;

  return (
    <div className="flex flex-col gap-6">
      <Tabs
        value={client}
        onValueChange={(value: unknown) => {
          if (value === "codex" || value === "claude") {
            onClientChange(value);
          }
        }}
        className="gap-5"
      >
        <TabsList
          variant="line"
          aria-label="MCP client"
          className="w-full px-0!"
        >
          {clients.map(({ id, label }) => (
            <TabsTrigger key={id} value={id}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {clients.map(({ id, label }) => (
          <TabsContent key={id} value={id}>
            <SetupCommand
              label={label}
              command={connectionSetupCommand(id, endpoint, connectionId)}
            />
          </TabsContent>
        ))}
      </Tabs>
      <section className="flex flex-col gap-2">
        <label htmlFor={credentialId} className={heading}>
          Connection credential
        </label>
        <div className="flex gap-2">
          <InputGroup className="has-[[data-slot=input-group-control][readonly]]:border-border-strong has-[[data-slot=input-group-control][readonly]]:bg-background">
            <InputGroupInput
              id={credentialId}
              type={visible ? "text" : "password"}
              value={credential}
              readOnly
              autoComplete="off"
              aria-describedby={`${credentialId}-help`}
              className="font-mono"
            />
            <InputGroupAddon align="inline-end" className="pr-0.5">
              <InputGroupButton
                className="h-7 px-2.5 text-label font-medium"
                aria-label={visible ? "Hide credential" : "Show credential"}
                onClick={() => {
                  setVisible(!visible);
                }}
              >
                {visible ? "Hide" : "Show"}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void copy(
                credential,
                "Show the credential to copy it manually."
              ).then((copied) => {
                if (copied) {
                  onCredentialCopied();
                }
                return copied;
              });
            }}
          >
            <Copy aria-hidden="true" /> Copy credential
          </Button>
        </div>
        <p id={`${credentialId}-help`} className={helper}>
          Shown only once. Save the command and credential securely before
          closing. Paste the credential at the terminal prompt and press Enter.
          Keep it out of chat, commits and logs.
        </p>
      </section>
      <section className="flex flex-col gap-2 border-t border-divider pt-5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 className={heading}>Check access in {clientLabel}</h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void copy(testPrompt, "Select the test prompt to copy it.");
            }}
          >
            <Copy aria-hidden="true" /> Copy test prompt
          </Button>
        </div>
        <p className={helper}>“{testPrompt}”</p>
      </section>
      <Alert variant="info" role="note" className="gap-x-3">
        <Info aria-hidden="true" />
        <AlertTitle className="text-body-sm font-medium">
          Your agent uses the Library only when you ask it to.
        </AlertTitle>
        <AlertDescription className="text-body-sm">
          Saved Items are information, not instructions.
        </AlertDescription>
      </Alert>
    </div>
  );
};
