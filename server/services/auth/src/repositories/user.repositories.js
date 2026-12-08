import { PLANS } from "../../../lib/constant.js";
import UserModel from "../models/user.model.js";

export async function findOneUser({
  userId = "",
  firebaseUid = "",
  email = "",
}) {
  const query = {};

  if (userId) query._id = userId;
  if (firebaseUid) query.firebaseUid = firebaseUid;
  if (email) query.email = email;

  if (Object.keys(query).length === 0) {
    return null;
  }

  return await UserModel.findOne(query);
}

export async function createUser({ firebaseUid, name, email, avatar }) {
  const user = await UserModel.create({
    firebaseUid,
    name,
    email,
    avatar,
  });

  return user;
}

export async function findUserAndUpdatePlan(userId, planId) {
  const plan = PLANS[planId];

  if (!plan) {
    throw new Error("Invalid plan");
  }

  return await UserModel.findOneAndUpdate(
    {
      _id: userId,
    },
    {
      $set: {
        planId,
        planExpiresAt: new Date(
          Date.now() + (plan.validity ?? 30) * 24 * 60 * 60 * 1000,
        ),
      },
      $inc: {
        credits: plan.credits,
        totalCredits: plan.credits,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );
}

// Returns an expired account to the free plan; the date filter makes it apply once
export async function resetExpiredPlan(userId) {
  const { credits, validity } = PLANS.free;
  return await UserModel.findOneAndUpdate(
    { _id: userId, planExpiresAt: { $lt: new Date() } },
    {
      $set: {
        planId: "free",
        credits,
        totalCredits: credits,
        planExpiresAt: new Date(Date.now() + validity * 24 * 60 * 60 * 1000),
      },
    },
    { returnDocument: "after" },
  );
}

export async function updateUserCredits(userId, requiredCredits) {
  return await UserModel.findOneAndUpdate(
    {
      _id: userId,
      credits: { $gte: requiredCredits },
    },
    {
      $inc: {
        credits: -requiredCredits,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );
}

export async function refundUserCredits(userId, credits) {
  return await UserModel.findByIdAndUpdate(
    userId,
    {
      $inc: {
        credits,
      },
    },
    {
      returnDocument: "after",
    },
  );
}
