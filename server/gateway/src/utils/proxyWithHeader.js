import proxy from "express-http-proxy";

export default function proxyWithHeader(
  serviceUrl,
  { streamBody = false, limit = "1mb" } = {},
) {
  return proxy(serviceUrl, {
    parseReqBody: !streamBody,
    ...(streamBody ? {} : { limit }),
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      if (srcReq.user?.userId) {
        proxyReqOpts.headers["x-user-id"] = srcReq.user.userId;
      } else {
        delete proxyReqOpts.headers["x-user-id"];
      }

      return proxyReqOpts;
    },
  });
}
