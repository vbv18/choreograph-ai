import { createSlice } from "@reduxjs/toolkit";

const messageSlice = createSlice({
  name: "message",
  initialState: {
    messages: [],
    artifacts: [],
    isArtifactOpen: false,
    activeArtifactIndex: 0,
    activeFileIndex: 0,
    isLoading: false,
  },
  reducers: {
    setMessages: (state, action) => {
      const msgs = Array.isArray(action.payload) ? action.payload : [];
      state.messages = [...msgs].sort(
        (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0),
      );
    },
    addMessage: (state, action) => {
      if (!action.payload) return;
      // The final reply replaces the draft built from streamed tokens
      if (state.messages.at(-1)?.streaming) state.messages.pop();
      state.messages.push(action.payload);
    },
    appendToLastMessage: (state, action) => {
      const token = action.payload;
      const lastMessage = state.messages.at(-1);

      if (lastMessage?.role === "assistant" && lastMessage.streaming) {
        lastMessage.content += token;
      } else {
        state.messages.push({
          role: "assistant",
          content: token,
          streaming: true,
        });
      }
    },
    setArtifacts: (state, action) => {
      const raw = Array.isArray(action.payload)
        ? action.payload
        : action.payload
          ? [action.payload]
          : [];
      state.artifacts = raw;
      if (raw.length > 0) {
        state.isArtifactOpen = true;
        state.activeArtifactIndex = 0;
        state.activeFileIndex = 0;
      }
    },
    toggleArtifactOpen: (state) => {
      state.isArtifactOpen = !state.isArtifactOpen;
    },
    setArtifactOpen: (state, action) => {
      state.isArtifactOpen = Boolean(action.payload);
    },
    setActiveArtifactIndex: (state, action) => {
      state.activeArtifactIndex = action.payload;
      state.activeFileIndex = 0;
    },
    setActiveFileIndex: (state, action) => {
      state.activeFileIndex = action.payload;
    },
    setIsLoading: (state, action) => {
      state.isLoading = action.payload;
    },
  },
});

export const {
  setMessages,
  addMessage,
  appendToLastMessage,
  setArtifacts,
  toggleArtifactOpen,
  setArtifactOpen,
  setActiveArtifactIndex,
  setActiveFileIndex,
  setIsLoading,
} = messageSlice.actions;

export default messageSlice.reducer;
