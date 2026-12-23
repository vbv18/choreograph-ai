import { useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, ExternalLink, X, Code2, FileText } from "lucide-react";
import { useDispatch } from "react-redux";
import SyntaxHighlighter from "react-syntax-highlighter";
import {
  setArtifacts,
  setActiveArtifactIndex,
  setArtifactOpen,
} from "../redux/messageSlice.js";
import { isSafeUrl, sanitizeImageUrl } from "../utils/url.js";
import { copyToClipboard } from "../utils/clipboard.js";
import { codeTheme } from "../lib/codeTheme.js";

export default function MessageBubble({
  role,
  content,
  images = [],
  artifacts = [],
  attachments = [],
}) {
  const dispatch = useDispatch();
  const isUser = role === "user";
  const [lightBox, setLightBox] = useState(null);
  const [copiedCode, setCopiedCode] = useState("");
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [failedImages, setFailedImages] = useState(() => new Set());

  async function handleCopyButton(code) {
    try {
      await copyToClipboard(code);
      setCopiedCode(code);

      setTimeout(() => {
        setCopiedCode("");
      }, 4000);
    } catch {
      alert("Could not copy. Please try again.");
    }
  }

  async function handleCopyMessage() {
    try {
      await copyToClipboard(content || "");
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2000);
    } catch {
      alert("Could not copy. Please try again.");
    }
  }

  function handleImageError(src) {
    setFailedImages((prev) => {
      const next = new Set(prev);
      next.add(src);
      return next;
    });
  }

  return (
    <div className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
      {attachments.length > 0 && (
        <div
          className={`flex flex-wrap gap-2 mb-2 max-w-[80%] ${
            isUser ? "justify-end" : "justify-start"
          }`}
        >
          {attachments.map((att, idx) => {
            const isImg =
              att.fileType === "image" ||
              att.name?.match(/\.(jpg|jpeg|png|gif|webp|svg)$/i);

            if (isImg) {
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setLightBox(att.url)}
                  className="rounded-xl cursor-zoom-in hover:opacity-90 transition-opacity"
                >
                  <img
                    src={att.url}
                    alt={att.name || "attachment"}
                    className="w-16 h-16 rounded-xl object-cover border border-line bg-fill"
                  />
                </button>
              );
            }

            return (
              <a
                key={idx}
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-surface hover:bg-fill text-xs text-ink-soft transition-colors max-w-[220px]"
                title={att.name}
              >
                <FileText size={16} className="text-ink-muted shrink-0" />
                <span className="truncate">{att.name}</span>
              </a>
            );
          })}
        </div>
      )}

      <div
        className={`text-[15px] break-words
          ${
            isUser
              ? "w-fit max-w-[80%] px-4.5 py-2.5 rounded-[22px] bg-bubble leading-relaxed"
              : "w-full font-dyslexic leading-[1.8]"
          }`}
      >
        {images.length > 0 && (
          <div className="flex flex-wrap gap-3 mb-4">
            {images.map((img, index) => {
              const safeSrc = sanitizeImageUrl(img);

              if (!safeSrc) return null;

              return failedImages.has(safeSrc) ? (
                <div
                  key={`${safeSrc}-${index}`}
                  className="w-40 h-28 rounded-xl border border-line bg-fill flex items-center justify-center text-xs text-ink-muted"
                >
                  Image unavailable
                </div>
              ) : (
                <button
                  key={`${safeSrc}-${index}`}
                  type="button"
                  onClick={() => setLightBox(safeSrc)}
                  className="rounded-xl cursor-zoom-in hover:opacity-90 transition-opacity"
                >
                  <img
                    src={safeSrc}
                    alt={`Generated image ${index + 1}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => handleImageError(safeSrc)}
                    className="w-40 h-28 rounded-xl object-cover border border-line"
                  />
                </button>
              );
            })}
          </div>
        )}

        <Markdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ children }) => (
              <h1 className="text-xl font-bold mt-8 mb-4">{children}</h1>
            ),
            h2: ({ children }) => (
              <h2 className="text-lg font-bold mt-7 mb-3">{children}</h2>
            ),
            h3: ({ children }) => (
              <h3 className="text-base font-bold mt-6 mb-3">{children}</h3>
            ),
            p: ({ children }) => (
              <p className="mb-3 last:mb-0 whitespace-pre-wrap break-words">
                {children}
              </p>
            ),
            ul: ({ children }) => (
              <ul className="list-disc pl-5 space-y-1 my-2 marker:text-marker">
                {children}
              </ul>
            ),
            ol: ({ children }) => (
              <ol className="list-decimal pl-5 space-y-1 my-2">{children}</ol>
            ),
            table: ({ children }) => (
              <div className="overflow-x-auto my-4">
                <table className="min-w-full border border-line">
                  {children}
                </table>
              </div>
            ),
            th: ({ children }) => (
              <th className="border border-line bg-surface px-3 py-2 text-left">
                {children}
              </th>
            ),
            td: ({ children }) => (
              <td className="border border-line px-3 py-2 text-left">
                {children}
              </td>
            ),
            a: ({ href, children }) => {
              const safe = isSafeUrl(href);

              if (!safe) return <span>{children}</span>;

              return (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent-ink underline"
                >
                  {children}
                  <ExternalLink size={14} className="inline ml-1" />
                </a>
              );
            },
            code: ({ className, children }) => {
              const value = String(children).trim();

              if (!className && !value.includes("\n")) {
                return (
                  <code className="px-1.5 py-0.5 rounded bg-hover text-[0.9em]">
                    {value}
                  </code>
                );
              }

              const language = className?.replace("language-", "") || "text";

              return (
                <div className="my-4 overflow-hidden rounded-2xl border border-code-line">
                  <div className="flex items-center justify-between px-4 py-2 font-sans text-xs text-code-muted bg-code-bar border-b border-code-line">
                    <span>{language}</span>
                    <button
                      onClick={() => handleCopyButton(value)}
                      className="flex items-center gap-1 cursor-pointer"
                    >
                      {copiedCode === value ? (
                        <>
                          <Check size={14} />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          Copy
                        </>
                      )}
                    </button>
                  </div>

                  <SyntaxHighlighter
                    language={language}
                    style={codeTheme}
                    wrapLongLines
                    showLineNumbers
                    lineNumberStyle={{ color: "var(--color-code-muted)" }}
                    customStyle={{
                      margin: 0,
                      padding: "16px",
                      fontSize: "13px",
                    }}
                  >
                    {value}
                  </SyntaxHighlighter>
                </div>
              );
            },
            img: ({ src, alt }) => {
              const safeSrc = sanitizeImageUrl(src);

              if (!safeSrc) return null;

              return failedImages.has(safeSrc) ? (
                <span className="text-xs text-ink-muted">
                  Image unavailable
                </span>
              ) : (
                <img
                  src={safeSrc}
                  alt={alt || ""}
                  loading="lazy"
                  onError={() => handleImageError(safeSrc)}
                  referrerPolicy="no-referrer"
                  className="max-w-full rounded-xl"
                />
              );
            },
          }}
        >
          {content || ""}
        </Markdown>

        {!isUser && Array.isArray(artifacts) && artifacts.length > 0 && (
          <div className="space-y-2 mt-4 font-sans leading-normal">
            {artifacts.map((art, artIdx) => (
              <div
                key={art?.id || artIdx}
                className="p-2.5 pl-3 rounded-[20px] bg-surface"
              >
                {/* Header row: icon + title + Open button */}
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center bg-bubble text-accent-ink">
                    <Code2 size={17} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate">
                      {art?.title || "Code Artifact"}
                    </div>
                    <div className="text-xs text-ink-muted">
                      {art?.files?.length || 0}{" "}
                      {art?.files?.length === 1 ? "file" : "files"},{" "}
                      {art?.framework || art?.language || "Code"}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      dispatch(setArtifacts(artifacts));
                      dispatch(setActiveArtifactIndex(artIdx));
                      dispatch(setArtifactOpen(true));
                    }}
                    className="px-4 py-2 rounded-full text-[13px] font-semibold text-accent-ink bg-raised hover:bg-fill transition-colors shrink-0 cursor-pointer"
                  >
                    Open
                  </button>
                </div>

                {/* Inline notes display */}
                {Array.isArray(art?.notes) && art.notes.length > 0 && (
                  <ul className="mt-2.5 pt-2.5 pl-4 border-t border-line space-y-1 list-disc text-xs text-ink-muted">
                    {art.notes.map((note, noteIdx) => (
                      <li key={noteIdx}>{note}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {content?.trim() && (
        <button
          type="button"
          onClick={handleCopyMessage}
          title={copiedMessage ? "Copied" : "Copy message"}
          aria-label={copiedMessage ? "Copied" : "Copy message"}
          className={`mt-1 p-1.5 rounded-full text-ink-muted hover:bg-hover transition-colors cursor-pointer ${
            isUser ? "" : "-ml-1.5"
          }`}
        >
          {copiedMessage ? <Check size={14} /> : <Copy size={14} />}
        </button>
      )}

      {lightBox && (
        <div
          role="dialog"
          aria-label="Image preview"
          onClick={() => setLightBox(null)}
          onKeyDown={(e) => e.key === "Escape" && setLightBox(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 cursor-zoom-out"
        >
          <button
            autoFocus
            aria-label="Close image"
            className="cursor-pointer absolute top-5 right-5 text-white/80 hover:text-white bg-white/10 rounded-full p-2"
          >
            <X />
          </button>
          <img
            src={lightBox}
            alt=""
            className="max-w-[90vw] max-h-[85vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
