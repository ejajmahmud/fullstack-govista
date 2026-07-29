import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface IUserWpa {
  name: string;
  email?: string;
  /** Nomor izin WPA (Wakil Pialang Berjangka). Wajib. Entry internal "Admin Govista" pakai placeholder "admin-001". */
  licenseNumber: string;
  /** Alamat WPA — dipakai di Pihak I block perjanjian. Optional; fallback ke alamat Vistamaju HQ. */
  address?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type UserWpaDoc = HydratedDocument<IUserWpa>;

/** Default alamat untuk WPA tanpa alamat sendiri. */
export const VISTAMAJU_HQ_ADDRESS =
  "Jl. RS Fatmawati 15 A-18 RT/RW 002/06, Gandaria Selatan, Cilandak, Jakarta Selatan";

const UserWpaSchema = new Schema<IUserWpa>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    licenseNumber: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
  },
  { timestamps: true, collection: "user_wpa" }
);

UserWpaSchema.index({ name: 1 });
UserWpaSchema.index({ email: 1 }, { sparse: true });
UserWpaSchema.index({ licenseNumber: 1 });

export const UserWpa: Model<IUserWpa> =
  (mongoose.models.UserWpa as Model<IUserWpa>) ??
  mongoose.model<IUserWpa>("UserWpa", UserWpaSchema);
