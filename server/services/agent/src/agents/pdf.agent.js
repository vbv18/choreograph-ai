import getModel from "../utils/getModel.js";
import generatePDF from "../utils/generate-pdf.js";
import getSystemPrompt from "../utils/system-prompt.js";
import { uploadToS3, getFromS3 } from "../utils/s3.utils.js";
import { URL_EXPIRY } from "../../../lib/constant.js";

export async function pdfAgent(state) {
  try {
    const llm = getModel("pdf");
    const systemPrompt = getSystemPrompt("pdf", state.prompt);

    const response = await llm.invoke(systemPrompt);
    const data = JSON.parse(response.content.trim());
    const pdfBuffer = await generatePDF(data);

    const fileName = `${data.title}-${Date.now()}.pdf`;

    await uploadToS3(fileName, pdfBuffer, "application/pdf");

    const downloadUrl = await getFromS3(fileName, URL_EXPIRY);

    return {
      ...state,
      aiResponse: `
# PDF Generated

**${data.title}**

[DownLoad PDF](${downloadUrl})
_Link will expire in ${URL_EXPIRY / 3600} hour(s)._
    `,
    };
  } catch (error) {
    console.error("[PDF-Agent Error]", {
      status: error.response?.status,
      message: error.message,
      data: error.response?.data,
    });

    return {
      ...state,
      aiResponse: "Failed to generate pdf!",
      failed: true,
    };
  }
}
