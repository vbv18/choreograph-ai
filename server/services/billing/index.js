import express from "express";

import { connectDatabase } from "./src/config/db.js";
import router from "./src/routes/billing.route.js";

const app = express();

app.use(express.json());

app.use("/", router);

const port = process.env.PORT || 8004;

app.listen(port, () => {
  console.log(`Billing Service is running on port ${port}`);
});

// Outside the listen callback, which Vercel never calls
connectDatabase();
