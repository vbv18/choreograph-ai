import {
  Mic,
  MicOff,
  Paperclip,
  Send,
  LoaderCircle,
  AlertCircle,
  Code2,
  MessageSquare,
  Zap,
  FileText,
  Presentation,
  ImageIcon,
  Search,
  Eye,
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

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lan = "en-US";
    recognition.interimResults = true;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      let transcript = "";

      for (
        let index = event.resultIndex;
        index < event.results.length;
        index++
      ) {
        transcript += event.results[index][0].transcript;
      }

      setValue(transcript);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
  }, []);

  function toggleMic() {
    if (!recognitionRef.current) {
      alert("Speech recognition not supported.");
    }
    if (listening) {
      recognitionRef.current.stop();
      setListening(false);
    } else {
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
    onResetPrompt?.();
  }, [initialPrompt, onResetPrompt]);

  async function handleSendMessage() {
    const prompt = value.trim();

    if (!prompt || isLoading) return;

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
      if (fileRef.current) fileRef.current.value = "";

      const data = await sendMessage(formData, (token) => {
        const openId = store.getState().conversation.selectedConversation?._id;
        if (openId !== currentConv._id) return;
        dispatch(appendToLastMessage(token));
      });

      dispatch(setIsLoading(false));

      if (data) {
        if (data.credits) {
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
      setValue(prompt);
      setErrorMessage(
        error?.response?.data?.message ||
          "Unable to send message. Please ensure backend services are running.",
      );
    } finally {
      dispatch(setIsLoading(false));
    }
  }

  const agents = [
    {
      id: "auto",
      icon: Zap,
      label: "Auto",
    },
    {
      id: "chat",
      icon: MessageSquare,
      label: "Chat",
    },
    {
      id: "coding",
      icon: Code2,
      label: "Coding",
    },
    {
      id: "image",
      icon: ImageIcon,
      label: "Image",
    },
    {
      id: "pdf",
      icon: FileText,
      label: "PDF",
    },
    {
      id: "ppt",
      icon: Presentation,
      label: "PPT",
    },
    {
      id: "search",
      icon: Search,
      label: "Search",
    },
    {
      id: "vision",
      icon: Eye,
      label: "Vision",
    },
    {
      id: "pdfRAG",
      icon: FileText,
      label: "PDF RAG",
    },
  ];

  const currentAgentObj =
    agents.find((a) => a.id === selectedAgent) || agents[0];
  const CurrentAgentIcon = currentAgentObj.icon;

  return (
    <div className="relative w-full px-3 md:px-6 py-4 border-t border-white/[0.06] bg-[#0d0f14] shrink-0">
      {errorMessage && (
        <div className="max-w-4xl mx-auto mb-2.5 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle size={14} className="shrink-0 text-rose-400" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage("")}
            className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="max-w-4xl mx-auto flex flex-col gap-2 bg-white/[0.03] border border-white/[0.07] focus-within:border-white/[0.14] focus-within:bg-white/[0.04] rounded-2xl px-4 pt-3.5 pb-3 transition-colors">
        {selectedFiles.length > 0 && (
          <div className="flex flex-wrap gap-2 py-2">
            {selectedFiles.map((file, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-md bg-white/[0.08] text-xs text-slate-300"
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
                  className="hover:text-rose-400 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Responsive Mobile Agent Dropdown */}
        <div ref={agentMenuRef} className="relative md:hidden w-full">
          <button
            type="button"
            onClick={() => setIsAgentMenuOpen((prev) => !prev)}
            aria-expanded={isAgentMenuOpen}
            aria-haspopup="true"
            className="
              inline-flex items-center justify-between gap-2
              min-h-[24px] min-w-[72px]
              px-2 py-1.5
              rounded-xl
              text-sm font-semibold
              bg-gradient-to-r from-indigo-500 to-violet-600
              text-white
              border border-indigo-400/20
              shadow-lg shadow-indigo-500/20
              hover:brightness-110
              active:scale-[0.97]
              transition-all duration-200
              cursor-pointer
            "
          >
            <span className="flex items-center gap-2 min-w-0">
              <CurrentAgentIcon size={16} />
              <span className="truncate">{currentAgentObj.label}</span>
            </span>

            <ChevronDown
              size={15}
              className={`shrink-0 transition-transform duration-200 
                ${isAgentMenuOpen ? "rotate-180" : ""}`}
            />
          </button>

          {isAgentMenuOpen && (
            <div
              className="
                absolute left-0 bottom-full mb-3
                z-50
                w-[min(280px,calc(100vw-32px))]
                max-h-[min(60dvh,400px)]
                overflow-y-auto overscroll-contain
                rounded-2xl
                border border-white/10
                bg-[#171923]
                shadow-[0_12px_45px_rgba(0,0,0,0.65)]
                p-2
                animate-in fade-in slide-in-from-bottom-2 duration-200
              "
            >
              <div className="px-2.5 pt-2 pb-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">
                  Select an agent
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {agents.map((agent) => {
                  const isActive = selectedAgent === agent.id;
                  const Icon = agent.icon;

                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => {
                        setSelectedAgent(agent.id);
                        setIsAgentMenuOpen(false);
                      }}
                      aria-pressed={isActive}
                      className={`
                        flex items-center gap-2
                        min-w-0 min-h-[44px]
                        px-2.5 py-2.5
                        rounded-xl
                        text-left text-xs font-medium
                        transition-all duration-150
                        cursor-pointer
                        ${
                          isActive
                            ? "bg-indigo-500/20 text-indigo-300 border border-indigo-400/30"
                            : "text-slate-300 border border-transparent hover:bg-white/[0.07] active:bg-white/[0.1]"
                        }
                      `}
                    >
                      <Icon
                        size={16}
                        className={`shrink-0 ${
                          isActive ? "text-indigo-400" : "text-slate-400"
                        }`}
                      />

                      <span className="truncate">{agent.label}</span>

                      {isActive && (
                        <span className="ml-auto shrink-0 text-indigo-400 text-xs">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Desktop / tablet agent pills (>= md) */}
        <div className="hidden md:flex w-full gap-2 flex-wrap items-center">
          {agents.map((agent) => {
            const isActive = selectedAgent === agent.id;
            const Icon = agent.icon;

            return (
              <div
                key={agent.id}
                className={`
                  flex-shrink-0 inline-flex items-center gap-2
                  px-3.5 py-2 rounded-xl text-xs font-semibold
                  border transition-all duration-200 cursor-pointer
                  ${
                    isActive
                      ? "bg-gradient-to-r from-indigo-500 to-violet-600 text-white border-transparent shadow-md shadow-indigo-500/20"
                      : "bg-white/[0.03] text-slate-400 border-white/[0.07] hover:bg-white/[0.08] hover:text-white"
                  }
                `}
                onClick={() => setSelectedAgent(agent.id)}
              >
                <Icon
                  size={14}
                  className={`${isActive ? "text-white" : "text-slate-500"}`}
                />
                {agent.label}
              </div>
            );
          })}
        </div>

        <textarea
          aria-label="Message prompt"
          placeholder="Ask me anything..."
          rows={3}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={isLoading}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          className="w-full bg-transparent pt-4 outline-none resize-none text-[14px] text-slate-200 placeholder:text-slate-600 leading-relaxed [scrollbar-width:none] [&::-webkit-scrollbar]:hidden disabled:opacity-50"
        />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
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
              }}
            />
            <button
              type="button"
              title="Attach file"
              aria-label="Attach file"
              disabled={isLoading}
              onClick={() => fileRef.current.click()}
              className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-white/[0.05] border border-transparent hover:border-white/[0.06] transition-all duration-150 cursor-pointer"
            >
              <Paperclip size={15} />
            </button>
            {/* MicroPhone Button */}
            <button
              onClick={toggleMic}
              type="button"
              title="Voice input"
              aria-label="Voice input"
              disabled={isLoading}
              className={`flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-150 cursor-pointer 
              ${listening ? "bg-red-500 text-white" : "text-slate-600 hover:bg-white/[0.05]"}`}
            >
              {listening ? <Mic size={16} /> : <MicOff size={16} />}
            </button>
          </div>

          <button
            type="button"
            title={isLoading ? "Sending message..." : "Send message"}
            aria-label={isLoading ? "Sending message" : "Send message"}
            disabled={!value.trim() || isLoading}
            onClick={handleSendMessage}
            className={`flex items-center justify-center w-8 h-8 rounded-lg border-none transition-all duration-150 ${
              value.trim() && !isLoading
                ? "bg-linear-to-br from-indigo-500 to-violet-700 hover:opacity-90 text-white cursor-pointer"
                : "bg-white/[0.05] text-slate-600 cursor-not-allowed"
            }`}
          >
            {isLoading ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <Send size={16} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
