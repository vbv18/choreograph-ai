import express from "express";

import { connectDatabase } from "./src/config/db.js";
import router from "./src/routes/billing.route.js";

const app = express();

app.use(async (req, res, next) => {
  await connectDatabase();
  next();
});

app.use(express.json());

app.use("/", router);

const port = process.env.PORT || 8004;

app.listen(port, () => {
  console.log(`Billing Service is running on port ${port}`);
  // Local only: Vercel never runs this callback
  connectDatabase().catch(() => {});
});
