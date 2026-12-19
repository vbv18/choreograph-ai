export default function errorMiddleware(error, req, res, _next) {
  const statusCode =
    error?.status || error?.statusCode || error?.response?.status || 500;
  const errorData = error?.data || error?.response?.data;
  const clientMessage =
    errorData?.message || error?.message || "Internal Server Error";

  console.error("[Agent-Controller Error]", {
    status: statusCode,
    message: error?.message,
    data: errorData,
  });

  // Mid-stream: status is already sent, so report the error as the last line
  if (res.headersSent) {
    return res.end(JSON.stringify({ success: false, message: clientMessage }));
  }

  return res.status(statusCode).json({
    status: false,
    message: clientMessage,
    ...(errorData && { data: errorData }),
  });
}
