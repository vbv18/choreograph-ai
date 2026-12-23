import express from "express";

import { connectDatabase } from "./src/config/db.js";
import router from "./src/routes/billing.route.js";

const app = express();

// Connect at startup and hold requests until it is done. Vercel never calls the
// listen callback, and it pauses the service whenever no request is open
const database = connectDatabase();
app.use(async (req, res, next) => {
  await database;
  next();
});

app.use(express.json());

app.use("/", router);

const port = process.env.PORT || 8004;

app.listen(port, () => {
  console.log(`Billing Service is running on port ${port}`);
});
