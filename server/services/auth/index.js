import express from "express";
import cookieParser from "cookie-parser";

import { connectDatabase } from "./src/config/db.js";
import router from "./src/routes/auth.route.js";
import UserModel from "./src/models/user.model.js";

const app = express();

// Connect at startup and hold requests until it is done. Vercel never calls the
// listen callback, and it pauses the service whenever no request is open
const database = connectDatabase();
app.use(async (req, res, next) => {
  await database;
  next();
});

app.use(express.json());
app.use(cookieParser());

app.use("/", router);

const port = process.env.PORT || 8001;

app.listen(port, () => {
  console.log(`Auth Service is running on port ${port}`);
});

database.then(() =>
  // Backfill users created before the 125-credit default existed
  UserModel.updateMany(
    { credits: null },
    { $set: { credits: 125, totalCredits: 125 } },
  ),
);
