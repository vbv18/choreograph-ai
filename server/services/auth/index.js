import express from "express";
import "dotenv/config";
import cookieParser from "cookie-parser";

import { connectDatabase } from "./src/config/db.js";
import router from "./src/routes/auth.route.js";
import UserModel from "./src/models/user.model.js";

const app = express();

app.use(express.json());
app.use(cookieParser());

app.use("/", router);

const port = process.env.PORT;

app.listen(port, () => {
  console.log(`Auth Service is running on port ${port}`);
  connectDatabase().then(() =>
    // Backfill users created before the 125-credit default existed
    UserModel.updateMany(
      { credits: null },
      { $set: { credits: 125, totalCredits: 125 } },
    ),
  );
});
