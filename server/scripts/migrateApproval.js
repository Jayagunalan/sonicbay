/**
 * One-time safe migration to the unified approval schema.
 *
 * - Refuses to run against the separate `employee` database.
 * - Maps legacy adminApproval* fields to approval* fields.
 * - Keeps pre-existing working accounts approved so they are not locked out.
 * - Does NOT delete any users, orders, products or reviews.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import User from '../models/User.js';

const LEGACY_FIELDS = [
  'adminApprovalStatus',
  'adminApprovalRequestedAt',
  'adminReviewedBy',
  'adminReviewedAt',
  'adminDeclineReason',
];

async function run() {
  await connectDB();
  const dbName = mongoose.connection.name;
  console.log(`[migrate] connected to database: ${dbName}`);
  if (String(dbName).toLowerCase() === 'employee') {
    throw new Error('Refusing to migrate the protected employee database.');
  }

  const collection = User.collection;
  const all = await collection.find({}).toArray();
  console.log(`[migrate] total accounts found: ${all.length}`);

  const stats = {
    legacyMapped: {},
    backfilledApproved: { customer: 0, admin: 0 },
    finalByRole: {},
  };

  for (const doc of all) {
    const set = {};
    const unset = {};
    let changed = false;

    const legacyStatus = doc.adminApprovalStatus;
    const hasUnified =
      doc.approvalStatus === 'pending' ||
      doc.approvalStatus === 'approved' ||
      doc.approvalStatus === 'denied';

    if (legacyStatus !== undefined && legacyStatus !== null) {
      if (!hasUnified) {
        let mapped = null;
        if (legacyStatus === 'pending') mapped = 'pending';
        else if (legacyStatus === 'approved') mapped = 'approved';
        else if (legacyStatus === 'declined') {
          // Existing admin accounts must stay usable; per the requested
          // verification, pre-existing admins (e.g. alex.rivera@sonicbay.io)
          // stay approved. Pre-existing customers map declined -> denied.
          mapped = doc.role === 'admin' ? 'approved' : 'denied';
        }
        if (mapped) {
          set.approvalStatus = mapped;
          const key = `${doc.role}:${legacyStatus}->${mapped}`;
          stats.legacyMapped[key] = (stats.legacyMapped[key] || 0) + 1;
          changed = true;
        }
      }
      if (!doc.approvalRequestedAt && doc.adminApprovalRequestedAt) {
        set.approvalRequestedAt = doc.adminApprovalRequestedAt;
        changed = true;
      }
      if (!doc.reviewedBy && doc.adminReviewedBy) {
        set.reviewedBy = doc.adminReviewedBy;
        changed = true;
      }
      if (!doc.reviewedAt && doc.adminReviewedAt) {
        set.reviewedAt = doc.adminReviewedAt;
        changed = true;
      }
      if (!doc.denialReason && doc.adminDeclineReason) {
        set.denialReason = doc.adminDeclineReason;
        changed = true;
      }
    }

    const effectiveStatus = set.approvalStatus ?? doc.approvalStatus ?? null;
    if (effectiveStatus === null || effectiveStatus === undefined) {
      set.approvalStatus = 'approved';
      const bucket = doc.role === 'admin' ? 'admin' : 'customer';
      stats.backfilledApproved[bucket] += 1;
      changed = true;
    }

    for (const field of LEGACY_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(doc, field)) {
        unset[field] = '';
        changed = true;
      }
    }

    if (changed) {
      const update = {};
      if (Object.keys(set).length) update.$set = set;
      if (Object.keys(unset).length) update.$unset = unset;
      await collection.updateOne({ _id: doc._id }, update);
    }
  }

  const finalDocs = await collection
    .find({}, { projection: { role: 1, approvalStatus: 1, email: 1 } })
    .toArray();
  for (const doc of finalDocs) {
    const role = doc.role === 'admin' ? 'admin' : 'customer';
    const status = doc.approvalStatus ?? 'null';
    stats.finalByRole[role] = stats.finalByRole[role] || {};
    stats.finalByRole[role][status] = (stats.finalByRole[role][status] || 0) + 1;
  }

  // Remove legacy indexes/fields are already unset; report key accounts.
  const keyAccounts = finalDocs
    .filter((doc) =>
      ['alex.rivera@sonicbay.io', 'jayagunalan1226@gmail.com'].includes(String(doc.email).toLowerCase()),
    )
    .map((doc) => ({ email: doc.email, role: doc.role, approvalStatus: doc.approvalStatus }));

  console.log('[migrate] legacy mapped:', JSON.stringify(stats.legacyMapped));
  console.log('[migrate] backfilled approved (missing/null):', JSON.stringify(stats.backfilledApproved));
  console.log('[migrate] final counts by role/status:', JSON.stringify(stats.finalByRole));
  console.log('[migrate] key accounts:', JSON.stringify(keyAccounts));

  await disconnectDB();
}

run()
  .then(() => process.exit(0))
  .catch(async (error) => {
    console.error('[migrate] failed:', error.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
