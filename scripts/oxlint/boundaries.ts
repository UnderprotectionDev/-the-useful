import path from "node:path";

interface ModuleNode {
  source?: { type: string; value?: unknown } | null;
}

interface RuleContext {
  physicalFilename: string;
  report: (descriptor: {
    node: ModuleNode;
    messageId: string;
    data: Record<string, string>;
  }) => void;
}

const SERVER_ONLY =
  /(?:^|\/)(?:db|server)(?:\/|$)|\.server(?:\.[cm]?[jt]sx?)?$/u;
const CLIENT_FILE = /\.client\.[cm]?[jt]sx?$/u;

const resolveSource = (filename: string, source: string) => {
  if (source.startsWith("@/")) {
    return `src/${source.slice(2)}`;
  }
  if (source.startsWith(".")) {
    const absolute = path.resolve(path.dirname(filename), source);
    return path.relative(process.cwd(), absolute).replaceAll("\\", "/");
  }
  return null;
};

const noServerImportInClient = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Client-only modules must not import server-only modules (*.server.*, server/ or db/).",
    },
    messages: {
      serverImport:
        "Client-only module imports server-only '{{source}}'. Move the shared code to an environment-neutral module.",
    },
    schema: [],
  },
  create(context: RuleContext) {
    const filename = context.physicalFilename.replaceAll("\\", "/");
    if (!CLIENT_FILE.test(filename)) {
      return {};
    }
    const check = (node: ModuleNode) => {
      const { source } = node;
      if (source?.type !== "Literal" || typeof source.value !== "string") {
        return;
      }
      const target = resolveSource(filename, source.value);
      if (target !== null && SERVER_ONLY.test(target)) {
        context.report({
          node,
          messageId: "serverImport",
          data: { source: source.value },
        });
      }
    };
    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
    };
  },
};

const plugin = {
  meta: { name: "useful-parts" },
  rules: { "no-server-import-in-client": noServerImportInClient },
};

export default plugin;
