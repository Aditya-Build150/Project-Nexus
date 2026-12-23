import ts from "typescript";

const SUPPORTED_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx"]);
const MAX_SOURCE_CHARS = 100_000;

export function analyzeSource({ code, language, fileName }) {
  if (typeof code !== "string" || !code.trim()) {
    return { ok: false, error: "Add some code before running diagnostics." };
  }
  if (code.length > MAX_SOURCE_CHARS) {
    return { ok: false, error: "Code is too large. The current limit is 100,000 characters." };
  }

  const extensionByLanguage = {
    typescript: ".ts",
    tsx: ".tsx",
    javascript: ".js",
    javascriptreact: ".jsx"
  };
  const extension = extensionByLanguage[language];
  if (!extension) {
    return { ok: false, error: "This analyzer currently supports JavaScript, JSX, TypeScript and TSX." };
  }

  const safeName = typeof fileName === "string" && /^[\w.-]+$/.test(fileName)
    ? fileName
    : `main${extension}`;
  const normalizedName = safeName.endsWith(extension) ? safeName : `main${extension}`;
  const sourceFile = ts.createSourceFile(normalizedName, code, ts.ScriptTarget.Latest, true,
    extension.includes("x") ? ts.ScriptKind.TSX :
      extension === ".ts" ? ts.ScriptKind.TS : ts.ScriptKind.JS);

  const syntactic = sourceFile.parseDiagnostics.map(diagnostic =>
    formatDiagnostic(diagnostic, sourceFile));
  let semantic = [];

  if (extension === ".ts" || extension === ".tsx") {
    const options = {
      noEmit: true,
      strict: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.ReactJSX,
      skipLibCheck: true
    };
    const host = ts.createCompilerHost(options);
    const originalGetSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (name, languageVersion, onError, shouldCreateNewSourceFile) =>
      name === normalizedName
        ? sourceFile
        : originalGetSourceFile(name, languageVersion, onError, shouldCreateNewSourceFile);
    host.fileExists = ((original) => name => name === normalizedName || original(name))(host.fileExists.bind(host));
    host.readFile = ((original) => name => name === normalizedName ? code : original(name))(host.readFile.bind(host));
    const program = ts.createProgram([normalizedName], options, host);
    semantic = ts.getPreEmitDiagnostics(program)
      .filter(diagnostic => diagnostic.file?.fileName === normalizedName)
      .map(diagnostic => formatDiagnostic(diagnostic, sourceFile));
  }

  const diagnostics = [...syntactic, ...semantic];
  return {
    ok: true,
    language,
    diagnostics,
    errorCount: diagnostics.filter(item => item.category === "error").length,
    warningCount: diagnostics.filter(item => item.category === "warning").length,
    checkedBy: "TypeScript compiler API",
    executed: false
  };
}

function formatDiagnostic(diagnostic, sourceFile) {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
  const start = diagnostic.start ?? 0;
  const position = sourceFile.getLineAndCharacterOfPosition(start);
  return {
    code: diagnostic.code,
    category: diagnostic.category === ts.DiagnosticCategory.Error ? "error" : "warning",
    message,
    line: position.line + 1,
    column: position.character + 1
  };
}
