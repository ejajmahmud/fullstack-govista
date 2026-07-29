import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const USER_STATUSES = [
  "pending_questionnaire",
  "pending_activation",
  "pending_onboarding",
  "pending_kyc_review",
  "active",
  "kyc_rejected",
  "suspended",
] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

export const USER_ROLES = [
  "user",
  "agent",
  "head_coordinator",
  "customer_service",
  "super_admin",
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface IUser {
  email: string;
  passwordHash: string;
  fullName: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  agreementAcceptedAt: Date;
  agreementVersion: string;

  questionnaireSubmittedAt?: Date;
  riskScore?: number;
  riskCategory?: "conservative" | "moderate" | "aggressive";

  kycSubmittedAt?: Date;
  kycReviewedAt?: Date;
  kycReviewedBy?: mongoose.Types.ObjectId;
  kycRejectionReason?: string;

  // Profile fields completed during onboarding
  dateOfBirth?: Date;
  address?: {
    line1?: string;
    line2?: string;
    city?: string;
    province?: string;
    postalCode?: string;
  };
  occupation?: string;
  employerName?: string;
  incomeRange?: string;
  npwp?: string;

  referralCode?: string;
  referredBy?: mongoose.Types.ObjectId;
  headCoordinatorId?: mongoose.Types.ObjectId;

  lastLoginAt?: Date;
  /** First-time post-activation tour completion (run once, never again) */
  tourCompletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDoc = HydratedDocument<IUser>;

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    role: { type: String, enum: USER_ROLES, default: "user", required: true },
    status: { type: String, enum: USER_STATUSES, default: "pending_questionnaire", required: true },
    agreementAcceptedAt: { type: Date, required: true },
    agreementVersion: { type: String, required: true },

    questionnaireSubmittedAt: Date,
    riskScore: Number,
    riskCategory: { type: String, enum: ["conservative", "moderate", "aggressive"] },

    kycSubmittedAt: Date,
    kycReviewedAt: Date,
    kycReviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    kycRejectionReason: String,

    dateOfBirth: Date,
    address: {
      line1: String,
      line2: String,
      city: String,
      province: String,
      postalCode: String,
    },
    occupation: String,
    employerName: String,
    incomeRange: String,
    npwp: String,

    referralCode: { type: String, unique: true, sparse: true },
    referredBy: { type: Schema.Types.ObjectId, ref: "User" },
    headCoordinatorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: function (this: IUser) {
        return this.role === "agent";
      },
    },

    lastLoginAt: Date,
    tourCompletedAt: Date,
  },
  { timestamps: true, collection: "user" }
);

UserSchema.index({ status: 1 });
UserSchema.index({ role: 1 });
UserSchema.index({ headCoordinatorId: 1 });

export const User: Model<IUser> =
  (mongoose.models.User as Model<IUser>) ?? mongoose.model<IUser>("User", UserSchema);
