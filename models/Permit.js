const mongoose = require('mongoose');

const PERMIT_TYPES = ['zoning','building','environmental','electrical','plumbing','mechanical','fire_safety','occupancy','demolition','excavation'];
const PERMIT_STATUS = ['pending','submitted','under_review','approved','rejected','expired','revoked'];

const checklistItemSchema = new mongoose.Schema({
  label:     { type: String, required: true },
  checked:   { type: Boolean, default: false },
  checkedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  checkedAt: { type: Date },
  notes:     { type: String },
}, { _id: true });

const permitSchema = new mongoose.Schema({
  project:     { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  name:        { type: String, required: true, trim: true },
  type:        { type: String, enum: PERMIT_TYPES, required: true },
  status:      { type: String, enum: PERMIT_STATUS, default: 'pending' },
  authority:   { type: String, trim: true },
  referenceNo: { type: String, trim: true },
  submittedAt: { type: Date },
  approvedAt:  { type: Date },
  expiresAt:   { type: Date },
  fee:         { type: Number, default: 0 },
  assignedTo:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  checklist:   [checklistItemSchema],
  documents:   [{ name: String, url: String, uploadedAt: Date }],
  notes:       { type: String, trim: true },
  linkedTasks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
  reminderDays:{ type: Number, default: 30 },
  createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

permitSchema.virtual('daysUntilExpiry').get(function() {
  if (!this.expiresAt) return null;
  return Math.ceil((this.expiresAt - new Date()) / 86400000);
});
permitSchema.virtual('isExpiringSoon').get(function() {
  const days = this.daysUntilExpiry;
  return days !== null && days <= (this.reminderDays || 30) && days > 0;
});
permitSchema.virtual('isExpired').get(function() {
  if (!this.expiresAt) return false;
  return new Date() > this.expiresAt;
});

permitSchema.index({ project: 1, status: 1 });
permitSchema.index({ expiresAt: 1 });

module.exports = { Permit: mongoose.model('Permit', permitSchema), PERMIT_TYPES, PERMIT_STATUS };
