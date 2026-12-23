import {
  Mic,
  Paperclip,
  ArrowUp,
  LoaderCircle,
  AlertCircle,
  FileText,
  ImageIcon,
  ChevronDown,
  X,
} from "lucide-react";
import { useEffect, useState, useRef } from "react";
import sendMessage from "../features/sendMessage.js";
import createConversation from "../features/createConversation.js";
import editConversation from "../features/editConversation.js";
import { useDispatch, useSelector, useStore } from "react-redux";
import {
  addConversation,
  setConversationTitle,
  setSelectedConversation,
} from "../redux/conversationSlice.js";
import {
  addMessage,
  appendToLastMessage,
  setArtifacts,
  setIsLoading,
} from "../redux/messageSlice.js";
import { updateCredits } from "../redux/userSlice.js";

// ChatIput Component
export default function ChatInput({ initialPrompt, onResetPrompt }) {
  const [value, setValue] = useState("");
  // const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const dispatch = useDispatch();
  const store = useStore();
  const { selectedConversation } = useSelector((state) => state.conversation);
  const { isLoading } = useSelector((state) => state.message);
  const [selectedAgent, setSelectedAgent] = useState("auto");
  const [isAgentMenuOpen, setIsAgentMenuOpen] = useState(false);
  const agentMenuRef = useRef(null);
  const lastConsumedPrompt = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const fileRef = useRef();
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);
  const textBeforeMic = useRef("");
  const textareaRef = useRef(null);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      let transcript = "";

      for (let index = 0; index < event.results.length; index++) {
        transcript += event.results[index][0].transcript;
      }

      setValue(textBeforeMic.current + transcript);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    return () => recognition.abort();
  }, []);

  function toggleMic() {
    if (!recognitionRef.current) {
      alert("Speech recognition not supported.");
      return;
    }
    if (listening) {
      recognitionRef.current.stop();
      setListening(false);
    } else {
      textBeforeMic.current = value.trim() ? `${value.trim()} ` : "";
      recognitionRef.current.start();
      setListening(true);
    }
  }

  useEffect(() => {
    function handleClickOutside(e) {
      if (agentMenuRef.current && !agentMenuRef.current.contains(e.target)) {
        setIsAgentMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!initialPrompt) {
      lastConsumedPrompt.current = null;
      return;
    }

    if (lastConsumedPrompt.current === initialPrompt) return;

    lastConsumedPrompt.current = initialPrompt;

    setValue(initialPrompt);
    textareaRef.current?.focus();
    onResetPrompt?.();
  }, [initialPrompt, onResetPrompt]);

  async function handleSendMessage() {
    const prompt = value.trim();

    if (!prompt || isLoading) return;

    recognitionRef.current?.abort();
    dispatch(setIsLoading(true));
    setErrorMessage("");
    setValue("");

    try {
      let currentConv = selectedConversation;

      if (!currentConv?._id) {
        const newConv = await createConversation();
        if (newConv && newConv._id) {
          dispatch(addConversation(newConv));
          dispatch(setSelectedConversation(newConv));
          currentConv = newConv;
        } else {
          throw new Error("Unable to create a new conversation");
        }
      }

      if (currentConv && currentConv.title === "New Chat") {
        const truncatedTitle =
          prompt.length > 20 ? prompt.slice(0, 20) + "..." : prompt;
        await editConversation(currentConv._id, truncatedTitle);
        dispatch(
          setConversationTitle({
            conversationId: currentConv._id,
            newTitle: truncatedTitle,
          }),
        );
      }

      const userAttachments = selectedFiles.map((file) => ({
        name: file.name,
        url: URL.createObjectURL(file),
        fileType: file.type === "application/pdf" ? "pdf" : "image",
      }));

      dispatch(
        addMessage({
          role: "user",
          content: prompt,
          attachments: userAttachments,
        }),
      );

      const formData = new FormData();
      formData.append("prompt", prompt);
      formData.append("conversationId", currentConv?._id);
      formData.append("agent", selectedAgent);
      for (const file of selectedFiles) {
        formData.append("files", file);
      }
      setSelectedFiles([]);

      const data = await sendMessage(formData, (token) => {
        const openId = store.getState().conversation.selectedConversation?._id;
        if (openId !== currentConv._id) return;
        dispatch(appendToLastMessage(token));
      });

      dispatch(setIsLoading(false));

      if (data) {
        if (data.credits !== undefined) {
          dispatch(updateCredits(data.credits));
        }

        // The reply is already saved; only render it if its conversation is still open
        const openId = store.getState().conversation.selectedConversation?._id;
        if (openId !== currentConv._id) return;

        const receivedArtifacts = Array.isArray(data?.artifacts)
          ? data.artifacts
          : Array.isArray(data?.artifact)
            ? data.artifact
            : data?.artifact
              ? [data.artifact]
              : [];

        dispatch(
          addMessage({
            role: "assistant",
            content: data.answer,
            images: data.images || [],
            artifacts: receivedArtifacts,
          }),
        );

        if (receivedArtifacts.length > 0) {
          dispatch(setArtifacts(receivedArtifacts));
        }
      }
    } catch (error) {
      console.error("[Chat-Input-Error]", {
        status: error.response?.status,
        message: error.message,
        data: error.response?.data,
      });
      setValue((prev) => prev || prompt);
      setSelectedFiles(selectedFiles);
      setErrorMessage(
        error?.response?.data?.message ||
          "Unable to send message. Please try again.",
      );
    } finally {
      dispatch(setIsLoading(false));
    }
  }

  const agents = [
    { id: "auto", label: "Auto", hint: "Picks the right agent" },
    { id: "chat", label: "Chat", hint: "General questions" },
    { id: "coding", label: "Coding", hint: "Write and fix code" },
    { id: "image", label: "Image", hint: "Create pictures" },
    { id: "pdf", label: "PDF", hint: "Create a PDF" },
    { id: "ppt", label: "PPT", hint: "Create a slide deck" },
    { id: "search", label: "Search", hint: "Look things up online" },
    { id: "vision", label: "Vision", hint: "Ask about an image" },
    { id: "pdfRAG", label: "PDF RAG", hint: "Ask about your PDF" },
  ];

  const currentAgent = agents.find((a) => a.id === selectedAgent) || agents[0];

  return (
    <div className="relative w-full px-3 md:px-6 pt-2 pb-4 shrink-0">
      {errorMessage && (
        <div
          role="alert"
          className="max-w-3xl mx-auto mb-2.5 px-3 py-2 rounded-2xl bg-danger/10 border border-danger/30 text-danger text-[13px] flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle size={14} className="shrink-0" />
            <span className="min-w-0 break-words">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage("")}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="max-w-3xl mx-auto flex flex-col bg-surface rounded-[26px] px-2 pt-3 pb-2 focus-within:ring-2 focus-within:ring-accent">
        {selectedFiles.length > 0 && (
          <div className="flex flex-wrap gap-2 px-2 pb-3">
            {selectedFiles.map((file, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-fill text-xs text-ink-soft"
              >
                {file.type === "application/pdf" ? (
                  <FileText size={14} />
                ) : file.type.startsWith("image/") ? (
                  <ImageIcon size={14} />
                ) : (
                  <FileText size={14} />
                )}

                <span className="max-w-[160px] truncate">{file.name}</span>

                <button
                  type="button"
                  onClick={() =>
                    setSelectedFiles(selectedFiles.filter((_, i) => i !== idx))
                  }
                  aria-label={`Remove ${file.name}`}
                  className="hover:text-danger cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          aria-label="Message prompt"
          placeholder="Ask me anything..."
          rows={2}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          className="w-full field-sizing-content min-h-14 max-h-48 bg-transparent px-3 pb-1 outline-none resize-none text-base md:text-[15px] placeholder:text-ink-muted leading-relaxed [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            {/* Agent Dropdown */}
            <div
              ref={agentMenuRef}
              onKeyDown={(e) => e.key === "Escape" && setIsAgentMenuOpen(false)}
              className="relative"
            >
              <button
                type="button"
                onClick={() => setIsAgentMenuOpen((prev) => !prev)}
                aria-expanded={isAgentMenuOpen}
                aria-haspopup="true"
                className="flex items-center gap-1.5 h-8 pl-3.5 pr-2.5 rounded-full text-[13px] font-semibold bg-highlight text-on-highlight hover:opacity-90 transition-opacity cursor-pointer"
              >
                {currentAgent.label}
                <ChevronDown size={13} />
              </button>

              {isAgentMenuOpen && (
                <div className="absolute left-0 bottom-full mb-3 z-50 w-[min(292px,calc(100vw-40px))] max-h-[60dvh] overflow-y-auto overscroll-contain p-1.5 rounded-[22px] bg-raised shadow-xl">
                  {agents.map((agent) => {
                    const isActive = selectedAgent === agent.id;

                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => {
                          setSelectedAgent(agent.id);
                          setIsAgentMenuOpen(false);
                        }}
                        aria-pressed={isActive}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-full text-left text-sm transition-colors cursor-pointer ${
                          isActive
                            ? "bg-highlight text-on-highlight"
                            : "hover:bg-hover"
                        }`}
                      >
                        <span className="w-16 shrink-0 font-semibold">
                          {agent.label}
                        </span>
                        <span
                          className={`text-[13px] ${isActive ? "" : "text-ink-muted"}`}
                        >
                          {agent.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Paper-Clip Button */}
            <input
              type="file"
              accept=".pdf,image/*"
              multiple
              hidden
              ref={fileRef}
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                setSelectedFiles((prev) => [...prev, ...files]);
                e.target.value = ""; // so the same file can be picked again
              }}
            />
            <button
              type="button"
              title="Attach file"
              aria-label="Attach file"
              disabled={isLoading}
              onClick={() => fileRef.current.click()}
              className="flex items-center justify-center w-8 h-8 rounded-full text-ink-muted hover:bg-hover transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Paperclip size={16} />
            </button>
            {/* MicroPhone Button */}
            <button
              onClick={toggleMic}
              type="button"
              title="Voice input"
              aria-label="Voice input"
              disabled={isLoading}
              className={`flex items-center justify-center w-8 h-8 rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed
              ${listening ? "bg-danger text-app" : "text-ink-muted hover:bg-hover"}`}
            >
              <Mic size={16} />
            </button>
          </div>

          <button
            type="button"
            title={isLoading ? "Sending message..." : "Send message"}
            aria-label={isLoading ? "Sending message" : "Send message"}
            disabled={!value.trim() || isLoading}
            onClick={handleSendMessage}
            className={`flex items-center justify-center w-8 h-8 rounded-full transition-colors ${
              value.trim() && !isLoading
                ? "bg-accent text-on-accent hover:opacity-90 cursor-pointer"
                : "bg-fill text-ink-muted cursor-not-allowed"
            }`}
          >
            {isLoading ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <ArrowUp size={17} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
