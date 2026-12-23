import express from "express";
import cookieParser from "cookie-parser";

import { connectDatabase } from "./src/config/db.js";
import router from "./src/routes/auth.route.js";

const app = express();

app.use(async (req, res, next) => {
  await connectDatabase();
  next();
});

app.use(express.json());
app.use(cookieParser());

app.use("/", router);

const port = process.env.PORT || 8001;

app.listen(port, () => {
  console.log(`Auth Service is running on port ${port}`);
  // Local only: Vercel never runs this callback
  connectDatabase().catch(() => {});
});
