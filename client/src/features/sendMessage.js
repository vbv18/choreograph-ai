import { api } from "../utils/axios.js";

// The agent replies with NDJSON: {"token"} lines while the LLM streams,
// then one final line with the full payload (or {success:false, message}).
const lastLine = (text) => JSON.parse(text.trim().split("\n").at(-1));

export default async function sendMessage(payload, onToken) {
  try {
    let seen = 0;
    const response = await api.post("/agent/chat", payload, {
      onDownloadProgress: (e) => {
        const text = e.event?.target?.responseText || "";
        const end = text.lastIndexOf("\n") + 1;
        for (const line of text.slice(seen, end).split("\n").filter(Boolean)) {
          const msg = JSON.parse(line);
          if (msg.token) onToken?.(msg.token);
        }
        seen = end;
      },
    });
    // A one-line body (no tokens streamed) is auto-parsed by axios already
    const data =
      typeof response.data === "string"
        ? lastLine(response.data)
        : response.data;
    if (data?.success === false) {
      throw Object.assign(new Error(data.message), { response: { data } });
    }
    return data;
  } catch (error) {
    console.error("[Send-Message Error]", {
      status: error.response?.status,
      message: error.message,
      data: error.response?.data,
    });
    throw error;
  }
}
