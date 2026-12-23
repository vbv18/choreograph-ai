import express from "express";
import morgan from "morgan";
import cors from "cors";
import cookieParser from "cookie-parser";
import router from "./src/routes/services.route.js";

const app = express();

app.use(
  cors({
    // Only needed locally; on Vercel the website and API share one origin
    origin: process.env.FRONTEND_URL || false,
    credentials: true,
  }),
);

app.use(morgan("dev"));
app.use(express.json());
app.use(cookieParser());

// Services' Routes
app.use("/api/v1", router);

const port = process.env.PORT || 8000;

app.listen(port, () => {
  console.log(`Server Gateway is running on port ${port}`);
});
