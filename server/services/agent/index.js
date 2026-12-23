import express from "express";
import { connectDatabase } from "./src/config/db.js";
import agentRouter from "./src/routes/agent.route.js";
import errorMiddleware from "./src/middlewares/error.middleware.js";

const app = express();

// Connect at startup and hold requests until it is done. Vercel never calls the
// listen callback, and it pauses the service whenever no request is open
const database = connectDatabase();
app.use(async (req, res, next) => {
  await database;
  next();
});

app.use(express.json());

app.use("/", agentRouter);

app.use(errorMiddleware);

const port = process.env.PORT || 8003;
app.listen(port, () => {
  console.log(`Agent Service is running on port ${port}`);
});
