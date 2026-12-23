import axios from "axios";
import crypto from "crypto";

// Gives `credits` back to the user through the auth service's
// /internal/refund-credits route (the HMAC covers the exact body sent).
export default async function refundCredits(userId, credits) {
  const authServiceUrl = process.env.AUTH_SERVICE_URL?.replace(/\/$/, "");
  const internalSecret = process.env.INTERNAL_SERVICE_SECRET;

  if (!userId) {
    throw new Error("User authentication required");
  }

  if (!Number.isInteger(credits) || credits <= 0) {
    throw new Error("Refund credits must be a positive integer");
  }

  if (!internalSecret) {
    throw new Error("Internal service secret is not configured");
  }

  const body = { userId, credits };
  const timestamp = Date.now().toString();

  const signature = crypto
    .createHmac("sha256", internalSecret)
    .update(`${timestamp}|${JSON.stringify(body)}`)
    .digest("hex");

  try {
    const response = await axios.patch(
      `${authServiceUrl}/internal/refund-credits`,
      body,
      {
        headers: {
          "x-internal-timestamp": timestamp,
          "x-internal-signature": signature,
        },
        timeout: 10000,
      },
    );

    return response.data;
  } catch (error) {
    console.error("[Refund-Credits Error]", {
      status: error.response?.status,
      message: error.message,
      data: error.response?.data,
    });

    throw error;
  }
}
