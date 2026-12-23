import { useEffect, useState } from "react";
import ChatInput from "./ChatInput.jsx";
import MessageList from "./MessageList.jsx";
import Nav from "./Nav.jsx";
import { useDispatch, useSelector } from "react-redux";
import getMessages from "../features/getMessages.js";
import {
  setArtifactOpen,
  setArtifacts,
  setMessages,
} from "../redux/messageSlice.js";

export default function ChatArea() {
  const { selectedConversation } = useSelector((state) => state.conversation);
  const [selectedPrompt, setSelectedPrompt] = useState("");
  const [isFetching, setIsFetching] = useState(false);
  const dispatch = useDispatch();

  useEffect(() => {
    let isCurrent = true;

    async function fetchMessages() {
      dispatch(setMessages([]));
      dispatch(setArtifacts([]));
      setIsFetching(Boolean(selectedConversation?._id));

      if (selectedConversation?._id) {
        const data = await getMessages(selectedConversation._id);
        if (isCurrent) {
          setIsFetching(false);
          // A new chat has nothing saved yet, so keep the message just sent
          if (data?.length) dispatch(setMessages(data));

          let latestArtifactMessage;

          if (data) {
            latestArtifactMessage = [...data]
              .reverse()
              .find((msg) => msg.artifacts && msg.artifacts.length > 0);
          }
          dispatch(setArtifacts(latestArtifactMessage?.artifacts || []));
          // Below lg the code panel would cover the chat
          dispatch(setArtifactOpen(window.innerWidth >= 1024));
        }
      }
    }

    fetchMessages();

    return () => {
      isCurrent = false;
    };
  }, [dispatch, selectedConversation?._id]);

  return (
    <main className="flex-1 min-w-0 flex flex-col h-full min-h-0 overflow-hidden">
      <Nav />
      <MessageList
        isFetching={isFetching}
        onSelectPrompt={(p) => setSelectedPrompt(p)}
      />
      <ChatInput
        initialPrompt={selectedPrompt}
        onResetPrompt={() => setSelectedPrompt("")}
      />
    </main>
  );
}
