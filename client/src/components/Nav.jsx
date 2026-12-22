import { Code2 } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { setArtifactOpen } from "../redux/messageSlice.js";

export default function Nav() {
  const dispatch = useDispatch();
  const { selectedConversation } = useSelector((state) => state.conversation);
  const { artifacts, isArtifactOpen } = useSelector((state) => state.message);

  const hasArtifacts = Array.isArray(artifacts) && artifacts.length > 0;

  return (
    <div className="h-14 flex items-center justify-between gap-3 pl-14 pr-4 lg:px-6 shrink-0 select-none">
      <h1 className="text-sm font-semibold text-ink-soft truncate">
        {selectedConversation?.title?.trim() || "New Chat"}
      </h1>

      {hasArtifacts && !isArtifactOpen && (
        <button
          type="button"
          onClick={() => dispatch(setArtifactOpen(true))}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-semibold text-accent-ink bg-surface hover:bg-fill transition-colors shrink-0 cursor-pointer"
        >
          <Code2 size={14} />
          Open code
        </button>
      )}
    </div>
  );
}
