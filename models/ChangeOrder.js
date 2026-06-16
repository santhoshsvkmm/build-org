const mongoose = require('mongoose');
const CO_STATUS = ['draft','submitted','under_review','approved','rejected','voided'];

const changeOrderSchema = new mongoose.Schema({
  project:       { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  coNumber:      { type: String, required: true },
  title:         { type: String, required: true, trim: true },
  description:   { type: String, required: true },
  status:        { type: String, enum: CO_STATUS, default: 'draft' },
  type:          { type: String, enum: ['addition','deduction','substitution','acceleration','scope_change'], default: 'addition' },
  submittedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reviewedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  submittedAt:   { type: Date },
  approvedAt:    { type: Date },
  costImpact:    { type: Number, default: 0 },
  scheduleImpactDays: { type: Number, default: 0 },
  linkedRFIs:    [{ type: mongoose.Schema.Types.ObjectId, ref: 'RFI' }],
  linkedTasks:   [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
  recalculateSchedule: { type: Boolean, default: false },
  lineItems: [{
    description: String, quantity: Number, unit: String,
    unitCost: Number, totalCost: Number,
  }],
  attachments:   [{ name: String, url: String }],
  notes:         { type: String },
}, { timestamps: true });

changeOrderSchema.index({ project: 1, status: 1 });
module.exports = { ChangeOrder: mongoose.model('ChangeOrder', changeOrderSchema), CO_STATUS };
