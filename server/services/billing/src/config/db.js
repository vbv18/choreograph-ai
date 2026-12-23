import mongoose from "mongoose";

let connection;

// Called on every request, but connects only once. Vercel can start a service
// early and pause it, so connecting while the code loads would time out
export function connectDatabase() {
  connection ??= connect();
  return connection;
}

async function connect() {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      dbName: "choreograph-billing",
    });
    console.log("Connected to MongoDB");
  } catch (error) {
    console.error("[DB] Error connecting to MongoDB", {
      status: error.response?.status,
      message: error.message,
      data: error.response?.data,
    });

    connection = undefined; // so the next request tries again
    throw error;
  }
}
