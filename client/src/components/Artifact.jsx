import { useState, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Copy,
  Check,
  Download,
  Maximize2,
  Minimize2,
  Layers,
  X,
} from "lucide-react";
import SyntaxHighlighter from "react-syntax-highlighter";
import {
  setArtifactOpen,
  setActiveArtifactIndex,
  setActiveFileIndex,
} from "../redux/messageSlice.js";
import { codeTheme } from "../lib/codeTheme.js";

// Helper to deduce language for syntax highlighter
function getLanguageFromFilename(filename = "") {
  const ext = filename.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "js":
    case "jsx":
      return "javascript";
    case "ts":
    case "tsx":
      return "typescript";
    case "html":
      return "html";
    case "css":
    case "scss":
      return "css";
    case "json":
      return "json";
    case "py":
      return "python";
    case "cpp":
    case "c":
    case "h":
    case "hpp":
      return "cpp";
    case "sql":
      return "sql";
    case "sh":
    case "bash":
      return "bash";
    case "md":
      return "markdown";
    default:
      return "javascript";
  }
}

function downloadSingleFile(filename, content) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.split("/").pop() || "code.txt";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function Artifact() {
  const dispatch = useDispatch();
  const { artifacts, isArtifactOpen, activeArtifactIndex, activeFileIndex } =
    useSelector((state) => state.message);

  const [copiedFile, setCopiedFile] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const artifactList = useMemo(() => {
    return Array.isArray(artifacts) ? artifacts : artifacts ? [artifacts] : [];
  }, [artifacts]);

  const currentArtifact = artifactList[activeArtifactIndex] || artifactList[0];
  const files = currentArtifact?.files || [];
  const currentFile = files[activeFileIndex] || files[0];

  const currentLanguage = currentFile?.name
    ? getLanguageFromFilename(currentFile.name)
    : "javascript";

  async function handleCopyCurrentFile() {
    if (!currentFile?.content) return;
    await navigator.clipboard.writeText(currentFile.content);
    setCopiedFile(true);
    setTimeout(() => setCopiedFile(false), 2000);
  }

  async function handleCopyAllFiles() {
    if (!files.length) return;
    const combined = files
      .map(
        (f) =>
          `// ==========================================\n// File: ${f.name}\n// ==========================================\n\n${f.content}\n`,
      )
      .join("\n\n");
    await navigator.clipboard.writeText(combined);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  }

  function handleDownloadCurrent() {
    if (!currentFile?.content) return;
    downloadSingleFile(currentFile.name, currentFile.content);
  }

  // Panel closed — Nav.jsx Open code button handles re-opening
  if (!isArtifactOpen || !currentArtifact) {
    return null;
  }

  return (
    <aside
      className={`h-full border-l border-code-line flex flex-col overflow-hidden shrink-0 bg-code text-code-ink ${
        isFullscreen
          ? "fixed inset-0 w-full z-50"
          : "fixed inset-y-0 right-0 z-40 w-full sm:w-[480px] md:w-[540px] lg:static lg:z-20 lg:w-[420px] xl:w-[620px]"
      }`}
    >
      {/* Top Header */}
      <div className="h-14 pl-4 pr-2.5 bg-code-bar flex items-center justify-between gap-3 shrink-0">
        <h2 className="text-sm font-semibold truncate">
          {currentArtifact.title || "Code Artifact"}
        </h2>

        {/* Action Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {currentFile && (
            <>
              <button
                onClick={handleCopyCurrentFile}
                title="Copy current file content"
                className="flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium bg-code-tab hover:bg-code-line transition-colors cursor-pointer"
              >
                {copiedFile ? (
                  <>
                    <Check size={13} />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} />
                    <span className="hidden sm:inline">Copy</span>
                  </>
                )}
              </button>

              <button
                onClick={handleDownloadCurrent}
                title={`Download ${currentFile.name}`}
                className="w-8 h-8 rounded-full text-code-muted hover:bg-hover flex items-center justify-center transition-colors cursor-pointer"
              >
                <Download size={14} />
              </button>
            </>
          )}

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen View"}
            className="w-8 h-8 rounded-full text-code-muted hover:bg-hover flex items-center justify-center transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>

          <button
            onClick={() => dispatch(setArtifactOpen(false))}
            title="Close"
            className="w-8 h-8 rounded-full text-code-muted hover:bg-hover flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Multi-Artifact switcher if conversation produced more than 1 artifact */}
      {artifactList.length > 1 && (
        <div className="px-3 pb-2 bg-code-bar flex items-center gap-1 overflow-x-auto shrink-0">
          {artifactList.map((art, idx) => (
            <button
              key={art.id || idx}
              onClick={() => dispatch(setActiveArtifactIndex(idx))}
              className={`px-3 py-1 rounded-full text-xs shrink-0 transition-colors cursor-pointer ${
                activeArtifactIndex === idx
                  ? "bg-highlight text-on-highlight"
                  : "text-code-muted hover:bg-hover"
              }`}
            >
              {art.title || `Artifact ${idx + 1}`}
            </button>
          ))}
        </div>
      )}

      {/* File Tab Bar */}
      <div className="px-2.5 pb-2 bg-code-bar border-b border-code-line flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-0.5 overflow-x-auto flex-1 min-w-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {files.map((file, idx) => {
            const isActive = activeFileIndex === idx;
            const fileNameOnly = file.name?.split("/").pop() || file.name;

            return (
              <button
                key={file.name || idx}
                onClick={() => dispatch(setActiveFileIndex(idx))}
                title={file.name}
                className={`px-3 py-1.5 rounded-full text-[13px] shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? "bg-code-tab font-semibold"
                    : "text-code-muted hover:text-code-ink"
                }`}
              >
                {fileNameOnly}
              </button>
            );
          })}
        </div>

        {files.length > 1 && (
          <button
            onClick={handleCopyAllFiles}
            title="Copy all project files"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs text-code-muted hover:bg-hover transition-colors shrink-0 cursor-pointer"
          >
            {copiedAll ? <Check size={12} /> : <Layers size={12} />}
            <span>{copiedAll ? "All Copied" : "Copy All"}</span>
          </button>
        )}
      </div>

      {/* Code Viewer */}
      <div className="flex-1 overflow-auto">
        {currentFile?.content ? (
          <SyntaxHighlighter
            language={currentLanguage}
            style={codeTheme}
            showLineNumbers
            wrapLongLines={false}
            customStyle={{
              margin: 0,
              padding: "16px",
              fontSize: "12.5px",
              lineHeight: "1.65",
              minHeight: "100%",
            }}
            lineNumberStyle={{
              color: "var(--color-code-muted)",
              paddingRight: "16px",
              userSelect: "none",
            }}
          >
            {currentFile.content}
          </SyntaxHighlighter>
        ) : (
          <div className="p-8 text-center text-xs text-code-muted">
            Empty file.
          </div>
        )}
      </div>
    </aside>
  );
}
