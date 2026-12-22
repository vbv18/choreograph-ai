import { ArrowRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { useSelector } from "react-redux";
import { dummyPrompts } from "../lib/data.js";
import MessageBubble from "./MessageBubble.jsx";
import LoadingAnimation from "./LoadingAnimation.jsx";

export default function MessageList({ onSelectPrompt }) {
  const { selectedConversation } = useSelector((state) => state.conversation);

  const { messages, isLoading } = useSelector((state) => state.message);

  const messagesEndRef = useRef(null);

  const hasMessages = Array.isArray(messages) && messages.length > 0;
  const lastContent = messages?.at(-1)?.content; // follow streamed tokens

  useEffect(() => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    });
  }, [messages?.length, lastContent, isLoading]);

  return (
    <div className="flex-1 overflow-y-auto px-4 md:px-6 py-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-h-0">
      {!hasMessages || !selectedConversation ? (
        <div className="max-w-3xl min-h-full mx-auto flex flex-col justify-center gap-5 select-none">
          <h2 className="text-[32px] leading-tight font-semibold tracking-tight">
            What should we set in motion?
          </h2>

          <div className="flex flex-col gap-[3px] rounded-[20px] overflow-hidden">
            {dummyPrompts.map((prompt, index) => (
              <button
                key={index}
                type="button"
                onClick={() => onSelectPrompt?.(prompt)}
                className="w-full flex items-center justify-between gap-4 pl-4.5 pr-3.5 py-3 rounded-md bg-surface text-left text-[15px] font-medium hover:bg-fill transition-colors cursor-pointer"
              >
                {prompt}
                <ArrowRight size={15} className="shrink-0 text-ink-muted" />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="max-w-3xl mx-auto space-y-5">
          {messages.map((msg, index) => (
            <MessageBubble
              key={msg?._id || `${msg?.role || "msg"}-${index}`}
              role={msg?.role}
              content={msg?.content}
              images={msg?.images || []}
              artifacts={msg?.artifacts || []}
              attachments={msg?.attachments || []}
            />
          ))}

          {isLoading && !messages.at(-1)?.streaming && <LoadingAnimation />}

          <div ref={messagesEndRef} aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
