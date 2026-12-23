import axios from "axios";
import getModel from "../utils/getModel.js";
import getSystemPrompt from "../utils/system-prompt.js";
import { getFileUrl, uploadFile } from "../utils/storage.utils.js";
import { URL_EXPIRY } from "../../../lib/constant.js";

export async function imageAgent(state) {
  try {
    const llm = getModel("image");

    const response = await llm.invoke(
      getSystemPrompt("image_description", state.prompt),
    );
    const content = JSON.parse(response.content.trim());
    // console.log(content);
    const systemPrompt = content.imagePrompt.trim();
    const baseName = content.fileName.trim();
    const fileName = `${baseName}-${Date.now()}.png`;

    const imgUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(systemPrompt)}`;

    const imgResponse = await axios.get(imgUrl, {
      responseType: "arraybuffer",
    });

    const buffer = Buffer.from(imgResponse.data);

    await uploadFile(fileName, buffer, "image/png");

    const downloadUrl = await getFileUrl(fileName, URL_EXPIRY);

    return {
      ...state,
      aiResponse: `
# Image Generated Successfully.
![Generated Image](${downloadUrl})
[DownLoad Image](${downloadUrl})
_Link will expire in ${URL_EXPIRY / 3600} hour(s)._
    `,
    };
  } catch (error) {
    console.error("[Image-Agent Error]", {
      status: error.response?.status,
      message: error.message,
      data: error.response?.data,
    });

    return {
      ...state,
      aiResponse: "Failed to generate image!",
      failed: true,
    };
  }
}
